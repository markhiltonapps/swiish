// GET /api/photo/:slug — serves the card's uploaded profile photo.
import { handle, param } from '../../../server/http';
import { imageResponse } from '../../../server/image';

export const onRequestGet = handle(async (ctx) => {
  const row = await ctx.env.DB.prepare('SELECT photo FROM cards WHERE slug = ? AND is_active = 1')
    .bind(param(ctx, 'slug').toLowerCase())
    .first<{ photo: string | null }>();
  return imageResponse(row?.photo);
});
