// POST /api/admin/webhook-test { url } — sends a sample lead so you can map fields in your CRM.
import { EMPTY_CONTACT } from '../../../shared/types';
import { requireUser } from '../../../server/auth';
import { requirePro } from '../../../server/billing';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { buildWebhookPayload, postWebhook } from '../../../server/leads';
import { webhookUrl } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  requirePro(await requireUser(ctx));
  const body = await readJson(ctx.request, 4096);
  const url = webhookUrl(body.url);
  if (!url) throw new HttpError(400, 'Enter a webhook URL first');
  const sample = {
    ...EMPTY_CONTACT,
    name: 'Test Lead',
    title: 'Head of Testing',
    company: 'Example Co',
    phone: '+1 555 0100',
    email: 'test.lead@example.com',
    website: 'https://example.com/',
    notes: 'This is a test webhook from your digital card app.',
  };
  const payload = { ...buildWebhookPayload(0, 'exchange', sample, { slug: 'test', name: 'Test Card' }, new URL(ctx.request.url).origin), test: true };
  return json({ status: await postWebhook(url, payload) });
});
