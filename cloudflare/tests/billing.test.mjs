// End-to-end check of Free vs Pro, self-serve sign-up and Stripe billing, against a fake Stripe.
// Run it after tests/isolation.test.mjs, on the same local database, with the server pointed at
// the fake Stripe this script starts on STRIPE_MOCK_PORT (default 12111):
//   npx wrangler pages dev dist --port 8788 --binding STRIPE_API_BASE=http://127.0.0.1:12111 \
//     --binding STRIPE_SECRET_KEY=sk_test_fake --binding STRIPE_PRICE_ID=price_test --binding STRIPE_WEBHOOK_SECRET=whsec_test
//   BASE=http://localhost:8788 node tests/billing.test.mjs
// It creates logins and data, so never point it at your live site.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';

const BASE = process.env.BASE ?? 'http://localhost:8788';
const PORT = Number(process.env.STRIPE_MOCK_PORT ?? 12111);
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_test';

// ---------------------------------------------------------------- fake Stripe
const calls = [];
let subscription = null;
const stripeServer = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    const params = new URLSearchParams(req.method === 'GET' ? url.search : body);
    calls.push({ method: req.method, path: url.pathname, params, auth: req.headers.authorization });
    const send = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    if (req.method === 'POST' && url.pathname === '/v1/customers') return send({ id: 'cus_test_1' });
    if (req.method === 'POST' && url.pathname === '/v1/checkout/sessions') return send({ id: 'cs_1', url: 'https://checkout.stripe.test/cs_1' });
    if (req.method === 'POST' && url.pathname === '/v1/billing_portal/sessions') return send({ url: 'https://billing.stripe.test/portal' });
    if (url.pathname === '/v1/subscriptions/sub_1') {
      if (req.method === 'POST' && subscription) subscription.items.data[0].quantity = Number(params.get('items[0][quantity]'));
      return subscription ? send(subscription) : send({ error: { message: 'No such subscription' } }, 404);
    }
    send({ error: { message: `Unexpected ${req.method} ${url.pathname}` } }, 400);
  });
});
await new Promise((r) => stripeServer.listen(PORT, '127.0.0.1', r));
const lastCall = (path) => [...calls].reverse().find((c) => c.path === path);

// ---------------------------------------------------------------- helpers
function client() {
  let cookie = '';
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), Origin: BASE, ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    const text = await res.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data };
  };
  return {
    call,
    get: (p) => call('GET', p),
    post: (p, b) => call('POST', p, b ?? {}),
    put: (p, b) => call('PUT', p, b ?? {}),
  };
}

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}\n    ${err.stack ?? err.message}`);
    process.exitCode = 1;
    stripeServer.close();
    throw err;
  }
}

function signed(event, secret = WEBHOOK_SECRET) {
  const body = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return { body, header: `t=${t},v1=${v1}` };
}
const anon = client();
const sendEvent = (event, secret) => {
  const { body, header } = signed(event, secret);
  return anon.call('POST', '/api/stripe/webhook', body, { 'Content-Type': 'application/json', 'Stripe-Signature': header });
};
const waitFor = async (check, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};

const owner = client();
const fay = client();
let fayAccount;
let fayCardId;
const proCard = {
  slug: 'fay',
  name: 'Fay Free',
  socials: [],
  theme_color: '#2563eb',
  theme_mode: 'light',
  is_active: true,
  card_style: 'hologram',
  holo_photo: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  booking_url: 'https://cal.com/fay/30min',
  webhook_url: 'https://example.com/fay-hook',
};

// ---------------------------------------------------------------- sign-up and the Free plan
await step('anyone can sign up for a free account and is signed in', async () => {
  assert.equal((await owner.post('/api/auth/login', { email: 'owen@acme.test', password: 'owner-pass-1' })).status, 200);
  assert.equal((await anon.post('/api/auth/signup', { name: 'Fay Free', email: 'fay@free.test', password: 'short' })).status, 400);
  assert.equal((await anon.post('/api/auth/signup', { name: 'Bot', email: 'bot@free.test', password: 'long-enough-1', website: 'spam.com' })).status, 400);
  assert.equal((await anon.post('/api/auth/signup', { name: 'Taken', email: 'OWEN@acme.test', password: 'long-enough-1' })).status, 409);
  const r = await fay.post('/api/auth/signup', { name: 'Fay Free', email: 'Fay@Free.test', password: 'free-pass-1', company: 'Free Co' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.user.role, 'owner');
  assert.equal(r.data.user.must_change_password, false);
  assert.equal(r.data.account.name, 'Free Co');
  assert.equal(r.data.account.pro, false);
  fayAccount = r.data.account.id;
  const me = await fay.get('/api/auth/me');
  assert.equal(me.data.account.pro, false);
  assert.equal((await fay.get('/api/platform/accounts')).status, 403);
});
await step('the app owner sees the sign-up in Accounts, on Free', async () => {
  const a = (await owner.get('/api/platform/accounts')).data.accounts.find((x) => x.id === fayAccount);
  assert.equal(a.signup_source, 'self');
  assert.equal(a.plan_status, 'free');
  assert.equal(a.comped, false);
  assert.equal(a.active_user_count, 1);
  const own = (await owner.get('/api/platform/accounts')).data.accounts.find((x) => x.name === 'Acme');
  assert.equal(own.comped, true, 'companies from before billing keep everything');
});
await step('on Free, the public card leaves out the Pro extras', async () => {
  const r = await fay.post('/api/admin/cards', proCard);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  fayCardId = r.data.card.id;
  assert.equal(r.data.card.booking_url, proCard.booking_url, 'settings are kept for when Pro is on');
  const pub = (await anon.get('/api/cards/fay')).data;
  assert.equal(pub.card_style, 'classic');
  assert.equal(pub.booking_url, '');
  assert.equal(pub.pitch_audio_url, '');
  assert.equal(pub.name, 'Fay Free');
});
await step('on Free, Pro endpoints answer 402', async () => {
  assert.equal((await fay.get('/api/admin/analytics?days=7')).status, 402);
  assert.equal((await fay.post('/api/ocr', { image: 'data:image/png;base64,AAAA' })).status, 402);
  assert.equal((await fay.post('/api/admin/pitch/polish', { draft: 'I help teams.', seconds: 30 })).status, 402);
  assert.equal((await fay.post('/api/admin/webhook-test', { url: 'https://example.com/hook' })).status, 402);
  assert.equal((await owner.get('/api/admin/analytics?days=7')).status, 200, 'a comped company has Pro');
});
await step('on Free, leads are saved but not sent to the CRM', async () => {
  const r = await fay.post('/api/scan/leads', { contact: { name: 'Paper Person', email: 'p@paper.test' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.webhook, false);
  assert.equal((await fay.get('/api/admin/leads')).data.total, 1);
});

// ---------------------------------------------------------------- Stripe
await step('the plan shows Free with a trial available', async () => {
  const p = (await fay.get('/api/billing')).data.plan;
  assert.deepEqual(
    { pro: p.pro, status: p.status, trial_used: p.trial_used, billing_enabled: p.billing_enabled, seats: p.seats },
    { pro: false, status: 'free', trial_used: false, billing_enabled: true, seats: 1 },
  );
});
await step('checkout asks Stripe for one seat with a 7-day trial', async () => {
  const r = await fay.post('/api/billing/checkout');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.url, 'https://checkout.stripe.test/cs_1');
  assert.equal(lastCall('/v1/customers').params.get('metadata[bizcard_account_id]'), String(fayAccount));
  const c = lastCall('/v1/checkout/sessions');
  assert.equal(c.auth, 'Bearer sk_test_fake');
  assert.equal(c.params.get('mode'), 'subscription');
  assert.equal(c.params.get('customer'), 'cus_test_1');
  assert.equal(c.params.get('client_reference_id'), String(fayAccount));
  assert.equal(c.params.get('line_items[0][price]'), 'price_test');
  assert.equal(c.params.get('line_items[0][quantity]'), '1');
  assert.equal(c.params.get('subscription_data[trial_period_days]'), '7');
  assert.equal(c.params.get('subscription_data[metadata][bizcard_account_id]'), String(fayAccount));
  assert.equal(c.params.get('metadata[bizcard_account_id]'), String(fayAccount));
  assert.match(c.params.get('success_url'), /\/admin\/billing\?checkout=done$/);
  assert.equal((await owner.post('/api/billing/checkout')).status, 400, 'a comped company has nothing to buy');
});
await step('webhooks with a bad or missing signature are refused', async () => {
  const event = { id: 'evt_bad', type: 'customer.subscription.deleted', data: { object: {} } };
  assert.equal((await sendEvent(event, 'whsec_wrong')).status, 400);
  assert.equal((await anon.call('POST', '/api/stripe/webhook', JSON.stringify(event), { 'Content-Type': 'application/json' })).status, 400);
});
await step("other apps' subscriptions on the same Stripe account are ignored", async () => {
  // Another app's subscription that happens to use a plain account_id that matches Fay's company.
  const foreign = {
    id: 'sub_other',
    status: 'active',
    customer: 'cus_other_app',
    trial_end: null,
    metadata: { account_id: String(fayAccount) },
    items: { data: [{ id: 'si_other', quantity: 3, price: { id: 'price_other_app' } }] },
  };
  assert.equal((await sendEvent({ id: 'evt_foreign_1', type: 'customer.subscription.created', data: { object: foreign } })).status, 200);
  const session = { id: 'cs_other', client_reference_id: String(fayAccount), customer: 'cus_other_app', subscription: 'sub_other', metadata: {} };
  assert.equal((await sendEvent({ id: 'evt_foreign_2', type: 'checkout.session.completed', data: { object: session } })).status, 200);
  const p = (await fay.get('/api/billing')).data.plan;
  assert.equal(p.pro, false);
  assert.equal(p.status, 'free');
  assert.equal(p.has_billing, true, 'still the customer this app created, not the other app’s');
  assert.ok(!calls.some((c) => c.path === '/v1/subscriptions/sub_other'), 'never even looked up');
});
await step('a completed checkout turns on Pro (trial)', async () => {
  const trialEnd = Math.floor(Date.now() / 1000) + 7 * 86400;
  subscription = {
    id: 'sub_1',
    object: 'subscription',
    status: 'trialing',
    customer: 'cus_test_1',
    trial_end: trialEnd,
    metadata: { bizcard_account_id: String(fayAccount) },
    items: { data: [{ id: 'si_1', quantity: 1, current_period_end: trialEnd, price: { id: 'price_test' } }] },
  };
  const event = {
    id: 'evt_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_1',
        client_reference_id: String(fayAccount),
        customer: 'cus_test_1',
        subscription: 'sub_1',
        metadata: { bizcard_account_id: String(fayAccount) },
      },
    },
  };
  const r = await sendEvent(event);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await sendEvent(event)).data.duplicate, true, 'a repeated event is ignored');
  const p = (await fay.get('/api/billing')).data.plan;
  assert.equal(p.pro, true);
  assert.equal(p.status, 'trialing');
  assert.equal(p.trial_used, true);
  assert.equal(p.has_billing, true);
  assert.ok(p.trial_ends_at && Math.abs(Date.parse(p.trial_ends_at) / 1000 - trialEnd) < 2);
  assert.equal((await fay.get('/api/auth/me')).data.account.pro, true);
  const pub = (await anon.get('/api/cards/fay')).data;
  assert.equal(pub.card_style, 'hologram');
  assert.equal(pub.booking_url, proCard.booking_url);
  assert.equal((await fay.get('/api/admin/analytics?days=7')).status, 200);
  assert.equal((await fay.post('/api/billing/checkout')).status, 400, 'no second checkout while Pro');
});
await step('adding and removing people updates the seats on Stripe', async () => {
  const add = await fay.post('/api/admin/team', { name: 'Finn', email: 'finn@free.test', role: 'member', password: 'temp-pass-9' });
  assert.equal(add.status, 201);
  assert.ok(await waitFor(() => lastCall('/v1/subscriptions/sub_1')?.params.get('items[0][quantity]') === '2'), 'seat count sent to Stripe');
  const up = lastCall('/v1/subscriptions/sub_1');
  assert.equal(up.method, 'POST');
  assert.equal(up.params.get('items[0][id]'), 'si_1');
  assert.equal(up.params.get('proration_behavior'), 'create_prorations');
  assert.ok(await waitFor(async () => (await fay.get('/api/billing')).data.plan.seats === 2));
  assert.equal((await fay.put(`/api/admin/team/${add.data.member.id}`, { is_active: false })).status, 200);
  assert.ok(await waitFor(() => lastCall('/v1/subscriptions/sub_1')?.params.get('items[0][quantity]') === '1'), 'back to one seat');
});
await step('Manage billing opens the Stripe portal', async () => {
  const r = await fay.post('/api/billing/portal');
  assert.equal(r.status, 200);
  assert.equal(r.data.url, 'https://billing.stripe.test/portal');
  assert.equal(lastCall('/v1/billing_portal/sessions').params.get('customer'), 'cus_test_1');
});
await step('a failed renewal keeps Pro while Stripe retries; a cancel goes back to Free', async () => {
  const pastDue = { ...subscription, status: 'past_due', trial_end: null };
  assert.equal((await sendEvent({ id: 'evt_2', type: 'customer.subscription.updated', data: { object: pastDue } })).status, 200);
  let p = (await fay.get('/api/billing')).data.plan;
  assert.equal(p.status, 'past_due');
  assert.equal(p.pro, true);
  const ended = { ...subscription, status: 'canceled' };
  assert.equal((await sendEvent({ id: 'evt_3', type: 'customer.subscription.deleted', data: { object: ended } })).status, 200);
  p = (await fay.get('/api/billing')).data.plan;
  assert.equal(p.status, 'canceled');
  assert.equal(p.pro, false);
  assert.equal(p.trial_used, true);
  assert.equal((await anon.get('/api/cards/fay')).data.card_style, 'classic');
  assert.equal((await fay.get('/api/admin/analytics?days=7')).status, 402);
});
await step('a second checkout has no free trial', async () => {
  assert.equal((await fay.post('/api/billing/checkout')).status, 200);
  const c = lastCall('/v1/checkout/sessions');
  assert.equal(c.params.get('subscription_data[trial_period_days]'), null);
  assert.equal(c.params.get('customer'), 'cus_test_1', 'reuses the Stripe customer');
});

// ---------------------------------------------------------------- free Pro from the app owner
await step('only the app owner can give a company Pro for free', async () => {
  assert.equal((await fay.put(`/api/platform/accounts/${fayAccount}`, { comped: true })).status, 403);
  const r = await owner.put(`/api/platform/accounts/${fayAccount}`, { comped: true });
  assert.equal(r.status, 200);
  assert.equal(r.data.account.comped, true);
  assert.equal((await fay.get('/api/auth/me')).data.account.pro, true);
  assert.equal((await anon.get('/api/cards/fay')).data.card_style, 'hologram');
  const mine = (await owner.get('/api/auth/me')).data.account.id;
  assert.equal((await owner.put(`/api/platform/accounts/${mine}`, { comped: false })).status, 400, "can't switch off your own");
  assert.equal((await owner.put(`/api/platform/accounts/${fayAccount}`, { comped: false })).status, 200);
  assert.equal((await fay.get('/api/auth/me')).data.account.pro, false);
  assert.equal((await owner.put('/api/platform/accounts/99999', { comped: true })).status, 404);
});

stripeServer.close();
console.log(`\n${passed} checks passed`);
