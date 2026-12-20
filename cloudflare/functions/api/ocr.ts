// POST /api/ocr { image: "data:image/jpeg;base64,..." } — extracts contact details from a card photo.
import { requireUser } from '../../server/auth';
import { requirePro } from '../../server/billing';
import { HttpError, handle, json, readJson } from '../../server/http';
import { extractContact } from '../../server/ocr';

export const onRequestPost = handle(async (ctx) => {
  requirePro(await requireUser(ctx));
  const body = await readJson(ctx.request, 8 * 1024 * 1024);
  if (typeof body.image !== 'string') throw new HttpError(400, 'Missing image');
  const contact = await extractContact(ctx.env, body.image);
  return json({ contact });
});
