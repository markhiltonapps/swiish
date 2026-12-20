// Free vs Pro. Pro comes from a Stripe subscription (one seat per active person) or is given free
// ("comped") by the app owner. Stripe's webhook keeps accounts.plan_status in step.
import { PRO_STATUSES, TRIAL_DAYS, type AccountPlan, type PlanStatus } from '../shared/plans';
import type { AuthUser } from './auth';
import type { Ctx, Env } from './env';
import { HttpError } from './http';
import { billingEnabled, stripe } from './stripe';

const PRO_LIST = PRO_STATUSES.map((s) => `'${s}'`).join(', ');

/** SQL that is 1 when the account (alias `a`) has Pro. */
export const proSql = (a = 'a') => `(${a}.comped = 1 OR ${a}.plan_status IN (${PRO_LIST}))`;

/**
 * Metadata key that marks a Stripe object as this app's. The Stripe account may be shared with other
 * apps, whose webhooks and ours all receive every subscription event, so we only act on our own.
 */
export const META_KEY = 'bizcard_account_id';

export const PRO_REQUIRED = 'That’s a Pro feature. Start your free trial on the Billing page.';

interface AccountBillingRow {
  id: number;
  name: string;
  plan_status: PlanStatus;
  comped: number;
  seats: number;
  trial_used: number;
  trial_ends_at: string | null;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_item_id: string | null;
}

const BILLING_COLS = `id, name, plan_status, comped, seats, trial_used, trial_ends_at, current_period_end,
  stripe_customer_id, stripe_subscription_id, stripe_item_id`;

async function loadAccount(env: Env, accountId: number): Promise<AccountBillingRow> {
  const row = await env.DB.prepare(`SELECT ${BILLING_COLS} FROM accounts WHERE id = ?`).bind(accountId).first<AccountBillingRow>();
  if (!row) throw new HttpError(404, 'Account not found');
  return row;
}

export function isProRow(r: Pick<AccountBillingRow, 'comped' | 'plan_status'>): boolean {
  return r.comped === 1 || PRO_STATUSES.includes(r.plan_status);
}

export async function loadPlan(env: Env, accountId: number): Promise<AccountPlan> {
  const r = await loadAccount(env, accountId);
  return {
    pro: isProRow(r),
    status: r.plan_status,
    comped: r.comped === 1,
    seats: r.seats || (await activeSeats(env, accountId)),
    trial_ends_at: r.plan_status === 'trialing' ? r.trial_ends_at : null,
    renews_at: r.stripe_subscription_id ? r.current_period_end : null,
    trial_used: r.trial_used === 1,
    has_billing: Boolean(r.stripe_customer_id),
    billing_enabled: billingEnabled(env),
  };
}

/** Throws 402 unless the signed-in person's company has Pro. */
export function requirePro(user: AuthUser): void {
  if (!user.pro) throw new HttpError(402, PRO_REQUIRED);
}

export async function activeSeats(env: Env, accountId: number): Promise<number> {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE account_id = ? AND is_active = 1')
    .bind(accountId)
    .first<{ n: number }>();
  return Math.max(1, row?.n ?? 1);
}

/** Stripe Checkout for Pro: one seat per active person, with the 7-day trial if it hasn't been used. */
export async function startCheckout(ctx: Ctx, user: AuthUser): Promise<string> {
  const { env } = ctx;
  if (!billingEnabled(env)) throw new HttpError(503, 'Billing isn’t set up yet. Please try again later.');
  const acct = await loadAccount(env, user.account_id);
  if (acct.comped) throw new HttpError(400, 'Your company already has Pro for free.');
  if (acct.stripe_subscription_id && isProRow(acct)) throw new HttpError(400, 'You already have Pro. Use Manage billing to make changes.');
  const customer = acct.stripe_customer_id ?? (await createCustomer(env, user, acct));
  const origin = new URL(ctx.request.url).origin;
  const seats = await activeSeats(env, user.account_id);
  const session = await stripe<{ url: string }>(env, 'POST', 'checkout/sessions', {
    mode: 'subscription',
    customer,
    client_reference_id: String(user.account_id),
    metadata: { [META_KEY]: String(user.account_id) },
    line_items: [{ price: env.STRIPE_PRICE_ID, quantity: seats }],
    subscription_data: {
      metadata: { [META_KEY]: String(user.account_id) },
      trial_period_days: acct.trial_used ? undefined : TRIAL_DAYS,
    },
    allow_promotion_codes: true,
    success_url: `${origin}/admin/billing?checkout=done`,
    cancel_url: `${origin}/admin/billing`,
  });
  return session.url;
}

async function createCustomer(env: Env, user: AuthUser, acct: AccountBillingRow): Promise<string> {
  const c = await stripe<{ id: string }>(env, 'POST', 'customers', {
    email: user.email,
    name: acct.name,
    metadata: { [META_KEY]: String(acct.id) },
  });
  await env.DB.prepare('UPDATE accounts SET stripe_customer_id = ? WHERE id = ?').bind(c.id, acct.id).run();
  return c.id;
}

/** Stripe's customer portal: change card, see invoices, cancel. */
export async function openPortal(ctx: Ctx, user: AuthUser): Promise<string> {
  const acct = await loadAccount(ctx.env, user.account_id);
  if (!acct.stripe_customer_id) throw new HttpError(400, 'There’s no billing to manage yet.');
  const session = await stripe<{ url: string }>(ctx.env, 'POST', 'billing_portal/sessions', {
    customer: acct.stripe_customer_id,
    return_url: `${new URL(ctx.request.url).origin}/admin/billing`,
  });
  return session.url;
}

/** After someone is added, deactivated or reactivated: bill the new number of seats (prorated). */
export function syncSeats(ctx: Ctx, accountId: number): void {
  ctx.waitUntil(
    (async () => {
      const acct = await loadAccount(ctx.env, accountId);
      if (!acct.stripe_subscription_id || !acct.stripe_item_id || !isProRow(acct) || acct.comped) return;
      const seats = await activeSeats(ctx.env, accountId);
      if (seats === acct.seats) return;
      await stripe(ctx.env, 'POST', `subscriptions/${acct.stripe_subscription_id}`, {
        items: [{ id: acct.stripe_item_id, quantity: seats }],
        proration_behavior: 'create_prorations',
      });
      await ctx.env.DB.prepare('UPDATE accounts SET seats = ? WHERE id = ?').bind(seats, accountId).run();
    })().catch((err) => console.error('Seat sync failed', accountId, err)),
  );
}

export interface StripeSubscription {
  id: string;
  status: string;
  customer: string;
  trial_end: number | null;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items?: { data?: { id: string; quantity?: number; current_period_end?: number; price?: { id: string } | string }[] };
}

/** True when the subscription was made by this app: our metadata, or our Pro price. */
export function isOurSubscription(env: Env, sub: StripeSubscription): boolean {
  if (sub.metadata?.[META_KEY]) return true;
  const priceId = (p: { id: string } | string | undefined) => (typeof p === 'string' ? p : p?.id);
  return Boolean(env.STRIPE_PRICE_ID) && Boolean(sub.items?.data?.some((i) => priceId(i.price) === env.STRIPE_PRICE_ID));
}

function planStatusOf(stripeStatus: string): PlanStatus {
  switch (stripeStatus) {
    case 'trialing':
    case 'active':
    case 'past_due':
    case 'unpaid':
    case 'canceled':
    case 'incomplete':
      return stripeStatus;
    case 'incomplete_expired':
      return 'canceled';
    case 'paused':
      return 'unpaid';
    default:
      return 'free';
  }
}

const iso = (unix: number | null | undefined) => (unix ? new Date(unix * 1000).toISOString() : null);

/** Copies a Stripe subscription onto its account. Returns false when it isn't ours or no account matches it. */
export async function applySubscription(env: Env, sub: StripeSubscription): Promise<boolean> {
  if (!isOurSubscription(env, sub)) return false;
  const byMeta = Number(sub.metadata?.[META_KEY]);
  const row = await env.DB.prepare(`SELECT id, stripe_subscription_id FROM accounts WHERE stripe_customer_id = ? OR id = ?
     ORDER BY stripe_customer_id = ? DESC LIMIT 1`,
  )
    .bind(sub.customer, Number.isInteger(byMeta) && byMeta > 0 ? byMeta : -1, sub.customer)
    .first<{ id: number; stripe_subscription_id: string | null }>();
  if (!row) return false;
  const status = planStatusOf(sub.status);
  const ended = status === 'canceled';
  // An older, replaced subscription ending mustn't switch off the current one.
  if (ended && row.stripe_subscription_id && row.stripe_subscription_id !== sub.id) return true;
  const item = sub.items?.data?.[0];
  await env.DB.prepare(
    `UPDATE accounts SET plan_status = ?, stripe_customer_id = ?, stripe_subscription_id = ?, stripe_item_id = ?, seats = ?,
       trial_ends_at = ?, current_period_end = ?, trial_used = CASE WHEN ? THEN 1 ELSE trial_used END
     WHERE id = ?`,
  )
    .bind(
      status,
      sub.customer,
      ended ? null : sub.id,
      ended ? null : (item?.id ?? null),
      ended ? 0 : (item?.quantity ?? 1),
      iso(sub.trial_end),
      iso(sub.current_period_end ?? item?.current_period_end),
      sub.trial_end ? 1 : 0,
      row.id,
    )
    .run();
  return true;
}
