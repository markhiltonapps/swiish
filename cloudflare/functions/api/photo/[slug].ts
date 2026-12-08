// GET /api/photo/:slug — serves the card's uploaded profile photo.
import { getActiveCardBySlug } from '../../../server/db';
import { handle, param } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const row = await getActiveCardBySlug(ctx.env.DB, param(ctx, 'slug'));
  if (!row?.photo) return new Response('Not found', { status: 404 });
  if (!row.photo.startsWith('data:')) return Response.redirect(row.photo, 302);
  const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(row.photo);
  if (!m) return new Response('Not found', { status: 404 });
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // The URL carries ?v=<updated_at>, so a long cache is safe.
  return new Response(bytes, {
    headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
});
