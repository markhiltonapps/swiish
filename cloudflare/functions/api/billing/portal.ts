// POST /api/billing/portal — owners and admins: Stripe's billing portal (card, invoices, cancel).
import { requireUser } from '../../../server/auth';
import { openPortal } from '../../../server/billing';
import { handle, json } from '../../../server/http';

export const onRequestPost = handle(async (ctx) => {
  const user = await requireUser(ctx, { manager: true });
  return json({ url: await openPortal(ctx, user) });
});
