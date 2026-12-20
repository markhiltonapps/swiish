// PUT /api/platform/accounts/:id { comped } — app owner only: give a company Pro free, or take it back.
// Taking it back leaves any Stripe subscription as it is.
import { ACCOUNT_SELECT, toAccountSummary, type AccountSummaryRow } from '../../../../server/accounts';
import { requireUser } from '../../../../server/auth';
import { HttpError, handle, json, param, readJson } from '../../../../server/http';

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx, { platform: true });
  const id = Number(param(ctx, 'id'));
  const body = await readJson(ctx.request, 1024);
  if (typeof body.comped !== 'boolean') throw new HttpError(400, 'Nothing to change');
  if (!body.comped && id === user.account_id) throw new HttpError(400, 'Your own company always has Pro');
  const res = await ctx.env.DB.prepare('UPDATE accounts SET comped = ? WHERE id = ?').bind(body.comped ? 1 : 0, id).run();
  if (!res.meta.changes) throw new HttpError(404, 'Account not found');
  const row = await ctx.env.DB.prepare(`${ACCOUNT_SELECT} WHERE a.id = ?`).bind(id).first<AccountSummaryRow>();
  return json({ account: toAccountSummary(row!) });
});
