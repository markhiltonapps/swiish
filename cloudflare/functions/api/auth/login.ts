// POST /api/auth/login { email, password } — signs a person in with their own login.
import {
  USER_SELECT,
  assertLoginAllowed,
  clearFailedLogins,
  createSessionToken,
  hashIp,
  publicUser,
  recordFailedLogin,
  sessionCookie,
  toAuthUser,
} from '../../../server/auth';
import { ACCOUNT_BLOCKED } from '../../../server/accounts';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { verifyPassword } from '../../../server/password';
import { str } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  const { env, request } = ctx;
  const body = await readJson(request, 2048);
  const email = str(body.email, 254).toLowerCase();
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const ipHash = await hashIp(env, request);
  await assertLoginAllowed(env, ipHash);

  const row = email
    ? await env.DB.prepare(`${USER_SELECT.replace('SELECT ', 'SELECT u.password_hash, ')} WHERE u.email = ? AND u.is_active = 1`)
        .bind(email)
        .first<Parameters<typeof toAuthUser>[0] & { password_hash: string }>()
    : null;
  // Always run the hash, so unknown emails take as long as wrong passwords.
  const ok = await verifyPassword(password, row?.password_hash);
  if (!row || !ok) {
    await recordFailedLogin(env, ipHash);
    throw new HttpError(401, 'Incorrect email or password');
  }
  await clearFailedLogins(env, ipHash);
  if (row.suspended) throw new HttpError(403, ACCOUNT_BLOCKED);
  await env.DB.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").bind(row.id).run();
  const user = toAuthUser(row);
  const token = await createSessionToken(env, user);
  return json(publicUser(user), { headers: { 'Set-Cookie': sessionCookie(request, token) } });
});
