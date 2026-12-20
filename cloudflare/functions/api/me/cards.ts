// GET /api/me/cards — the signed-in person's own active cards (for the phone app's "My card").
import { requireUser } from '../../../server/auth';
import { photoUrl, type CardRow } from '../../../server/db';
import { handle, json } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const { results } = await ctx.env.DB.prepare(
    'SELECT id, name, slug, photo, updated_at, booking_url FROM cards WHERE account_id = ? AND owner_user_id = ? AND is_active = 1 ORDER BY name',
  )
    .bind(user.account_id, user.id)
    .all<Pick<CardRow, 'slug' | 'photo' | 'updated_at' | 'booking_url'> & { id: number; name: string }>();
  return json({ cards: results.map((r) => ({ id: r.id, name: r.name, slug: r.slug, photo_url: photoUrl(r), has_booking: Boolean(r.booking_url) })) });
});
