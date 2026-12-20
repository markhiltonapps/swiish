import type { ContactInfo, LeadSource } from '../shared/types';
import { splitName } from '../shared/util';
import type { Ctx } from './env';
import { proSql } from './billing';
import { bumpStats, getSetting } from './db';

export interface LeadCardRef {
  id: number;
  slug: string;
  name: string;
  webhook_url: string | null;
}

/** Card webhook, then the account's webhook, then the pre-setup global default. Sending to a CRM is a Pro feature. */
export async function resolveWebhook(db: D1Database, accountId: number | null, cardWebhook: string | null): Promise<string> {
  if (accountId) {
    const row = await db
      .prepare(`SELECT webhook_url, ${proSql('a')} AS pro FROM accounts a WHERE a.id = ?`)
      .bind(accountId)
      .first<{ webhook_url: string | null; pro: number }>();
    if (!row?.pro) return '';
    return cardWebhook || row.webhook_url || '';
  }
  return cardWebhook || getSetting(db, 'default_webhook_url');
}

export function buildWebhookPayload(
  leadId: number,
  source: LeadSource,
  contact: ContactInfo,
  card: Pick<LeadCardRef, 'slug' | 'name'> | null,
  origin: string,
  extraTags: string[] = [],
) {
  const { first, last } = splitName(contact.name);
  // Flat field names map cleanly onto GoHighLevel / Zapier / Make "inbound webhook" triggers.
  return {
    event: 'lead.created',
    source,
    lead_id: leadId,
    full_name: contact.name,
    first_name: first,
    last_name: last,
    email: contact.email,
    phone: contact.phone,
    company_name: contact.company,
    title: contact.title,
    website: contact.website,
    address: contact.address,
    notes: contact.notes,
    tags: ['digital-card', source === 'scan' ? 'card-scan' : 'card-exchange', ...extraTags],
    card: card ? { slug: card.slug, name: card.name, url: `${origin}/c/${card.slug}` } : null,
    created_at: new Date().toISOString(),
  };
}

/** POSTs JSON to a webhook and returns a short status string for the leads table. */
export async function postWebhook(url: string, payload: unknown): Promise<string> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'DigitalCards-Webhook/1.0' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? 'sent' : `failed: HTTP ${res.status}`;
  } catch (err) {
    return `failed: ${err instanceof Error ? err.message : 'network error'}`.slice(0, 200);
  }
}

/**
 * Stores a lead, bumps the card's lead counter and (in the background) delivers the webhook.
 * The webhook is the card's own URL, falling back to the account's URL.
 */
export async function saveLead(
  ctx: Ctx,
  opts: {
    source: LeadSource;
    contact: ContactInfo;
    card: LeadCardRef | null;
    ipHash: string | null;
    accountId: number | null;
    userId: number | null;
    tags?: string[];
  },
): Promise<{ id: number; webhook: boolean }> {
  const { DB } = ctx.env;
  const { source, contact, card, ipHash, accountId, userId } = opts;
  const result = await DB.prepare(
    `INSERT INTO leads (card_id, account_id, user_id, source, name, title, company, phone, email, website, address, notes, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      card?.id ?? null,
      accountId,
      userId,
      source,
      contact.name,
      contact.title,
      contact.company,
      contact.phone,
      contact.email,
      contact.website,
      contact.address,
      contact.notes,
      ipHash,
    )
    .run();
  const id = Number(result.meta.last_row_id);
  if (card) await bumpStats(DB, card.id, { leads: 1 });

  const url = await resolveWebhook(DB, accountId, card?.webhook_url ?? null);
  if (url) {
    const payload = buildWebhookPayload(id, source, contact, card, new URL(ctx.request.url).origin, opts.tags);
    ctx.waitUntil(
      postWebhook(url, payload).then((status) =>
        DB.prepare('UPDATE leads SET webhook_status = ? WHERE id = ?').bind(status, id).run(),
      ),
    );
  }
  return { id, webhook: Boolean(url) };
}
