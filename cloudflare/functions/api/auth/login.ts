// POST /api/auth/login { password } — ADMIN_PASSWORD grants admin; SCAN_PIN grants scanner-only access.
import type { Role } from '../../../shared/types';
import {
  assertLoginAllowed,
  clearFailedLogins,
  createSessionToken,
  hashIp,
  recordFailedLogin,
  sessionCookie,
} from '../../../server/auth';
import { safeEqual } from '../../../server/crypto';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { str } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  const { env, request } = ctx;
  if (!env.ADMIN_PASSWORD) throw new HttpError(500, 'ADMIN_PASSWORD is not configured on the server');
  const body = await readJson(request, 2048);
  const password = str(body.password, 200);
  const ipHash = await hashIp(env, request);
  await assertLoginAllowed(env, ipHash);

  let role: Role | null = null;
  if (password && (await safeEqual(password, env.ADMIN_PASSWORD))) role = 'admin';
  else if (password && env.SCAN_PIN && (await safeEqual(password, env.SCAN_PIN))) role = 'scanner';

  if (!role) {
    await recordFailedLogin(env, ipHash);
    throw new HttpError(401, 'Incorrect password');
  }
  await clearFailedLogins(env, ipHash);
  const token = await createSessionToken(env, role);
  return json({ role }, { headers: { 'Set-Cookie': sessionCookie(request, token) } });
});
