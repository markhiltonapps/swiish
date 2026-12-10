// GET /api/admin/settings — account settings (everyone signed in).
// PUT /api/admin/settings { account_name, webhook_url, private_leads? } — owners and admins only;
//     private_leads can only be changed by the owner.
import { isManager, type Settings } from '../../../shared/types';
import { requireUser, type AuthUser } from '../../../server/auth';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { ocrProvider } from '../../../server/ocr';
import { personName, webhookUrl } from '../../../server/validate';
import type { Ctx } from '../../../server/env';

async function load(ctx: Ctx, user: AuthUser): Promise<Settings> {
  const account = await ctx.env.DB.prepare('SELECT name, webhook_url, private_leads FROM accounts WHERE id = ?')
    .bind(user.account_id)
    .first<{ name: string; webhook_url: string | null; private_leads: number }>();
  return {
    account_name: account?.name ?? '',
    webhook_url: account?.webhook_url ?? '',
    can_edit: isManager(user.role),
    private_leads: account?.private_leads === 1,
    can_edit_privacy: user.role === 'owner',
    ocr_provider: ocrProvider(ctx.env),
    app_name: ctx.env.APP_NAME || 'Digital Cards',
  };
}

export const onRequestGet = handle(async (ctx) => json(await load(ctx, await requireUser(ctx))));

export const onRequestPut = handle(async (ctx) => {
  const user = await requireUser(ctx, { manager: true });
  const body = await readJson(ctx.request, 8 * 1024);
  await ctx.env.DB.prepare('UPDATE accounts SET name = ?, webhook_url = ? WHERE id = ?')
    .bind(personName(body.account_name, 'Company name'), webhookUrl(body.webhook_url) || null, user.account_id)
    .run();
  if (body.private_leads !== undefined) {
    if (user.role !== 'owner') throw new HttpError(403, 'Only the account owner can change who sees leads');
    if (typeof body.private_leads !== 'boolean') throw new HttpError(400, 'private_leads must be true or false');
    await ctx.env.DB.prepare('UPDATE accounts SET private_leads = ? WHERE id = ?')
      .bind(body.private_leads ? 1 : 0, user.account_id)
      .run();
  }
  return json(await load(ctx, user));
});
