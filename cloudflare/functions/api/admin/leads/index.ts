// GET /api/admin/leads?card_id=&user_id=&source=&q=&limit=&offset= — only leads this person may see.
import { requireUser } from '../../../../server/auth';
import { LEAD_SELECT, toLead, type LeadRow } from '../../../../server/db';
import { handle, json } from '../../../../server/http';
import { leadFilters } from '../../../../server/leadQuery';

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const url = new URL(ctx.request.url);
  const { where, binds } = leadFilters(url, user);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 200);
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
  const [list, count] = await ctx.env.DB.batch([
    ctx.env.DB.prepare(`${LEAD_SELECT} ${where} ORDER BY l.created_at DESC, l.id DESC LIMIT ? OFFSET ?`).bind(...binds, limit, offset),
    ctx.env.DB.prepare(`SELECT COUNT(*) AS n FROM leads l ${where}`).bind(...binds),
  ]);
  const total = (count.results[0] as { n: number } | undefined)?.n ?? 0;
  return json({ leads: (list.results as LeadRow[]).map(toLead), total, limit, offset });
});
