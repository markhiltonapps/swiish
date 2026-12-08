// GET/PUT/DELETE /api/admin/cards/:id
import { CARD_LIST_SQL, toAdminCard, type CardRow } from '../../../../server/db';
import { HttpError, handle, json, param, readJson } from '../../../../server/http';
import type { Ctx } from '../../../../server/env';
import { sanitizeCard } from '../../../../server/validate';

function cardId(ctx: Ctx): number {
  const id = Number(param(ctx, 'id'));
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid card id');
  return id;
}

export const onRequestGet = handle(async (ctx) => {
  const row = await ctx.env.DB.prepare(`${CARD_LIST_SQL} WHERE c.id = ?`).bind(cardId(ctx)).first<CardRow>();
  if (!row) throw new HttpError(404, 'Card not found');
  return json({ card: toAdminCard(row) });
});

export const onRequestPut = handle(async (ctx) => {
  const id = cardId(ctx);
  const input = sanitizeCard(await readJson(ctx.request, 1024 * 1024));
  const clash = await ctx.env.DB.prepare('SELECT id FROM cards WHERE slug = ? AND id != ?').bind(input.slug, id).first();
  if (clash) throw new HttpError(409, `The link name "${input.slug}" is already taken`);
  const row = await ctx.env.DB.prepare(
    `UPDATE cards SET slug = ?, name = ?, title = ?, company = ?, bio = ?, phone = ?, email = ?, website = ?,
       booking_url = ?, address = ?, photo = ?, socials = ?, theme_color = ?, theme_mode = ?, webhook_url = ?,
       is_active = ?, updated_at = datetime('now')
     WHERE id = ? RETURNING *`,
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
      id,
    )
    .first<CardRow>();
  if (!row) throw new HttpError(404, 'Card not found');
  return json({ card: toAdminCard(row) });
});

export const onRequestDelete = handle(async (ctx) => {
  const id = cardId(ctx);
  // Leads are kept (card_id becomes NULL); analytics rows are removed with the card.
  const [, , del] = await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE leads SET card_id = NULL WHERE card_id = ?').bind(id),
    ctx.env.DB.prepare('DELETE FROM daily_stats WHERE card_id = ?').bind(id),
    ctx.env.DB.prepare('DELETE FROM cards WHERE id = ?').bind(id),
  ]);
  if (!del.meta.changes) throw new HttpError(404, 'Card not found');
  return json({ ok: true });
});
