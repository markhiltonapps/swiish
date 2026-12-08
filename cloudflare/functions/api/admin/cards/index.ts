// GET  /api/admin/cards — all cards with lifetime analytics.
// POST /api/admin/cards — create a card.
import { CARD_LIST_SQL, toAdminCard, type CardRow } from '../../../../server/db';
import { HttpError, handle, json, readJson } from '../../../../server/http';
import { sanitizeCard } from '../../../../server/validate';

export const onRequestGet = handle(async (ctx) => {
  const { results } = await ctx.env.DB.prepare(`${CARD_LIST_SQL} ORDER BY c.name COLLATE NOCASE`).all<CardRow>();
  // The list omits photo data to stay small; the editor loads the full card.
  return json({ cards: results.map((r) => ({ ...toAdminCard(r), photo: '' })) });
});

export const onRequestPost = handle(async (ctx) => {
  const input = sanitizeCard(await readJson(ctx.request, 1024 * 1024));
  const exists = await ctx.env.DB.prepare('SELECT 1 FROM cards WHERE slug = ?').bind(input.slug).first();
  if (exists) throw new HttpError(409, `The link name "${input.slug}" is already taken`);
  const row = await ctx.env.DB.prepare(
    `INSERT INTO cards (slug, name, title, company, bio, phone, email, website, booking_url, address, photo, socials,
       theme_color, theme_mode, webhook_url, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
  )
    .bind(
      input.slug,
      input.name,
      input.title,
      input.company,
      input.bio,
      input.phone,
      input.email,
      input.website,
      input.booking_url,
      input.address,
      input.photo,
      JSON.stringify(input.socials),
      input.theme_color,
      input.theme_mode,
      input.webhook_url,
      input.is_active ? 1 : 0,
    )
    .first<CardRow>();
  return json({ card: toAdminCard(row!) }, { status: 201 });
});
