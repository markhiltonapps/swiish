// GET  /api/admin/team — everyone in the account (owners and admins only).
// POST /api/admin/team { name, email, role, password } — adds a person with a temporary password.
import { requireUser } from '../../../../server/auth';
import { syncSeats } from '../../../../server/billing';
import { HttpError, handle, json, readJson } from '../../../../server/http';
import { hashPassword, newPassword } from '../../../../server/password';
import { EMAIL_TAKEN, TEAM_SELECT, assignableRole, isUniqueEmailError, toTeamMember, type TeamRow } from '../../../../server/team';
import { loginEmail, personName } from '../../../../server/validate';

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx, { manager: true });
  const { results } = await ctx.env.DB.prepare(
    `${TEAM_SELECT} WHERE u.account_id = ? ORDER BY u.is_active DESC, CASE u.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.name COLLATE NOCASE`,
  )
    .bind(user.account_id)
    .all<TeamRow>();
  return json({ members: results.map(toTeamMember) });
});

export const onRequestPost = handle(async (ctx) => {
  const user = await requireUser(ctx, { manager: true });
  const body = await readJson(ctx.request, 4096);
  const name = personName(body.name);
  const email = loginEmail(body.email);
  const role = assignableRole(body.role ?? 'member');
  const hash = await hashPassword(newPassword(body.password));
  let id: number;
  try {
    const row = await ctx.env.DB.prepare(
      `INSERT INTO users (account_id, email, name, role, password_hash, must_change_password) VALUES (?, ?, ?, ?, ?, 1) RETURNING id`,
    )
      .bind(user.account_id, email, name, role, hash)
      .first<{ id: number }>();
    id = row!.id;
  } catch (err) {
    if (isUniqueEmailError(err)) throw new HttpError(409, EMAIL_TAKEN);
    throw err;
  }
  syncSeats(ctx, user.account_id);
  const row = await ctx.env.DB.prepare(`${TEAM_SELECT} WHERE u.id = ?`).bind(id).first<TeamRow>();
  return json({ member: toTeamMember(row!) }, { status: 201 });
});
