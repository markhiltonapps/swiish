// POST /api/exchange/:slug — the public "Share Your Info" form on a card.
import { hashIp } from '../../../server/auth';
import { getActiveCardBySlug } from '../../../server/db';
import { HttpError, handle, json, param, readJson } from '../../../server/http';
import { saveLead } from '../../../server/leads';
import { sanitizeContact } from '../../../server/validate';

const MAX_PER_WINDOW = 5;
const WINDOW_MINUTES = 10;

export const onRequestPost = handle(async (ctx) => {
  const card = await getActiveCardBySlug(ctx.env.DB, param(ctx, 'slug'));
  if (!card) throw new HttpError(404, 'Card not found');
  const body = await readJson(ctx.request, 16 * 1024);

  // Honeypot: real people never see or fill the "company_website" field.
  if (typeof body.company_website === 'string' && body.company_website.trim()) return json({ ok: true });

  const contact = sanitizeContact(body);
  if (!contact.name) throw new HttpError(400, 'Please enter your name');
  if (!contact.email && !contact.phone) throw new HttpError(400, 'Please enter an email or phone number');

  const ipHash = await hashIp(ctx.env, ctx.request);
  const recent = await ctx.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ? AND created_at > datetime('now', ?)`,
  )
    .bind(ipHash, `-${WINDOW_MINUTES} minutes`)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_PER_WINDOW) throw new HttpError(429, 'Too many submissions. Please try again later.');

  // The lead belongs to whoever owns the card.
  await saveLead(ctx, { source: 'exchange', contact, card, ipHash, accountId: card.account_id, userId: card.owner_user_id });
  return json({ ok: true }, { status: 201 });
});
