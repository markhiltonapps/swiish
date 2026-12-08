// PUT /api/auth/password { current_password, new_password } — change your own password.
// Signs out your other sessions and keeps this one.
import { createSessionToken, publicUser, requireUser, sessionCookie } from '../../../server/auth';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { hashPassword, newPassword, verifyPassword } from '../../../server/password';

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx, { allowPendingPassword: true });
  const body = await readJson(ctx.request, 2048);
  const row = await ctx.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first<{ password_hash: string }>();
  const current = typeof body.current_password === 'string' ? body.current_password.slice(0, 200) : '';
  if (!(await verifyPassword(current, row?.password_hash))) throw new HttpError(400, 'Your current password is incorrect');
  const next = newPassword(body.new_password);
  if (next === current) throw new HttpError(400, 'Choose a password different from the current one');
  const updated = await ctx.env.DB.prepare(
    `UPDATE users SET password_hash = ?, must_change_password = 0, session_version = session_version + 1
     WHERE id = ? RETURNING session_version`,
  )
    .bind(await hashPassword(next), user.id)
    .first<{ session_version: number }>();
  const fresh = { ...user, must_change_password: false, session_version: updated!.session_version };
  const token = await createSessionToken(ctx.env, fresh);
  return json(publicUser(fresh), { headers: { 'Set-Cookie': sessionCookie(ctx.request, token) } });
});
