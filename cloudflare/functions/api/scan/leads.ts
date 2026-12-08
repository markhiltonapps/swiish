// POST /api/scan/leads { contact, card_id? } — saves a scanned paper card as a lead and fires the webhook.
import { requireRole } from '../../../server/auth';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { saveLead, type LeadCardRef } from '../../../server/leads';
import { sanitizeContact } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  await requireRole(ctx, 'scanner');
  const body = await readJson(ctx.request, 32 * 1024);
  const contact = sanitizeContact((body.contact ?? {}) as Record<string, unknown>);
  if (!contact.name && !contact.email && !contact.phone && !contact.company) {
    throw new HttpError(400, 'Nothing to save — fill in at least a name, email, phone or company');
  }
  let card: LeadCardRef | null = null;
  if (body.card_id) {
    card = await ctx.env.DB.prepare('SELECT id, slug, name, webhook_url FROM cards WHERE id = ?')
      .bind(Number(body.card_id))
      .first<LeadCardRef>();
    if (!card) throw new HttpError(400, 'Unknown card');
  }
  const { id, webhook } = await saveLead(ctx, { source: 'scan', contact, card, ipHash: null });
  return json({ id, webhook }, { status: 201 });
});
