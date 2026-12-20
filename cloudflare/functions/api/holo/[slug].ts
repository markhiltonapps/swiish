// GET /api/holo/:slug — serves the hologram card's cut-out portrait.
import { handle, param } from '../../../server/http';
import { imageResponse } from '../../../server/image';

export const onRequestGet = handle(async (ctx) => {
  const row = await ctx.env.DB.prepare('SELECT holo_photo FROM cards WHERE slug = ? AND is_active = 1')
    .bind(param(ctx, 'slug').toLowerCase())
    .first<{ holo_photo: string | null }>();
  return imageResponse(row?.holo_photo);
});
