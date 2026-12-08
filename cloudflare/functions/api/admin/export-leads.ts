// GET /api/admin/export-leads?card_id=&source=&q= — CSV export of leads.
import { requireUser } from '../../../server/auth';
import { LEAD_SELECT, toLead, type LeadRow } from '../../../server/db';
import { toCsv } from '../../../server/csv';
import { download, handle } from '../../../server/http';
import { leadFilters } from '../../../server/leadQuery';

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const { where, binds } = leadFilters(new URL(ctx.request.url), user);
  const { results } = await ctx.env.DB.prepare(`${LEAD_SELECT} ${where} ORDER BY l.created_at DESC, l.id DESC LIMIT 50000`)
    .bind(...binds)
    .all<LeadRow>();
  const headers = ['Date (UTC)', 'Source', 'Card', 'Person', 'Name', 'Title', 'Company', 'Phone', 'Email', 'Website', 'Address', 'Notes', 'Webhook'];
  const rows = results.map(toLead).map((l) => [
    l.created_at,
    l.source === 'scan' ? 'Card scan' : 'Info exchange',
    l.card_name ?? '',
    l.user_name ?? '',
    l.name,
    l.title,
    l.company,
    l.phone,
    l.email,
    l.website,
    l.address,
    l.notes,
    l.webhook_status ?? '',
  ]);
  const day = new Date().toISOString().slice(0, 10);
  return download(toCsv(headers, rows), `leads-${day}.csv`, 'text/csv; charset=utf-8');
});
