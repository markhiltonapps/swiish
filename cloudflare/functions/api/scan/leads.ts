// POST /api/scan/leads { contact } — saves a scanned paper card as the scanner's lead and fires the webhook.
import { requireUser } from '../../../server/auth';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { saveLead, type LeadCardRef } from '../../../server/leads';
import { sanitizeContact } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const body = await readJson(ctx.request, 32 * 1024);
  const contact = sanitizeContact((body.contact ?? {}) as Record<string, unknown>);
  if (!contact.name && !contact.email && !contact.phone && !contact.company) {
    throw new HttpError(400, 'Nothing to save — fill in at least a name, email, phone or company');
  }
  // The lead is linked to the scanner's own card (first active one), which also picks its webhook.
  const card = await ctx.env.DB.prepare(
    'SELECT id, slug, name, webhook_url FROM cards WHERE account_id = ? AND owner_user_id = ? AND is_active = 1 ORDER BY id LIMIT 1',
  )
    .bind(user.account_id, user.id)
    .first<LeadCardRef>();
  const { id, webhook } = await saveLead(ctx, {
    source: 'scan',
    contact,
    card,
    ipHash: null,
    accountId: user.account_id,
    userId: user.id,
  });
  return json({ id, webhook }, { status: 201 });
});
