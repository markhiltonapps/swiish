// POST /api/track { slug, src } — records a card view (and a QR scan when src === "qr").
// POST /api/track { slug, event: "pitch" | "pitch_done" } — someone pressed play on the pitch, or heard it to the end.
// POST /api/track { slug, event: "booking" } — someone opened the card's booking page.
// Fired by the browser (not on the server render) so link-preview bots don't inflate the numbers.
import { bumpStats } from '../../server/db';
import { handle, readJson } from '../../server/http';
import { str } from '../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  const body = await readJson(ctx.request, 2048);
  const slug = str(body.slug, 64).toLowerCase();
  const fromQr = body.src === 'qr';
  const card = await ctx.env.DB.prepare('SELECT id FROM cards WHERE slug = ? AND is_active = 1').bind(slug).first<{ id: number }>();
  if (card) {
    const delta =
      body.event === 'pitch'
        ? { pitchPlays: 1 }
        : body.event === 'pitch_done'
          ? { pitchCompletes: 1 }
          : body.event === 'booking'
            ? { bookingOpens: 1 }
            : { views: 1, scans: fromQr ? 1 : 0 };
    ctx.waitUntil(bumpStats(ctx.env.DB, card.id, delta));
  }
  return new Response(null, { status: 204 });
});
