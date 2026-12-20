// GET /api/pitch/:slug — the card's recorded elevator pitch.
// The URL carries ?v=<when it was recorded>, so it can be cached for good. Range requests are
// answered too, because Safari asks for audio in pieces.
import { proSql } from '../../../server/billing';
import { handle, param } from '../../../server/http';
// On the Free plan the pitch isn't served (the voice pitch is a Pro feature).

export const onRequestGet = handle(async (ctx) => {
  const row = await ctx.env.DB.prepare(
    `SELECT m.mime, m.data FROM card_media m JOIN cards c ON c.id = m.card_id LEFT JOIN accounts a ON a.id = c.account_id
     WHERE c.slug = ? AND c.is_active = 1 AND m.kind = 'pitch' AND (a.id IS NULL OR (${proSql('a')} AND a.suspended = 0))`,
  )
    .bind(param(ctx, 'slug').toLowerCase())
    .first<{ mime: string; data: ArrayBuffer | number[] }>();
  if (!row) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : new Uint8Array(row.data);
  const headers: Record<string, string> = {
    'Content-Type': row.mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(ctx.request.headers.get('Range') ?? '');
  if (range && (range[1] || range[2])) {
    const size = bytes.length;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
    }
    return new Response(bytes.slice(start, end + 1), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    });
  }
  return new Response(bytes, { headers: { ...headers, 'Content-Length': String(bytes.length) } });
});
