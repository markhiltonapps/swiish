// GET /api/cards/:slug — public card JSON (used when the page wasn't server-injected, e.g. `vite` dev).
import { getActiveCardBySlug, toPublicCard } from '../../../server/db';
import { HttpError, handle, json, param } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const row = await getActiveCardBySlug(ctx.env.DB, param(ctx, 'slug'));
  if (!row) throw new HttpError(404, 'Card not found');
  return json(toPublicCard(row), { headers: { 'Cache-Control': 'no-cache' } });
});
