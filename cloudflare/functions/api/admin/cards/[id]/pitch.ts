// PUT    /api/admin/cards/:id/pitch — store the recorded pitch (a WAV file the editor prepared).
//        Header X-Pitch-Seconds gives its length.
// DELETE /api/admin/cards/:id/pitch — remove it.
import { cardScope, requireUser } from '../../../../../server/auth';
import { loadCard, toAdminCard } from '../../../../../server/db';
import { HttpError, handle, json, param } from '../../../../../server/http';
import type { Ctx } from '../../../../../server/env';

/** D1 keeps a row under 2 MB; 16 kHz mono WAV is about 32 KB a second, so this allows roughly a minute. */
const MAX_PITCH_BYTES = 1_950_000;

function cardId(ctx: Ctx): number {
  const id = Number(param(ctx, 'id'));
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid card id');
  return id;
}

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const id = cardId(ctx);
  if (!(await loadCard(ctx.env.DB, id, cardScope(user)))) throw new HttpError(404, 'Card not found');
  const type = (ctx.request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'audio/wav') throw new HttpError(415, 'The recording must be sent as a WAV file');
  if (Number(ctx.request.headers.get('Content-Length') ?? '0') > MAX_PITCH_BYTES) throw new HttpError(413, 'The recording is too long. Keep it under a minute.');
  const buf = new Uint8Array(await ctx.request.arrayBuffer());
  if (buf.length > MAX_PITCH_BYTES) throw new HttpError(413, 'The recording is too long. Keep it under a minute.');
  const tag = (from: number) => String.fromCharCode(...buf.slice(from, from + 4));
  if (buf.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new HttpError(400, "That doesn't look like a WAV recording");
  const seconds = Number(ctx.request.headers.get('X-Pitch-Seconds'));
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 90) throw new HttpError(400, 'Missing or invalid recording length');
  await ctx.env.DB.batch([
    ctx.env.DB.prepare(
      `INSERT INTO card_media (card_id, kind, mime, data, bytes, updated_at) VALUES (?, 'pitch', 'audio/wav', ?, ?, datetime('now'))
       ON CONFLICT (card_id, kind) DO UPDATE SET mime = excluded.mime, data = excluded.data, bytes = excluded.bytes, updated_at = excluded.updated_at`,
    ).bind(id, buf, buf.length),
    ctx.env.DB.prepare(
      `UPDATE cards SET pitch_audio_at = strftime('%Y-%m-%dT%H:%M:%f', 'now'), pitch_seconds = ?, updated_at = datetime('now') WHERE id = ?`,
    ).bind(Math.round(seconds * 100) / 100, id),
  ]);
  const row = await loadCard(ctx.env.DB, id, cardScope(user));
  return json({ card: toAdminCard(row!) });
});

export const onRequestDelete = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const id = cardId(ctx);
  if (!(await loadCard(ctx.env.DB, id, cardScope(user)))) throw new HttpError(404, 'Card not found');
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("DELETE FROM card_media WHERE card_id = ? AND kind = 'pitch'").bind(id),
    ctx.env.DB.prepare("UPDATE cards SET pitch_audio_at = NULL, pitch_seconds = NULL, updated_at = datetime('now') WHERE id = ?").bind(id),
  ]);
  const row = await loadCard(ctx.env.DB, id, cardScope(user));
  return json({ card: toAdminCard(row!) });
});
