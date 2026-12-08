// GET /api/scan/cards — team members the scanner can attribute a lead to.
import { requireRole } from '../../../server/auth';
import { photoUrl, type CardRow } from '../../../server/db';
import { handle, json } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  await requireRole(ctx, 'scanner');
  const { results } = await ctx.env.DB.prepare(
    'SELECT id, name, slug, photo, updated_at FROM cards WHERE is_active = 1 ORDER BY name',
  ).all<Pick<CardRow, 'slug' | 'photo' | 'updated_at'> & { id: number; name: string }>();
  return json({ cards: results.map((r) => ({ id: r.id, name: r.name, slug: r.slug, photo_url: photoUrl(r) })) });
});
