// POST /api/admin/pitch/polish { draft, seconds, name, role } — three polished versions of a pitch.
import { requireUser } from '../../../../server/auth';
import { requirePro } from '../../../../server/billing';
import { HttpError, handle, json, readJson } from '../../../../server/http';
import { polishPitch } from '../../../../server/pitch';
import { str } from '../../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  requirePro(await requireUser(ctx));
  const body = await readJson(ctx.request, 16 * 1024);
  const draft = str(body.draft, 1500);
  if (draft.length < 10) throw new HttpError(400, 'Write a rough pitch first, even a sentence or two.');
  const seconds = [15, 30, 45].includes(Number(body.seconds)) ? Number(body.seconds) : 30;
  const versions = await polishPitch(ctx.env, { draft, seconds, name: str(body.name, 120), role: str(body.role, 200) });
  return json({ versions });
});
