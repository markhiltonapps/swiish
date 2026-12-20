// End-to-end check that accounts and people only see their own data.
// Needs a running local server on a FRESH database upgraded from the old single-user schema:
//   npm run build && npx wrangler pages dev --port 8788
//   BASE=http://localhost:8788 ADMIN_PASSWORD=... node tests/isolation.test.mjs
// It creates logins and data, so never point it at your live site.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:8788';
const ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD ?? /^ADMIN_PASSWORD=(.*)$/m.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))?.[1];
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/** A browser-like client with its own cookie. */
function client() {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), Origin: BASE },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, data, headers: res.headers };
  };
  /** A request with a raw body (audio uploads), keeping the same cookie. */
  const raw = async (method, path, headers = {}, body) => {
    const res = await fetch(BASE + path, { method, headers: { ...headers, ...(cookie ? { Cookie: cookie } : {}), Origin: BASE }, body });
    const buf = new Uint8Array(await res.arrayBuffer());
    let data = null;
    try {
      data = JSON.parse(new TextDecoder().decode(buf));
    } catch {
      data = buf;
    }
    return { status: res.status, data, headers: res.headers, bytes: buf.length };
  };
  return {
    raw,
    get: (p) => call('GET', p),
    post: (p, b) => call('POST', p, b ?? {}),
    put: (p, b) => call('PUT', p, b ?? {}),
    del: (p) => call('DELETE', p),
  };
}

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}\n    ${err.message}`);
    process.exitCode = 1;
    throw err;
  }
}

const card = (slug, name) => ({ slug, name, socials: [], theme_color: '#2563eb', theme_mode: 'light', is_active: true });
const anon = client();
const owner = client();
const mia = client();
const oscar = client();
let miaId;
let miaCardId;

await step('before setup, /me asks for setup', async () => {
  const r = await anon.get('/api/auth/me');
  assert.equal(r.status, 401);
  assert.equal(r.data.needs_setup, true);
});
await step('admin pages are closed when signed out', async () => {
  assert.equal((await anon.get('/api/admin/cards')).status, 401);
  assert.equal((await anon.get('/api/admin/leads')).status, 401);
});
await step('setup rejects a wrong admin password', async () => {
  const r = await anon.post('/api/auth/setup', { admin_password: 'nope', account_name: 'Acme', name: 'Owen', email: 'owen@acme.test', password: 'owner-pass-1' });
  assert.equal(r.status, 401);
});
await step('setup creates the owner and claims old data', async () => {
  const r = await owner.post('/api/auth/setup', { admin_password: ADMIN_PASSWORD, account_name: 'Acme', name: 'Owen', email: 'Owen@Acme.test', password: 'owner-pass-1' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.user.role, 'owner');
  assert.equal(r.data.user.is_platform_admin, true);
  const cards = (await owner.get('/api/admin/cards')).data.cards;
  assert.deepEqual(cards.map((c) => [c.slug, c.owner_name]), [['legacy', 'Owen']]);
  const leads = (await owner.get('/api/admin/leads')).data;
  assert.equal(leads.total, 1);
  assert.equal(leads.leads[0].user_name, 'Owen');
  assert.equal((await owner.get('/api/admin/settings')).data.webhook_url, 'https://example.com/hook');
});
await step('setup cannot run twice', async () => {
  const r = await anon.post('/api/auth/setup', { admin_password: ADMIN_PASSWORD, account_name: 'X', name: 'X', email: 'x@x.test', password: 'xxxxxxxx' });
  assert.equal(r.status, 409);
});
await step('login is case-insensitive on email and rejects bad passwords', async () => {
  const c = client();
  assert.equal((await c.post('/api/auth/login', { email: 'owen@acme.test', password: 'wrong-pass' })).status, 401);
  assert.equal((await c.post('/api/auth/login', { email: 'OWEN@acme.test', password: 'owner-pass-1' })).status, 200);
});
await step('owner adds a member with a temporary password', async () => {
  const r = await owner.post('/api/admin/team', { name: 'Mia', email: 'mia@acme.test', role: 'member', password: 'temp-pass-1' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  miaId = r.data.member.id;
  assert.equal(r.data.member.must_change_password, true);
  assert.equal((await owner.post('/api/admin/team', { name: 'Dup', email: 'MIA@acme.test', role: 'member', password: 'temp-pass-1' })).status, 409);
  assert.equal((await owner.post('/api/admin/team', { name: 'Boss', email: 'boss@acme.test', role: 'owner', password: 'temp-pass-1' })).status, 400);
});
await step('a temporary password must be changed before anything else', async () => {
  const r = await mia.post('/api/auth/login', { email: 'mia@acme.test', password: 'temp-pass-1' });
  assert.equal(r.data.user.must_change_password, true);
  assert.equal((await mia.get('/api/admin/cards')).status, 403);
  assert.equal((await mia.put('/api/auth/password', { current_password: 'temp-pass-1', new_password: 'mia-pass-12' })).status, 200);
  assert.equal((await mia.get('/api/admin/cards')).status, 200);
});
await step('a member creates a card that belongs to them, even if they ask otherwise', async () => {
  const r = await mia.post('/api/admin/cards', { ...card('mia', 'Mia Member'), owner_user_id: 1 });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  miaCardId = r.data.card.id;
  assert.equal(r.data.card.owner_user_id, miaId);
});
await step('a member sees only their own cards', async () => {
  const cards = (await mia.get('/api/admin/cards')).data.cards;
  assert.deepEqual(cards.map((c) => c.slug), ['mia']);
  assert.equal((await mia.get('/api/admin/cards/1')).status, 404);
  assert.equal((await mia.put('/api/admin/cards/1', card('legacy', 'Hijack'))).status, 404);
  assert.equal((await mia.del('/api/admin/cards/1')).status, 404);
  assert.deepEqual((await mia.get('/api/me/cards')).data.cards.map((c) => c.slug), ['mia']);
});
await step("a member can't see the owner's leads", async () => {
  assert.equal((await mia.get('/api/admin/leads')).data.total, 0);
  assert.equal((await mia.get('/api/admin/leads?user_id=1')).data.total, 0);
  assert.equal((await mia.get('/api/admin/leads/1/vcard')).status, 404);
  assert.equal((await mia.del('/api/admin/leads/1')).status, 404);
  const csv = (await mia.get('/api/admin/export-leads')).data;
  assert.ok(!String(csv).includes('Old Lead'));
});
await step('a member cannot manage the team, settings or accounts', async () => {
  assert.equal((await mia.get('/api/admin/team')).status, 403);
  assert.equal((await mia.post('/api/admin/team', { name: 'Z', email: 'z@acme.test', password: 'zzzzzzzz' })).status, 403);
  assert.equal((await mia.put('/api/admin/settings', { account_name: 'Pwned', webhook_url: '' })).status, 403);
  assert.equal((await mia.get('/api/platform/accounts')).status, 403);
  assert.equal((await mia.get('/api/admin/settings')).data.can_edit, false);
});
await step("exchange-form leads go to the card's owner", async () => {
  assert.equal((await anon.post('/api/exchange/mia', { name: 'Visitor V', email: 'v@example.com' })).status, 201);
  const mine = (await mia.get('/api/admin/leads')).data;
  assert.equal(mine.total, 1);
  assert.equal(mine.leads[0].user_name, 'Mia');
});
await step('scanned leads go to the scanner and their card', async () => {
  const r = await mia.post('/api/scan/leads', { contact: { name: 'Scanned S', company: 'Paper Co' }, card_id: 1 });
  assert.equal(r.status, 201);
  const leads = (await mia.get('/api/admin/leads?source=scan')).data.leads;
  assert.equal(leads.length, 1);
  assert.equal(leads[0].card_slug, 'mia');
});
await step('people can edit their own leads, and only those', async () => {
  const lead = (await mia.get('/api/admin/leads?source=scan')).data.leads[0];
  const fixed = { ...lead, name: 'Scanned Smith', email: 'S.Smith@Paper.co', notes: 'Met at the expo' };
  const r = await mia.put(`/api/admin/leads/${lead.id}`, { contact: fixed });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.lead.name, 'Scanned Smith');
  assert.equal(r.data.lead.email, 'S.Smith@Paper.co');
  assert.equal(r.data.webhook, null, 'nothing is sent unless asked');
  assert.equal((await mia.get(`/api/admin/leads/${lead.id}`)).data.lead.notes, 'Met at the expo');
  assert.equal((await mia.put(`/api/admin/leads/${lead.id}`, { contact: { ...fixed, email: 'not-an-email' } })).status, 400);
  assert.equal((await mia.put(`/api/admin/leads/${lead.id}`, { contact: { notes: 'only notes' } })).status, 400);
  assert.equal((await mia.put('/api/admin/leads/1', { contact: { name: 'Hijack' } })).status, 404, "a member can't edit the owner's lead");
  assert.equal((await mia.get('/api/admin/leads/1')).status, 404);
  assert.equal((await oscar.put(`/api/admin/leads/${lead.id}`, { contact: { name: 'Hijack' } })).status, 401, 'signed out');
  // The owner can edit anyone's lead in their company.
  assert.equal((await owner.put(`/api/admin/leads/${lead.id}`, { contact: { ...fixed, title: 'Buyer' } })).data.lead.title, 'Buyer');
});
await step('the owner sees everyone and can filter by person', async () => {
  assert.equal((await owner.get('/api/admin/leads')).data.total, 3);
  assert.equal((await owner.get(`/api/admin/leads?user_id=${miaId}`)).data.total, 2);
  const team = (await owner.get('/api/admin/team')).data.members;
  assert.equal(team.find((m) => m.id === miaId).lead_count, 2);
});
await step('analytics are scoped too', async () => {
  const m = (await mia.get('/api/admin/analytics?days=7')).data.totals;
  const o = (await owner.get('/api/admin/analytics?days=7')).data.totals;
  assert.equal(m.leads, 2); // the exchange and the scan both count on Mia's card
  assert.ok(o.leads >= m.leads);
  assert.equal((await mia.get('/api/admin/analytics?days=7&card_id=1')).data.totals.leads, 0);
});
await step('handing a card to someone else moves its exchange leads', async () => {
  const full = (await owner.get(`/api/admin/cards/${miaCardId}`)).data.card;
  const r = await owner.put(`/api/admin/cards/${miaCardId}`, { ...full, owner_user_id: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.card.owner_name, 'Owen');
  assert.equal((await mia.get('/api/admin/cards')).data.cards.length, 0);
  assert.equal((await mia.get('/api/admin/leads?source=exchange')).data.total, 0);
  await owner.put(`/api/admin/cards/${miaCardId}`, { ...full, owner_user_id: miaId });
  assert.equal((await mia.get('/api/admin/leads?source=exchange')).data.total, 1);
});
await step('banner colour and image are saved and served', async () => {
  const full = (await owner.get('/api/admin/cards/1')).data.card;
  assert.equal((await owner.put('/api/admin/cards/1', { ...full, banner_color: '#DC2626', cover: PNG })).status, 200);
  const pub = (await anon.get('/api/cards/legacy')).data.card ?? (await anon.get('/api/cards/legacy')).data;
  assert.equal(pub.banner_color, '#dc2626');
  assert.match(pub.cover_url, /^\/api\/cover\/legacy\?v=/);
  const img = await anon.get('/api/cover/legacy');
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal((await owner.put('/api/admin/cards/1', { ...full, cover: 'javascript:alert(1)' })).status, 400);
  assert.equal((await owner.get('/api/admin/cards')).data.cards[0].cover, '');
});
await step('the app owner creates a second company', async () => {
  const r = await owner.post('/api/platform/accounts', { account_name: 'Other Co', name: 'Oscar', email: 'oscar@other.test', password: 'temp-pass-2', comped: true });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const list = (await owner.get('/api/platform/accounts')).data.accounts;
  assert.equal(list.length, 2);
  assert.ok(!JSON.stringify(list).includes('Visitor V'), 'account list must not include contacts');
});
await step('a second company is fully separate', async () => {
  await oscar.post('/api/auth/login', { email: 'oscar@other.test', password: 'temp-pass-2' });
  assert.equal((await oscar.put('/api/auth/password', { current_password: 'temp-pass-2', new_password: 'oscar-pass-1' })).status, 200);
  assert.equal((await oscar.get('/api/admin/cards')).data.cards.length, 0);
  assert.equal((await oscar.get('/api/admin/leads')).data.total, 0);
  assert.equal((await oscar.get('/api/admin/cards/1')).status, 404);
  assert.equal((await oscar.put('/api/admin/leads/1', { contact: { name: 'Hijack' } })).status, 404, "can't edit another company's lead");
  assert.deepEqual((await oscar.get('/api/admin/team')).data.members.map((m) => m.name), ['Oscar']);
  assert.equal((await oscar.put(`/api/admin/team/${miaId}`, { is_active: false })).status, 404);
  assert.equal((await oscar.get('/api/platform/accounts')).status, 403);
  assert.equal((await oscar.get('/api/admin/settings')).data.webhook_url, '');
  const r = await oscar.post('/api/admin/cards', { ...card('oscar', 'Oscar'), owner_user_id: miaId });
  assert.equal(r.status, 400, 'cannot assign a card to someone in another company');
});
/** A short silent 16 kHz mono WAV, like the editor makes. */
function wav(seconds) {
  const n = Math.round(16000 * seconds);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  return b;
}
const WAV = { 'Content-Type': 'audio/wav', 'X-Pitch-Seconds': '2' };

await step('only the card’s own people can upload or remove its pitch recording', async () => {
  const path = `/api/admin/cards/${miaCardId}/pitch`;
  assert.equal((await anon.raw('PUT', path, WAV, wav(2))).status, 401);
  assert.equal((await oscar.raw('PUT', path, WAV, wav(2))).status, 404, 'another company cannot upload');
  assert.equal((await oscar.raw('DELETE', path)).status, 404, 'another company cannot remove it');
  assert.equal((await mia.raw('PUT', path, { ...WAV, 'Content-Type': 'audio/mpeg' }, wav(2))).status, 415);
  assert.equal((await mia.raw('PUT', path, WAV, Buffer.from('not really a wav file at all, just some text here....'))).status, 400);
  assert.equal((await mia.raw('PUT', path, { 'Content-Type': 'audio/wav' }, wav(2))).status, 400, 'needs its length');
  assert.equal((await mia.raw('PUT', path, WAV, wav(62))).status, 413, 'too long for the database');
  const r = await mia.raw('PUT', path, WAV, wav(2));
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.card.pitch_audio_url, /^\/api\/pitch\/mia\?v=/);
  assert.equal(r.data.card.pitch_seconds, 2);
});
await step('the pitch recording plays publicly, in parts for Safari', async () => {
  const pub = (await anon.get('/api/cards/mia')).data;
  const full = await anon.raw('GET', pub.pitch_audio_url);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('content-type'), 'audio/wav');
  assert.equal(full.bytes, 44 + 64000);
  const part = await anon.raw('GET', pub.pitch_audio_url, { Range: 'bytes=0-9' });
  assert.equal(part.status, 206);
  assert.equal(part.bytes, 10);
  assert.equal(part.headers.get('content-range'), `bytes 0-9/${44 + 64000}`);
  assert.equal((await anon.raw('GET', pub.pitch_audio_url, { Range: 'bytes=999999-' })).status, 416);
  assert.equal((await anon.raw('GET', '/api/pitch/legacy')).status, 404, 'cards without a recording have none');
});
await step('hologram style, cutout photo and pitch text are saved and shown', async () => {
  const full = (await mia.get(`/api/admin/cards/${miaCardId}`)).data.card;
  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  assert.equal((await mia.put(`/api/admin/cards/${miaCardId}`, { ...full, card_style: 'hologram', holo_photo: jpeg })).status, 400, 'cutouts must keep transparency');
  const r = await mia.put(`/api/admin/cards/${miaCardId}`, { ...full, card_style: 'hologram', holo_color: '#5ee7ff', holo_photo: PNG, pitch_text: 'Hi, I help teams hire. Save my contact.' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const pub = (await anon.get('/api/cards/mia')).data;
  assert.equal(pub.card_style, 'hologram');
  assert.equal(pub.holo_color, '#5ee7ff');
  assert.equal(pub.pitch_text, 'Hi, I help teams hire. Save my contact.');
  assert.ok(!('holo_photo' in pub), 'the public card links to the image instead of carrying it');
  const img = await anon.raw('GET', pub.holo_photo_url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal((await mia.get('/api/admin/cards')).data.cards.find((c) => c.slug === 'mia').holo_photo, '', 'the card list stays small');
  assert.equal((await mia.put(`/api/admin/cards/${miaCardId}`, { ...full, card_style: 'sparkly' })).status, 200);
  assert.equal((await anon.get('/api/cards/mia')).data.card_style, 'classic', 'unknown styles fall back to classic');
  await mia.put(`/api/admin/cards/${miaCardId}`, { ...full, card_style: 'hologram', holo_photo: PNG, pitch_text: 'Hi.' });
});
await step('pitch plays and listens are counted', async () => {
  const before = (await mia.get(`/api/admin/cards/${miaCardId}`)).data.card;
  for (const event of ['pitch', 'pitch', 'pitch_done']) assert.ok((await anon.post('/api/track', { slug: 'mia', event })).status < 300);
  const c = (await mia.get(`/api/admin/cards/${miaCardId}`)).data.card;
  assert.equal(c.pitch_plays, before.pitch_plays + 2);
  assert.equal(c.pitch_completes, before.pitch_completes + 1);
  assert.equal(c.view_count, before.view_count, 'plays are not views');
  const a = (await mia.get(`/api/admin/analytics?days=1&card_id=${miaCardId}`)).data;
  assert.equal(a.totals.pitch_plays, 2);
  assert.equal(a.totals.pitch_completes, 1);
  assert.equal((await oscar.get(`/api/admin/analytics?days=1&card_id=${miaCardId}`)).data.totals.pitch_plays, 0, 'another company sees nothing');
});
await step('booking page opens are counted', async () => {
  const before = (await mia.get(`/api/admin/cards/${miaCardId}`)).data.card;
  for (let i = 0; i < 2; i++) assert.ok((await anon.post('/api/track', { slug: 'mia', event: 'booking' })).status < 300);
  const c = (await mia.get(`/api/admin/cards/${miaCardId}`)).data.card;
  assert.equal(c.booking_opens, before.booking_opens + 2);
  assert.equal(c.view_count, before.view_count, 'opening the calendar is not a view');
  assert.equal((await mia.get(`/api/admin/analytics?days=1&card_id=${miaCardId}`)).data.totals.booking_opens, 2);
  assert.equal((await oscar.get(`/api/admin/analytics?days=1&card_id=${miaCardId}`)).data.totals.booking_opens, 0, 'another company sees nothing');
});
await step('"Polish with AI" needs a login', async () => {
  assert.equal((await anon.post('/api/admin/pitch/polish', { draft: 'I help teams hire great people.', seconds: 30 })).status, 401);
  const r = await mia.post('/api/admin/pitch/polish', { draft: 'short', seconds: 30 });
  assert.equal(r.status, 400);
});
await step('removing the recording takes it offline', async () => {
  const r = await mia.raw('DELETE', `/api/admin/cards/${miaCardId}/pitch`);
  assert.equal(r.status, 200);
  assert.equal(r.data.card.pitch_audio_url, '');
  assert.equal((await anon.raw('GET', '/api/pitch/mia')).status, 404);
  assert.equal((await anon.get('/api/cards/mia')).data.pitch_audio_url, '');
});

await step('admins manage members but not the owner', async () => {
  await owner.put(`/api/admin/team/${miaId}`, { role: 'admin' });
  // A role change signs the person out.
  assert.equal((await mia.get('/api/admin/cards')).status, 401);
  await mia.post('/api/auth/login', { email: 'mia@acme.test', password: 'mia-pass-12' });
  assert.equal((await mia.get('/api/admin/leads')).data.total, 3);
  assert.equal((await mia.put('/api/admin/team/1', { is_active: false })).status, 403);
  assert.equal((await mia.put(`/api/admin/team/${miaId}`, { role: 'member' })).status, 400);
  assert.equal((await owner.put('/api/admin/team/1', { is_active: false })).status, 400);
});
await step('the owner can keep leads private, even from admins', async () => {
  const settings = (await owner.get('/api/admin/settings')).data;
  const base = { account_name: settings.account_name, webhook_url: settings.webhook_url };
  const miaOwn = (await owner.get(`/api/admin/leads?user_id=${miaId}`)).data.total;
  assert.ok(miaOwn > 0 && miaOwn < 3);
  assert.equal((await mia.put('/api/admin/settings', { ...base, private_leads: true })).status, 403, 'admins cannot change it');
  assert.equal((await owner.put('/api/admin/settings', { ...base, private_leads: 'yes' })).status, 400);
  const on = await owner.put('/api/admin/settings', { ...base, private_leads: true });
  assert.equal(on.status, 200);
  assert.equal(on.data.private_leads, true);
  assert.equal((await mia.get('/api/auth/me')).data.account.private_leads, true);
  assert.equal((await mia.get('/api/admin/leads')).data.total, miaOwn);
  assert.equal((await mia.get('/api/admin/leads?user_id=1')).data.total, miaOwn, 'the person filter is ignored');
  assert.equal((await mia.get('/api/admin/leads/1/vcard')).status, 404);
  assert.ok(!(await mia.get('/api/admin/export-leads')).data.includes('Old Lead'), "the CSV leaves out other people's leads");
  assert.equal((await owner.get('/api/admin/leads')).data.total, 3 - miaOwn);
  assert.equal((await owner.get(`/api/admin/leads?user_id=${miaId}`)).data.total, 3 - miaOwn);
  assert.equal((await owner.put('/api/admin/settings', { ...base, private_leads: false })).status, 200);
  assert.equal((await mia.get('/api/admin/leads')).data.total, 3);
});
await step('deactivating someone signs them out', async () => {
  assert.equal((await owner.put(`/api/admin/team/${miaId}`, { is_active: false })).status, 200);
  assert.equal((await mia.get('/api/admin/cards')).status, 401);
  assert.equal((await mia.post('/api/auth/login', { email: 'mia@acme.test', password: 'mia-pass-12' })).status, 401);
});
await step('the admin-password recovery resets and reactivates a login', async () => {
  assert.equal((await anon.post('/api/auth/recover', { admin_password: 'nope', email: 'mia@acme.test', password: 'new-pass-99' })).status, 401);
  assert.equal((await anon.post('/api/auth/recover', { admin_password: ADMIN_PASSWORD, email: 'mia@acme.test', password: 'new-pass-99' })).status, 200);
  assert.equal((await mia.post('/api/auth/login', { email: 'mia@acme.test', password: 'new-pass-99' })).status, 200);
});
await step('changing your password signs out your other sessions', async () => {
  const other = client();
  await other.post('/api/auth/login', { email: 'oscar@other.test', password: 'oscar-pass-1' });
  assert.equal((await oscar.put('/api/auth/password', { current_password: 'oscar-pass-1', new_password: 'oscar-pass-2' })).status, 200);
  assert.equal((await oscar.get('/api/admin/cards')).status, 200);
  assert.equal((await other.get('/api/admin/cards')).status, 401);
});

console.log(`\n${passed} checks passed`);
