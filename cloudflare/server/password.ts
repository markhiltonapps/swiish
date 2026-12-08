// Password hashing with PBKDF2-SHA256 (Web Crypto, available in Workers).
// Stored as "pbkdf2$<iterations>$<salt>$<hash>" so the cost can be raised later.
import { fromBase64Url, safeEqual, toBase64Url } from './crypto';
import { HttpError } from './http';

const ITERATIONS = 100_000; // the maximum Workers allows
const enc = new TextEncoder();

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return toBase64Url(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${toBase64Url(salt)}$${await derive(password, salt, ITERATIONS)}`;
}

// Used when the email is unknown, so a failed login takes the same time either way.
const DUMMY_HASH = `pbkdf2$${ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [scheme, iter, salt, hash] = (stored ?? DUMMY_HASH).split('$');
  const iterations = Number(iter);
  if (scheme !== 'pbkdf2' || !Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS || !salt || !hash) return false;
  const actual = await derive(password, fromBase64Url(salt), iterations);
  return (await safeEqual(actual, hash)) && Boolean(stored);
}

export const MIN_PASSWORD = 8;

/** Validates a new password and returns it. */
export function newPassword(value: unknown): string {
  const v = typeof value === 'string' ? value : '';
  if (v.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  if (v.length > 200) throw new HttpError(400, 'Password is too long');
  return v;
}
