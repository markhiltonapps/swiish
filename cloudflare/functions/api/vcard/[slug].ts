// GET /api/vcard/:slug — downloads the card as a vCard 3.0 (.vcf) file.
// Add ?src=qr when the link is encoded in a QR code so it also counts as a scan.
import { buildVCard, vcardFilename, type VCardData } from '../../../shared/vcard';
import { bumpStats, getActiveCardBySlug, toPublicCard, type CardRow } from '../../../server/db';
import { VCARD_TYPE, download, handle, param } from '../../../server/http';

async function loadPhoto(row: CardRow): Promise<VCardData['photo']> {
  if (!row.photo) return undefined;
  const typeOf = (mime: string) =>
    mime.includes('png') ? ('PNG' as const) : mime.includes('gif') ? ('GIF' as const) : mime.includes('jpeg') || mime.includes('jpg') ? ('JPEG' as const) : null;
  const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(row.photo);
  if (m) {
    const type = typeOf(m[1]);
    return type ? { type, base64: m[2] } : undefined;
  }
  // External photo URL: embed it if it's small and a supported format.
  try {
    const res = await fetch(row.photo, { signal: AbortSignal.timeout(3000) });
    const type = typeOf(res.headers.get('Content-Type') ?? '');
    if (!res.ok || !type) return undefined;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > 512 * 1024) return undefined;
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { type, base64: btoa(bin) };
  } catch {
    return undefined;
  }
}

export const onRequestGet = handle(async (ctx) => {
  const row = await getActiveCardBySlug(ctx.env.DB, param(ctx, 'slug'));
  if (!row) return new Response('Card not found', { status: 404 });
  const card = toPublicCard(row);
  const url = new URL(ctx.request.url);
  const vcf = buildVCard({
    name: card.name,
    title: card.title,
    company: card.company,
    phone: card.phone,
    email: card.email,
    website: card.website,
    bookingUrl: card.booking_url,
    cardUrl: `${url.origin}/c/${card.slug}`,
    address: card.address,
    notes: card.bio,
    socials: card.socials,
    photo: await loadPhoto(row),
  });
  ctx.waitUntil(bumpStats(ctx.env.DB, row.id, { vcards: 1, scans: url.searchParams.get('src') === 'qr' ? 1 : 0 }));
  const filename = vcardFilename(card.name);
  return download(vcf, filename, VCARD_TYPE);
});
