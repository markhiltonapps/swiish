// GET/PUT /api/admin/settings
import type { Settings } from '../../../shared/types';
import { getSetting, setSetting } from '../../../server/db';
import { handle, json, readJson } from '../../../server/http';
import { ocrProvider } from '../../../server/ocr';
import { webhookUrl } from '../../../server/validate';
import type { Ctx } from '../../../server/env';

async function load(ctx: Ctx): Promise<Settings> {
  return {
    default_webhook_url: await getSetting(ctx.env.DB, 'default_webhook_url'),
    ocr_provider: ocrProvider(ctx.env),
    scan_pin_enabled: Boolean(ctx.env.SCAN_PIN),
    app_name: ctx.env.APP_NAME || 'Digital Cards',
  };
}

export const onRequestGet = handle(async (ctx) => json(await load(ctx)));

export const onRequestPut = handle(async (ctx) => {
  const body = await readJson(ctx.request, 8 * 1024);
  await setSetting(ctx.env.DB, 'default_webhook_url', webhookUrl(body.default_webhook_url));
  return json(await load(ctx));
});
