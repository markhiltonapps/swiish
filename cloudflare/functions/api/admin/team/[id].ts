// PUT /api/admin/team/:id { name?, email?, role?, is_active?, password? } — owners and admins only.
// People are deactivated rather than deleted, so their cards and leads stay with the account.
import { requireUser } from '../../../../server/auth';
import { syncSeats } from '../../../../server/billing';
import { HttpError, handle, json, param, readJson } from '../../../../server/http';
import { hashPassword, newPassword } from '../../../../server/password';
import { EMAIL_TAKEN, TEAM_SELECT, assignableRole, isUniqueEmailError, toTeamMember, type TeamRow } from '../../../../server/team';
import { loginEmail, personName } from '../../../../server/validate';

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx, { manager: true });
  const id = Number(param(ctx, 'id'));
  const DB = ctx.env.DB;
  const target = await DB.prepare(`${TEAM_SELECT} WHERE u.id = ? AND u.account_id = ?`).bind(id, user.account_id).first<TeamRow>();
  if (!target) throw new HttpError(404, 'Person not found');
  const self = target.id === user.id;
  if (target.role === 'owner' && !self && user.role !== 'owner') throw new HttpError(403, 'Only the owner can change the owner');

  const body = await readJson(ctx.request, 4096);
  const sets: string[] = [];
  const binds: (string | number)[] = [];
  let signOut = false;
  let seatsChanged = false;

  if (body.name !== undefined) {
    sets.push('name = ?');
    binds.push(personName(body.name));
  }
  if (body.email !== undefined) {
    sets.push('email = ?');
    binds.push(loginEmail(body.email));
  }
  if (body.role !== undefined && body.role !== target.role) {
    if (self) throw new HttpError(400, 'You cannot change your own role');
    if (target.role === 'owner') throw new HttpError(400, 'The owner’s role cannot be changed');
    sets.push('role = ?');
    binds.push(assignableRole(body.role));
    signOut = true;
  }
  if (body.is_active !== undefined && Boolean(body.is_active) !== (target.is_active === 1)) {
    if (self) throw new HttpError(400, 'You cannot deactivate yourself');
    if (target.role === 'owner') throw new HttpError(400, 'The owner cannot be deactivated');
    sets.push('is_active = ?');
    binds.push(body.is_active ? 1 : 0);
    signOut = true;
    seatsChanged = true;
  }
  if (body.password !== undefined && body.password !== '') {
    if (self) throw new HttpError(400, 'Change your own password in Settings');
    sets.push('password_hash = ?', 'must_change_password = 1');
    binds.push(await hashPassword(newPassword(body.password)));
    signOut = true;
  }
  if (signOut) sets.push('session_version = session_version + 1');
  if (sets.length) {
    try {
      await DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...binds, id).run();
    } catch (err) {
      if (isUniqueEmailError(err)) throw new HttpError(409, EMAIL_TAKEN);
      throw err;
    }
  }
  if (seatsChanged) syncSeats(ctx, user.account_id);
  const row = await DB.prepare(`${TEAM_SELECT} WHERE u.id = ?`).bind(id).first<TeamRow>();
  return json({ member: toTeamMember(row!) });
});
