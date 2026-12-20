// GET /api/billing — the company's plan: Free or Pro, trial, seats, renewal.
import { requireUser } from '../../../server/auth';
import { loadPlan } from '../../../server/billing';
import { handle, json } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  return json({ plan: await loadPlan(ctx.env, user.account_id) });
});
