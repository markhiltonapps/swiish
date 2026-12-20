// GET  /api/platform/accounts — every customer account with counts (app owner only; no contact data).
// POST /api/platform/accounts { account_name, name, email, password, comped? } — new account plus its owner,
// who must choose a new password on first sign-in. comped gives the company Pro free.
import { ACCOUNT_SELECT, toAccountSummary, type AccountSummaryRow } from '../../../server/accounts';
import { requireUser } from '../../../server/auth';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { hashPassword, newPassword } from '../../../server/password';
import { EMAIL_TAKEN } from '../../../server/team';
import { loginEmail, personName } from '../../../server/validate';

export const onRequestGet = handle(async (ctx) => {
  await requireUser(ctx, { platform: true });
  const { results } = await ctx.env.DB.prepare(`${ACCOUNT_SELECT} ORDER BY a.created_at DESC, a.id DESC`).all<AccountSummaryRow>();
  return json({ accounts: results.map(toAccountSummary) });
});

export const onRequestPost = handle(async (ctx) => {
  await requireUser(ctx, { platform: true });
  const body = await readJson(ctx.request, 4096);
  const accountName = personName(body.account_name, 'Company name');
  const name = personName(body.name, 'Owner name');
  const email = loginEmail(body.email);
  const hash = await hashPassword(newPassword(body.password));
  const DB = ctx.env.DB;
  if (await DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) throw new HttpError(409, EMAIL_TAKEN);
  const account = await DB.prepare('INSERT INTO accounts (name, comped) VALUES (?, ?) RETURNING id')
    .bind(accountName, body.comped ? 1 : 0)
    .first<{ id: number }>();
  try {
    await DB.prepare(
      `INSERT INTO users (account_id, email, name, role, password_hash, must_change_password) VALUES (?, ?, ?, 'owner', ?, 1)`,
    )
      .bind(account!.id, email, name, hash)
      .run();
  } catch (err) {
    await DB.prepare('DELETE FROM accounts WHERE id = ?').bind(account!.id).run();
    if (err instanceof Error && /UNIQUE/i.test(err.message)) throw new HttpError(409, EMAIL_TAKEN);
    throw err;
  }
  const row = await DB.prepare(`${ACCOUNT_SELECT} WHERE a.id = ?`).bind(account!.id).first<AccountSummaryRow>();
  return json({ account: toAccountSummary(row!) }, { status: 201 });
});
