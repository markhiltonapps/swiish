import type { Role } from '../shared/types';
import type { Ctx, Env } from './env';
import { fromBase64Url, hmac, safeEqual, sha256Hex, toBase64Url } from './crypto';
import { HttpError, clientIp } from './http';

export const SESSION_COOKIE = 'dc_session';
const SESSION_TTL = 60 * 60 * 24 * 7; // 7 days
const MAX_FAILED_LOGINS = 10;
const FAILED_LOGIN_WINDOW = 15 * 60;

interface SessionPayload {
  r: Role;
  exp: number;
}

function signingKey(env: Env): string {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  // Derived from the credentials, so changing ADMIN_PASSWORD or SCAN_PIN signs everyone out.
  return `dc-session|${env.ADMIN_PASSWORD ?? ''}|${env.SCAN_PIN ?? ''}`;
}

export async function createSessionToken(env: Env, role: Role): Promise<string> {
  const payload: SessionPayload = { r: role, exp: Math.floor(Date.now() / 1000) + SESSION_TTL };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = toBase64Url(await hmac(signingKey(env), body));
  return `${body}.${sig}`;
}

export async function verifySessionToken(env: Env, token: string): Promise<Role | null> {
  const [body, sig] = token.split('.');
  if (!body || !sig || !env.ADMIN_PASSWORD) return null;
  const expected = toBase64Url(await hmac(signingKey(env), body));
  if (!(await safeEqual(sig, expected))) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (payload.exp < Date.now() / 1000) return null;
    return payload.r === 'admin' || payload.r === 'scanner' ? payload.r : null;
  } catch {
    return null;
  }
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function sessionCookie(request: Request, token: string, maxAge = SESSION_TTL): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function getRole(ctx: Ctx): Promise<Role | null> {
  const token = readCookie(ctx.request, SESSION_COOKIE);
  return token ? verifySessionToken(ctx.env, token) : null;
}

/** Throws 401/403 unless the request carries a session with at least `role`. */
export async function requireRole(ctx: Ctx, role: Role): Promise<Role> {
  const current = await getRole(ctx);
  if (!current) throw new HttpError(401, 'Please sign in');
  if (role === 'admin' && current !== 'admin') throw new HttpError(403, 'Admin access required');
  return current;
}

export async function hashIp(env: Env, request: Request): Promise<string> {
  return (await sha256Hex(`ip|${clientIp(request)}|${env.SESSION_SECRET ?? env.ADMIN_PASSWORD ?? ''}`)).slice(0, 32);
}

export async function assertLoginAllowed(env: Env, ipHash: string): Promise<void> {
  const since = Math.floor(Date.now() / 1000) - FAILED_LOGIN_WINDOW;
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ? AND attempted_at > ?')
    .bind(ipHash, since)
    .first<{ n: number }>();
  if ((row?.n ?? 0) >= MAX_FAILED_LOGINS) {
    throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');
  }
}

export async function recordFailedLogin(env: Env, ipHash: string): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO login_attempts (ip_hash, attempted_at) VALUES (?, ?)').bind(ipHash, now),
    env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').bind(now - 86400),
  ]);
}

export async function clearFailedLogins(env: Env, ipHash: string): Promise<void> {
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash = ?').bind(ipHash).run();
}
