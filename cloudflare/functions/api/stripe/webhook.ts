// POST /api/stripe/webhook — Stripe tells us when a subscription starts, renews, fails or ends.
// Set this URL as a webhook endpoint in Stripe with these events: checkout.session.completed,
// customer.subscription.created, customer.subscription.updated, customer.subscription.deleted.
import { applySubscription, type StripeSubscription } from '../../../server/billing';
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
    if (event.type === 'checkout.session.completed' && typeof obj.subscription === 'string') {
      const accountId = Number(obj.client_reference_id);
      if (Number.isInteger(accountId) && typeof obj.customer === 'string') {
        await env.DB.prepare('UPDATE accounts SET stripe_customer_id = COALESCE(stripe_customer_id, ?) WHERE id = ?')
          .bind(obj.customer, accountId)
          .run();
      }
      await applySubscription(env, await stripe<StripeSubscription>(env, 'GET', `subscriptions/${obj.subscription}`));
    } else if (event.type.startsWith('customer.subscription.')) {
      await applySubscription(env, obj as unknown as StripeSubscription);
    }
  } catch (err) {
    // Let Stripe retry later.
    await env.DB.prepare('DELETE FROM stripe_events WHERE id = ?').bind(event.id).run();
    throw err;
  }
  return json({ received: true });
});
