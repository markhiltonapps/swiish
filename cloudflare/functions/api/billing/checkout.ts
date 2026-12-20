// POST /api/billing/checkout — owners and admins: a Stripe Checkout link to start Pro (7-day trial the first time).
import { requireUser } from '../../../server/auth';
import { startCheckout } from '../../../server/billing';
import { handle, json } from '../../../server/http';

export const onRequestPost = handle(async (ctx) => {
  const user = await requireUser(ctx, { manager: true });
  return json({ url: await startCheckout(ctx, user) });
});
