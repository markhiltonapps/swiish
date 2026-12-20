// GET /api/admin/analytics?days=30&card_id= — daily views / scans / vCard saves / leads / pitch plays / booking opens for the cards this person may see.
import type { DailyStat } from '../../../shared/types';
import { cardScope, requireUser } from '../../../server/auth';
import { requirePro } from '../../../server/billing';
import { handle, json } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const user = await requireUser(ctx);
  requirePro(user);
  const scope = cardScope(user);
  const url = new URL(ctx.request.url);
  const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 30, 1), 365);
  const cardId = Number(url.searchParams.get('card_id')) || null;
  const since = new Date(Date.now() - (days - 1) * 86400_000).toISOString().slice(0, 10);
  const { results } = await ctx.env.DB.prepare(
    `SELECT day, SUM(views) AS views, SUM(scans) AS scans, SUM(vcards) AS vcards, SUM(leads) AS leads,
       SUM(pitch_plays) AS pitch_plays, SUM(pitch_completes) AS pitch_completes, SUM(booking_opens) AS booking_opens
     FROM daily_stats WHERE day >= ? ${cardId ? 'AND card_id = ?' : ''}
       AND card_id IN (SELECT c.id FROM cards c WHERE ${scope.sql})
     GROUP BY day ORDER BY day`,
  )
    .bind(...(cardId ? [since, cardId] : [since]), ...scope.binds)
    .all<DailyStat>();
  // Fill gaps so the client gets one row per day.
  const byDay = new Map(results.map((r) => [r.day, r]));
  const daily: DailyStat[] = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(Date.parse(since) + i * 86400_000).toISOString().slice(0, 10);
    daily.push(byDay.get(day) ?? { day, views: 0, scans: 0, vcards: 0, leads: 0, pitch_plays: 0, pitch_completes: 0, booking_opens: 0 });
  }
  const totals = daily.reduce(
    (t, d) => ({
      views: t.views + d.views,
      scans: t.scans + d.scans,
      vcards: t.vcards + d.vcards,
      leads: t.leads + d.leads,
      pitch_plays: t.pitch_plays + d.pitch_plays,
      pitch_completes: t.pitch_completes + d.pitch_completes,
      booking_opens: t.booking_opens + d.booking_opens,
    }),
    { views: 0, scans: 0, vcards: 0, leads: 0, pitch_plays: 0, pitch_completes: 0, booking_opens: 0 },
  );
  return json({ days, since, daily, totals });
});
