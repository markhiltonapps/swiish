import { isManager, type Role, type SessionAccount, type SessionUser } from '../shared/types';
import type { Ctx, Env } from './env';
import { fromBase64Url, hmac, safeEqual, sha256Hex, toBase64Url } from './crypto';
import { HttpError, clientIp } from './http';
import { proSql } from './billing';

export const SESSION_COOKIE = 'dc_session';
const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days — the phone app should stay signed in
const MAX_FAILED_LOGINS = 10;
const FAILED_LOGIN_WINDOW = 15 * 60;

/** The signed-in person, loaded fresh from the database on every request. */
export interface AuthUser extends SessionUser {
  account_id: number;
  account_name: string;
  session_version: number;
  /** Account setting: managers see only their own leads too. */
  private_leads: boolean;
  /** The company has Pro (paid, trialing or given free). */
  pro: boolean;
}

interface SessionPayload {
  u: number; // user id
  v: number; // session_version at sign-in
  exp: number;
}

function signingKey(env: Env): string {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (env.ADMIN_PASSWORD) return `dc-session|${env.ADMIN_PASSWORD}`;
  throw new HttpError(500, 'Set the ADMIN_PASSWORD (or SESSION_SECRET) secret on the server');
}

export async function createSessionToken(env: Env, user: { id: number; session_version: number }): Promise<string> {
  const payload: SessionPayload = { u: user.id, v: user.session_version, exp: Math.floor(Date.now() / 1000) + SESSION_TTL };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = toBase64Url(await hmac(signingKey(env), body));
  return `${body}.${sig}`;
}

async function verifySessionToken(env: Env, token: string): Promise<SessionPayload | null> {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = toBase64Url(await hmac(signingKey(env), body));
  if (!(await safeEqual(sig, expected))) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (!Number.isInteger(p.u) || !Number.isInteger(p.v) || p.exp < Date.now() / 1000) return null;
    return p;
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

interface UserRow {
  id: number;
  account_id: number;
  account_name: string;
  name: string;
  email: string;
  role: Role;
  session_version: number;
  must_change_password: number;
  is_platform_admin: number;
  private_leads: number;
  suspended: number;
  pro: number;
}

export const USER_SELECT = `SELECT u.id, u.account_id, a.name AS account_name, u.name, u.email, u.role, u.session_version,
  u.must_change_password, u.is_platform_admin, a.private_leads, a.suspended, ${proSql('a')} AS pro
  FROM users u JOIN accounts a ON a.id = u.account_id`;

export function toAuthUser(r: UserRow): AuthUser {
  return {
    id: r.id,
    account_id: r.account_id,
    account_name: r.account_name,
    name: r.name,
    email: r.email,
    role: r.role,
    session_version: r.session_version,
    must_change_password: r.must_change_password === 1,
    is_platform_admin: r.is_platform_admin === 1,
    private_leads: r.private_leads === 1,
    pro: r.pro === 1,
  };
}

export function publicUser(u: AuthUser): { user: SessionUser; account: SessionAccount } {
  return {
    user: {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      is_platform_admin: u.is_platform_admin,
      must_change_password: u.must_change_password,
    },
    account: { id: u.account_id, name: u.account_name, private_leads: u.private_leads, pro: u.pro },
  };
}

/** The signed-in user, or null. Cached on the request so middleware and handlers share one lookup. */
export async function getUser(ctx: Ctx): Promise<AuthUser | null> {
  const data = ctx.data as { authUser?: AuthUser | null };
  if (data.authUser !== undefined) return data.authUser;
  let user: AuthUser | null = null;
  const token = readCookie(ctx.request, SESSION_COOKIE);
  const payload = token ? await verifySessionToken(ctx.env, token) : null;
  if (payload) {
    const row = await ctx.env.DB.prepare(`${USER_SELECT} WHERE u.id = ? AND u.is_active = 1 AND a.suspended = 0`).bind(payload.u).first<UserRow>();
    // A blocked company signs everyone out. A password change or deactivation bumps session_version, signing out every old session.
    if (row && row.session_version === payload.v) user = toAuthUser(row);
  }
  data.authUser = user;
  return user;
}

interface RequireOpts {
  /** owner or admin of the account */
  manager?: boolean;
  /** the app's owner (can create accounts) */
  platform?: boolean;
  /** allowed while the person still has to replace a temporary password */
  allowPendingPassword?: boolean;
}

/** Throws 401/403 unless someone with enough access is signed in. */
export async function requireUser(ctx: Ctx, opts: RequireOpts = {}): Promise<AuthUser> {
  const user = await getUser(ctx);
  if (!user) throw new HttpError(401, 'Please sign in');
  if (user.must_change_password && !opts.allowPendingPassword) throw new HttpError(403, 'Please choose a new password first');
  if (opts.manager && !isManager(user.role)) throw new HttpError(403, 'Only account owners and admins can do that');
  if (opts.platform && !user.is_platform_admin) throw new HttpError(403, 'Only the app owner can do that');
  return user;
}

/**
 * SQL that limits cards to what this person may see:
 * owners/admins see their whole account, members only cards they own.
 */
export function cardScope(user: AuthUser, alias = 'c'): { sql: string; binds: number[] } {
  return isManager(user.role)
    ? { sql: `${alias}.account_id = ?`, binds: [user.account_id] }
    : { sql: `${alias}.account_id = ? AND ${alias}.owner_user_id = ?`, binds: [user.account_id, user.id] };
}

/** Whether this person sees everyone's leads: owners and admins, unless the account keeps leads private. */
export function seesTeamLeads(user: AuthUser): boolean {
  return isManager(user.role) && !user.private_leads;
}

/**
 * Leads this person may see. Members only see contacts that belong to them; so does everyone
 * when the account keeps leads private. Owners and admins still see leads nobody owns.
 */
export function leadScope(user: AuthUser, alias = 'l'): { sql: string; binds: number[] } {
  if (seesTeamLeads(user)) return { sql: `${alias}.account_id = ?`, binds: [user.account_id] };
  if (isManager(user.role)) {
    return { sql: `${alias}.account_id = ? AND (${alias}.user_id = ? OR ${alias}.user_id IS NULL)`, binds: [user.account_id, user.id] };
  }
  return { sql: `${alias}.account_id = ? AND ${alias}.user_id = ?`, binds: [user.account_id, user.id] };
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

/** Checks the server's ADMIN_PASSWORD (used only for first-run setup and account recovery). */
export async function checkSetupPassword(ctx: Ctx, value: unknown): Promise<void> {
  const { env, request } = ctx;
  if (!env.ADMIN_PASSWORD) throw new HttpError(500, 'ADMIN_PASSWORD is not configured on the server');
  const ipHash = await hashIp(env, request);
  await assertLoginAllowed(env, ipHash);
  const given = typeof value === 'string' ? value.slice(0, 200) : '';
  if (!given || !(await safeEqual(given, env.ADMIN_PASSWORD))) {
    await recordFailedLogin(env, ipHash);
    throw new HttpError(401, 'The admin password is incorrect');
  }
}

export async function userCount(env: Env): Promise<number> {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  return row?.n ?? 0;
}
