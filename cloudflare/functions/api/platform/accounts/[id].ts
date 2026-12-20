// The app owner's support tools for one company (app owner only):
// GET  /api/platform/accounts/:id — the company, its plan and payment health, and its people.
// PUT  /api/platform/accounts/:id { comped?, suspended?, support_note?, price_cents? }
//        comped: Pro free. suspended: block the company (nobody can sign in, its cards are hidden).
//        price_cents: its own price per person per month, or null for the standard price.
// POST /api/platform/accounts/:id { action: "refresh" } — re-read its subscription and card from Stripe.
import { ACCOUNT_SELECT, toAccountSummary, type AccountSummaryRow } from '../../../../server/accounts';
import { requireUser } from '../../../../server/auth';
import { refreshFromStripe, setCustomPrice } from '../../../../server/billing';
import type { Ctx } from '../../../../server/env';
import { HttpError, handle, json, param, readJson } from '../../../../server/http';
import { StripeError } from '../../../../server/stripe';
import { TEAM_SELECT, toTeamMember, type TeamRow } from '../../../../server/team';
import { str } from '../../../../server/validate';
import { MAX_PRICE_CENTS, MIN_PRICE_CENTS, formatUsd } from '../../../../shared/plans';
import type { AccountDetail } from '../../../../shared/types';

async function detail(ctx: Ctx, id: number): Promise<AccountDetail> {
  const row = await ctx.env.DB.prepare(`${ACCOUNT_SELECT} WHERE a.id = ?`).bind(id).first<AccountSummaryRow>();
  if (!row) throw new HttpError(404, 'Account not found');
  const { results } = await ctx.env.DB.prepare(`${TEAM_SELECT} WHERE u.account_id = ? ORDER BY u.role = 'owner' DESC, u.name`)
    .bind(id)
    .all<TeamRow>();
  return { account: toAccountSummary(row), members: results.map(toTeamMember) };
}

/** Stripe's own words for the app owner, so a missing key permission is easy to fix. */
async function viaStripe(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (err) {
    if (err instanceof StripeError) {
      const hint = err.stripeStatus === 403 || /permission/i.test(err.stripeMessage) ? ' Your Stripe key may need more permissions (see the README).' : '';
      throw new HttpError(502, `Stripe said: ${err.stripeMessage}.${hint}`);
    }
    throw err;
  }
}

export const onRequestGet = handle(async (ctx) => {
  await requireUser(ctx, { platform: true });
  return json(await detail(ctx, Number(param(ctx, 'id'))));
});

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx, { platform: true });
  const id = Number(param(ctx, 'id'));
  const DB = ctx.env.DB;
  const body = await readJson(ctx.request, 8192);
  const current = await DB.prepare('SELECT id FROM accounts WHERE id = ?').bind(id).first();
  if (!current) throw new HttpError(404, 'Account not found');
  const own = id === user.account_id;
  let changed = false;

  if (body.comped !== undefined) {
    if (typeof body.comped !== 'boolean') throw new HttpError(400, 'comped must be true or false');
    if (!body.comped && own) throw new HttpError(400, 'Your own company always has Pro');
    await DB.prepare('UPDATE accounts SET comped = ? WHERE id = ?').bind(body.comped ? 1 : 0, id).run();
    changed = true;
  }
  if (body.suspended !== undefined) {
    if (typeof body.suspended !== 'boolean') throw new HttpError(400, 'suspended must be true or false');
    if (body.suspended && own) throw new HttpError(400, 'You can’t block your own company');
    await DB.prepare('UPDATE accounts SET suspended = ? WHERE id = ?').bind(body.suspended ? 1 : 0, id).run();
    changed = true;
  }
  if (body.support_note !== undefined) {
    await DB.prepare('UPDATE accounts SET support_note = ? WHERE id = ?').bind(str(body.support_note, 4000), id).run();
    changed = true;
  }
  if (body.price_cents !== undefined) {
    const cents = body.price_cents;
    if (cents !== null && (typeof cents !== 'number' || !Number.isInteger(cents) || cents < MIN_PRICE_CENTS || cents > MAX_PRICE_CENTS)) {
      throw new HttpError(400, `The price must be between ${formatUsd(MIN_PRICE_CENTS)} and ${formatUsd(MAX_PRICE_CENTS)}. To charge nothing, use Free Pro.`);
    }
    await viaStripe(() => setCustomPrice(ctx.env, id, cents as number | null));
    changed = true;
  }
  if (!changed) throw new HttpError(400, 'Nothing to change');
  return json(await detail(ctx, id));
});

export const onRequestPost = handle(async (ctx) => {
  await requireUser(ctx, { platform: true });
  const id = Number(param(ctx, 'id'));
  const body = await readJson(ctx.request, 1024);
  if (body.action !== 'refresh') throw new HttpError(400, 'Unknown action');
  await detail(ctx, id);
  await viaStripe(() => refreshFromStripe(ctx.env, id));
  return json(await detail(ctx, id));
});
