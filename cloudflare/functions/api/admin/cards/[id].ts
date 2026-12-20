// GET/PUT/DELETE /api/admin/cards/:id — only cards the signed-in person may see.
import { cardScope, requireUser } from '../../../../server/auth';
import { resolveCardOwner } from '../../../../server/cards';
import { loadCard, toAdminCard } from '../../../../server/db';
import { HttpError, handle, json, param, readJson } from '../../../../server/http';
import type { Ctx } from '../../../../server/env';
import { sanitizeCard } from '../../../../server/validate';

function cardId(ctx: Ctx): number {
  const id = Number(param(ctx, 'id'));
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid card id');
  return id;
}

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const row = await loadCard(ctx.env.DB, cardId(ctx), cardScope(user));
  if (!row) throw new HttpError(404, 'Card not found');
  return json({ card: toAdminCard(row) });
});

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const id = cardId(ctx);
  const scope = cardScope(user);
  const current = await loadCard(ctx.env.DB, id, scope);
  if (!current) throw new HttpError(404, 'Card not found');
  const body = await readJson<Record<string, unknown>>(ctx.request, 3 * 1024 * 1024);
  const input = sanitizeCard(body);
  const ownerId =
    body.owner_user_id === undefined ? current.owner_user_id ?? user.id : await resolveCardOwner(ctx.env.DB, user, body.owner_user_id);
  const clash = await ctx.env.DB.prepare('SELECT id FROM cards WHERE slug = ? AND id != ?').bind(input.slug, id).first();
  if (clash) throw new HttpError(409, `The link name "${input.slug}" is already taken`);
  await ctx.env.DB.prepare(
    `UPDATE cards SET slug = ?, name = ?, title = ?, company = ?, bio = ?, phone = ?, email = ?, website = ?,
       booking_url = ?, address = ?, photo = ?, socials = ?, theme_color = ?, theme_mode = ?, banner_color = ?, cover = ?,
       webhook_url = ?, is_active = ?, owner_user_id = ?, card_style = ?, holo_color = ?, holo_photo = ?, pitch_text = ?,
       updated_at = datetime('now')
     WHERE id = ?`,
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
      ownerId,
      input.card_style,
      input.holo_color || null,
      input.holo_photo || null,
      input.pitch_text || null,
      id,
    )
    .run();
  // Leads that came in through this card follow it to its new owner.
  if (ownerId !== current.owner_user_id) {
    await ctx.env.DB.prepare("UPDATE leads SET user_id = ? WHERE card_id = ? AND source = 'exchange'").bind(ownerId, id).run();
  }
  // Re-read with the account scope: a manager may have handed the card to someone else.
  const row = await loadCard(ctx.env.DB, id, { sql: 'c.account_id = ?', binds: [user.account_id] });
  return json({ card: toAdminCard(row!) });
});

export const onRequestDelete = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const id = cardId(ctx);
  if (!(await loadCard(ctx.env.DB, id, cardScope(user)))) throw new HttpError(404, 'Card not found');
  // Leads are kept (card_id becomes NULL); analytics rows are removed with the card.
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE leads SET card_id = NULL WHERE card_id = ?').bind(id),
    ctx.env.DB.prepare('DELETE FROM daily_stats WHERE card_id = ?').bind(id),
    ctx.env.DB.prepare('DELETE FROM card_media WHERE card_id = ?').bind(id),
    ctx.env.DB.prepare('DELETE FROM cards WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
});
