// POST /api/stripe/webhook — Stripe tells us when a subscription starts, renews, fails or ends.
// Set this URL as a webhook endpoint in Stripe with these events: checkout.session.completed,
// customer.subscription.created, customer.subscription.updated, customer.subscription.deleted,
// invoice.payment_failed and invoice.paid (the last two show failed payments on the Customers page).
import { META_KEY, applyInvoice, applySubscription, type StripeInvoice, type StripeSubscription } from '../../../server/billing';
import { handle, json } from '../../../server/http';
import { stripe, verifyStripeSignature } from '../../../server/stripe';

interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

export const onRequestPost = handle(async (ctx) => {
  const { env, request } = ctx;
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json({ error: 'Billing is not configured' }, { status: 503 });
  const body = await request.text();
  if (body.length > 512 * 1024 || !(await verifyStripeSignature(secret, request.headers.get('Stripe-Signature'), body))) {
    return json({ error: 'Invalid signature' }, { status: 400 });
  }
  const event = JSON.parse(body) as StripeEvent;
  // Stripe may send an event more than once.
  const fresh = await env.DB.prepare('INSERT OR IGNORE INTO stripe_events (id) VALUES (?)').bind(event.id).run();
  if (!fresh.meta.changes) return json({ received: true, duplicate: true });

  try {
    const obj = event.data.object;
    const meta = obj.metadata as Record<string, string> | undefined;
    // Other apps on the same Stripe account have their own checkouts; only ours carry META_KEY.
    if (event.type === 'checkout.session.completed' && typeof obj.subscription === 'string' && meta?.[META_KEY]) {
      await applySubscription(env, await stripe<StripeSubscription>(env, 'GET', `subscriptions/${obj.subscription}`));
    } else if (event.type.startsWith('customer.subscription.')) {
      await applySubscription(env, obj as unknown as StripeSubscription);
    } else if (event.type === 'invoice.payment_failed' || event.type === 'invoice.paid') {
      // Matched by customer: only this app's customers are in our accounts table.
      await applyInvoice(env, event.type === 'invoice.paid' ? 'paid' : 'failed', obj as unknown as StripeInvoice);
    }
  } catch (err) {
    // Let Stripe retry later.
    await env.DB.prepare('DELETE FROM stripe_events WHERE id = ?').bind(event.id).run();
    throw err;
  }
  return json({ received: true });
});
