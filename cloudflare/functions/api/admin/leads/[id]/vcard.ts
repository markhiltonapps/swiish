// GET /api/admin/leads/:id/vcard — download a lead as a contact.
import { buildVCard, vcardFilename } from '../../../../../shared/vcard';
import { leadScope, requireUser } from '../../../../../server/auth';
import { LEAD_SELECT, toLead, type LeadRow } from '../../../../../server/db';
import { HttpError, VCARD_TYPE, download, handle, param } from '../../../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const scope = leadScope(await requireUser(ctx));
  const row = await ctx.env.DB.prepare(`${LEAD_SELECT} WHERE l.id = ? AND ${scope.sql}`)
    .bind(Number(param(ctx, 'id')), ...scope.binds)
    .first<LeadRow>();
  if (!row) throw new HttpError(404, 'Lead not found');
  const lead = toLead(row);
  const vcf = buildVCard({ ...lead, notes: lead.notes });
  return download(vcf, vcardFilename(lead.name || lead.company), VCARD_TYPE);
});
