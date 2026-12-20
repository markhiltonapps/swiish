// GET  /api/admin/cards — the cards this person may see, with lifetime analytics.
// POST /api/admin/cards — create a card in the person's account.
import { cardScope, requireUser } from '../../../../server/auth';
import { resolveCardOwner } from '../../../../server/cards';
import { CARD_LIST_SQL, loadCard, toAdminCard, type CardRow } from '../../../../server/db';
import { HttpError, handle, json, readJson } from '../../../../server/http';
import { sanitizeCard } from '../../../../server/validate';

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const scope = cardScope(user);
  const { results } = await ctx.env.DB.prepare(`${CARD_LIST_SQL} WHERE ${scope.sql} ORDER BY c.name COLLATE NOCASE`)
    .bind(...scope.binds)
    .all<CardRow>();
  // The list omits image data to stay small; the editor loads the full card.
  return json({ cards: results.map((r) => ({ ...toAdminCard(r), photo: '', cover: '', holo_photo: '' })) });
});

export const onRequestPost = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const body = await readJson<Record<string, unknown>>(ctx.request, 3 * 1024 * 1024);
  const input = sanitizeCard(body);
  const ownerId = await resolveCardOwner(ctx.env.DB, user, body.owner_user_id);
  const exists = await ctx.env.DB.prepare('SELECT 1 FROM cards WHERE slug = ?').bind(input.slug).first();
  if (exists) throw new HttpError(409, `The link name "${input.slug}" is already taken`);
  const inserted = await ctx.env.DB.prepare(
    `INSERT INTO cards (slug, name, title, company, bio, phone, email, website, booking_url, address, photo, socials,
       theme_color, theme_mode, banner_color, cover, webhook_url, is_active, account_id, owner_user_id,
       card_style, holo_color, holo_photo, pitch_text)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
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
      input.banner_color || null,
      input.cover || null,
      input.webhook_url,
      input.is_active ? 1 : 0,
      user.account_id,
      ownerId,
      input.card_style,
      input.holo_color || null,
      input.holo_photo || null,
      input.pitch_text || null,
    )
    .first<{ id: number }>();
  const row = await loadCard(ctx.env.DB, inserted!.id, cardScope(user));
  return json({ card: toAdminCard(row!) }, { status: 201 });
});
