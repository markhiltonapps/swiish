// GET /api/holo/:slug — serves the hologram card's cut-out portrait.
import { notBlocked } from '../../../server/accounts';
import { handle, param } from '../../../server/http';
import { imageResponse } from '../../../server/image';

export const onRequestGet = handle(async (ctx) => {
  const row = await ctx.env.DB.prepare(`SELECT c.holo_photo FROM cards c WHERE c.slug = ? AND c.is_active = 1 AND ${notBlocked('c')}`)
    .bind(param(ctx, 'slug').toLowerCase())
    .first<{ holo_photo: string | null }>();
  return imageResponse(row?.holo_photo);
});
