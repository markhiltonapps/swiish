// GET /api/cover/:slug — serves the card's uploaded banner image.
import { notBlocked } from '../../../server/accounts';
import { handle, param } from '../../../server/http';
import { imageResponse } from '../../../server/image';

export const onRequestGet = handle(async (ctx) => {
  const row = await ctx.env.DB.prepare(`SELECT c.cover FROM cards c WHERE c.slug = ? AND c.is_active = 1 AND ${notBlocked('c')}`)
    .bind(param(ctx, 'slug').toLowerCase())
    .first<{ cover: string | null }>();
  return imageResponse(row?.cover);
});
