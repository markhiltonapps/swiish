// A small Stripe client over fetch (no SDK, so it runs as-is in Pages Functions).
import type { Env } from './env';
import { hmac, safeEqual } from './crypto';
import { HttpError } from './http';

/** A refusal from Stripe. The customer sees a general message; the app owner's tools show Stripe's own words. */
export class StripeError extends HttpError {
  constructor(
    public stripeStatus: number,
    public stripeMessage: string,
  ) {
    super(502, 'The payment service didn’t respond as expected. Please try again.');
  }
}

type Param = string | number | boolean | null | undefined | Param[] | { [k: string]: Param };

/** Stripe's form encoding: nested objects and arrays become a[b][0][c]=… */
export function formEncode(params: Record<string, Param>): string {
  const out: string[] = [];
  const walk = (prefix: string, v: Param) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x, i) => walk(`${prefix}[${i}]`, x));
    else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(`${prefix}[${k}]`, x);
    else out.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(v))}`);
  };
  for (const [k, v] of Object.entries(params)) walk(k, v);
  return out.join('&');
}

export function billingEnabled(env: Env): boolean {
  return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_ID && env.STRIPE_WEBHOOK_SECRET);
}

export async function stripe<T = Record<string, unknown>>(
  env: Env,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  params: Record<string, Param> = {},
): Promise<T> {
  if (!env.STRIPE_SECRET_KEY) throw new HttpError(503, 'Billing isn’t set up yet. Please try again later.');
  const base = (env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/$/, '');
  const body = formEncode(params);
  const url = `${base}/v1/${path}${method === 'GET' && body ? `?${body}` : ''}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Stripe-Version': '2024-06-20',
    },
    body: method === 'GET' ? undefined : body,
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    console.error('Stripe error', method, path, res.status, data.error?.message);
    throw new StripeError(res.status, data.error?.message || `HTTP ${res.status}`);
  }
  return data;
}

/**
 * Checks a webhook's Stripe-Signature header (t=…,v1=…): HMAC-SHA256 of "t.body" with the
 * endpoint's signing secret, and no more than 5 minutes old.
 */
export async function verifyStripeSignature(secret: string, header: string | null, body: string, now = Date.now()): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || !/^\d+$/.test(t)) return false;
  if (Math.abs(now / 1000 - Number(t)) > 300) return false;
  const expected = [...(await hmac(secret, `${t}.${body}`))].map((b) => b.toString(16).padStart(2, '0')).join('');
  for (const s of sigs) if (await safeEqual(s, expected)) return true;
  return false;
}
