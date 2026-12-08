// POST /api/scan/vcard (form submit) — turns the reviewed scan into a .vcf download.
// A real form navigation (rather than a blob URL) is what iOS Safari needs to open the
// native "Create New Contact" sheet.
import { buildVCard, vcardFilename } from '../../../shared/vcard';
import { requireRole } from '../../../server/auth';
import { HttpError, VCARD_TYPE, download, handle } from '../../../server/http';
import { sanitizeContact } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  await requireRole(ctx, 'scanner');
  const len = Number(ctx.request.headers.get('Content-Length') ?? '0');
  if (len > 32 * 1024) throw new HttpError(413, 'Request is too large');
  const form = await ctx.request.formData();
  const raw: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) if (typeof v === 'string') raw[k] = v;
  const c = sanitizeContact(raw, { strict: false });
  const vcf = buildVCard({
    name: c.name,
    title: c.title,
    company: c.company,
    phone: c.phone,
    email: c.email,
    website: c.website,
    address: c.address,
    notes: c.notes,
  });
  const filename = vcardFilename(c.name || c.company);
  return download(vcf, filename, VCARD_TYPE);
});
