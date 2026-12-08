// GET /api/scan/cards — team members the scanner can attribute a lead to.
import { requireRole } from '../../../server/auth';
import { handle, json } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  await requireRole(ctx, 'scanner');
  const { results } = await ctx.env.DB.prepare('SELECT id, name, slug FROM cards WHERE is_active = 1 ORDER BY name').all();
  return json({ cards: results });
});
