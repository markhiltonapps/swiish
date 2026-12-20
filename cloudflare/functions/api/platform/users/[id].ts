// PUT /api/platform/users/:id { password?, is_active? } — app owner only, for any company's people:
// set a temporary password (they choose a new one at next sign-in), or block / unblock one person.
// Either signs that person out everywhere.
import { requireUser } from '../../../../server/auth';
import { syncSeats } from '../../../../server/billing';
import { HttpError, handle, json, param, readJson } from '../../../../server/http';
import { hashPassword, newPassword } from '../../../../server/password';
import { TEAM_SELECT, toTeamMember, type TeamRow } from '../../../../server/team';

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx, { platform: true });
  const id = Number(param(ctx, 'id'));
  const DB = ctx.env.DB;
  const target = await DB.prepare('SELECT id, account_id, is_active FROM users WHERE id = ?')
    .bind(id)
    .first<{ id: number; account_id: number; is_active: number }>();
  if (!target) throw new HttpError(404, 'Person not found');
  if (target.id === user.id) throw new HttpError(400, 'Change your own password in Settings');

  const body = await readJson(ctx.request, 2048);
  const sets: string[] = [];
  const binds: (string | number)[] = [];
  let seatsChanged = false;
  if (typeof body.password === 'string' && body.password !== '') {
    sets.push('password_hash = ?', 'must_change_password = 1');
    binds.push(await hashPassword(newPassword(body.password)));
  }
  if (body.is_active !== undefined && Boolean(body.is_active) !== (target.is_active === 1)) {
    sets.push('is_active = ?');
    binds.push(body.is_active ? 1 : 0);
    seatsChanged = true;
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to change');
  sets.push('session_version = session_version + 1');
  await DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...binds, id).run();
  if (seatsChanged) syncSeats(ctx, target.account_id);
  const row = await DB.prepare(`${TEAM_SELECT} WHERE u.id = ?`).bind(id).first<TeamRow>();
  return json({ member: toTeamMember(row!) });
});
