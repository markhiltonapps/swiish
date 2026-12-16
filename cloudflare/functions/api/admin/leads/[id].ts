// GET    /api/admin/leads/:id — one lead.
// PUT    /api/admin/leads/:id { contact, resend? } — edit its details; resend: true also posts them to the CRM webhook.
// DELETE /api/admin/leads/:id
// All limited to leads this person may see.
import type { Ctx } from '../../../../server/env';
import { leadScope, requireUser, type AuthUser } from '../../../../server/auth';
import { LEAD_SELECT, toLead, type LeadRow } from '../../../../server/db';
import { HttpError, handle, json, param, readJson } from '../../../../server/http';
import { buildWebhookPayload, postWebhook, resolveWebhook } from '../../../../server/leads';
import { sanitizeContact } from '../../../../server/validate';

async function findLead(ctx: Ctx, user: AuthUser): Promise<LeadRow> {
  const scope = leadScope(user, 'l');
  const row = await ctx.env.DB.prepare(`${LEAD_SELECT} WHERE l.id = ? AND ${scope.sql}`)
    .bind(Number(param(ctx, 'id')), ...scope.binds)
    .first<LeadRow>();
  if (!row) throw new HttpError(404, 'Lead not found');
  return row;
}

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  return json({ lead: toLead(await findLead(ctx, user)) });
});

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const current = await findLead(ctx, user);
  const body = await readJson(ctx.request, 32 * 1024);
  const contact = sanitizeContact((body.contact ?? {}) as Record<string, unknown>);
  if (!contact.name && !contact.email && !contact.phone && !contact.company) {
    throw new HttpError(400, 'Keep at least a name, email, phone or company');
  }
  const { DB } = ctx.env;
  await DB.prepare(
    `UPDATE leads SET name = ?, title = ?, company = ?, phone = ?, email = ?, website = ?, address = ?, notes = ? WHERE id = ?`,
  )
    .bind(contact.name, contact.title, contact.company, contact.phone, contact.email, contact.website, contact.address, contact.notes, current.id)
    .run();

  // Optionally send the corrected details to the CRM, using the same webhook the lead first went to.
  let webhook: 'sent' | 'failed' | 'none' | null = null;
  if (body.resend === true) {
    const card = current.card_id
      ? await DB.prepare('SELECT id, slug, name, webhook_url, account_id FROM cards WHERE id = ?')
          .bind(current.card_id)
          .first<{ id: number; slug: string; name: string; webhook_url: string | null; account_id: number | null }>()
      : null;
    const url = await resolveWebhook(DB, user.account_id, card?.webhook_url ?? null);
    if (!url) webhook = 'none';
    else {
      const payload = {
        ...buildWebhookPayload(current.id, current.source, contact, card, new URL(ctx.request.url).origin),
        event: 'lead.updated',
      };
      const status = await postWebhook(url, payload);
      await DB.prepare('UPDATE leads SET webhook_status = ? WHERE id = ?').bind(status, current.id).run();
      webhook = status === 'sent' ? 'sent' : 'failed';
    }
  }
  return json({ lead: toLead(await findLead(ctx, user)), webhook });
});

export const onRequestDelete = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const scope = leadScope(user, 'leads');
  const res = await ctx.env.DB.prepare(`DELETE FROM leads WHERE id = ? AND ${scope.sql}`)
    .bind(Number(param(ctx, 'id')), ...scope.binds)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'Lead not found');
  return json({ ok: true });
});
