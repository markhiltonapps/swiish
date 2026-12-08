// POST /api/auth/recover { admin_password, email, password } — emergency password reset for any
// login, for whoever holds the server's ADMIN_PASSWORD (there is no email-based reset yet).
import { checkSetupPassword } from '../../../server/auth';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { hashPassword, newPassword } from '../../../server/password';
import { loginEmail } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  const body = await readJson(ctx.request, 4096);
  await checkSetupPassword(ctx, body.admin_password);
  const email = loginEmail(body.email);
  const hash = await hashPassword(newPassword(body.password));
  const res = await ctx.env.DB.prepare(
    `UPDATE users SET password_hash = ?, must_change_password = 0, is_active = 1, session_version = session_version + 1
     WHERE email = ?`,
  )
    .bind(hash, email)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'No login uses that email');
  return json({ ok: true });
});
