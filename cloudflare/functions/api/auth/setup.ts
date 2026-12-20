// POST /api/auth/setup — first-run only: creates the owner's account and login, proven by the
// server's ADMIN_PASSWORD, and assigns every existing card and lead to that owner.
import { checkSetupPassword, createSessionToken, publicUser, sessionCookie, userCount, type AuthUser } from '../../../server/auth';
import { getSetting } from '../../../server/db';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { hashPassword, newPassword } from '../../../server/password';
import { loginEmail, personName } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  const { env, request } = ctx;
  if ((await userCount(env)) > 0) throw new HttpError(409, 'Setup is already complete. Please sign in.');
  const body = await readJson(request, 4096);
  await checkSetupPassword(ctx, body.admin_password);
  const accountName = personName(body.account_name, 'Company or account name');
  const name = personName(body.name, 'Your name');
  const email = loginEmail(body.email);
  const hash = await hashPassword(newPassword(body.password));

  const webhook = await getSetting(env.DB, 'default_webhook_url');
  // The app owner's own company always has Pro.
  const account = await env.DB.prepare('INSERT INTO accounts (name, webhook_url, comped) VALUES (?, ?, 1) RETURNING id')
    .bind(accountName, webhook || null)
    .first<{ id: number }>();
  // Guarded insert: if two setups race, only the first creates a user.
  const user = await env.DB.prepare(
    `INSERT INTO users (account_id, email, name, role, password_hash, is_platform_admin)
     SELECT ?, ?, ?, 'owner', ?, 1 WHERE NOT EXISTS (SELECT 1 FROM users) RETURNING id, session_version`,
  )
    .bind(account!.id, email, name, hash)
    .first<{ id: number; session_version: number }>();
  if (!user) {
    await env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(account!.id).run();
    throw new HttpError(409, 'Setup is already complete. Please sign in.');
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE cards SET account_id = ?, owner_user_id = ? WHERE account_id IS NULL').bind(account!.id, user.id),
    env.DB.prepare('UPDATE leads SET account_id = ?, user_id = ? WHERE account_id IS NULL').bind(account!.id, user.id),
  ]);

  const auth: AuthUser = {
    id: user.id,
    account_id: account!.id,
    account_name: accountName,
    name,
    email,
    role: 'owner',
    session_version: user.session_version,
    must_change_password: false,
    is_platform_admin: true,
    private_leads: false,
    pro: true,
  };
  const token = await createSessionToken(env, auth);
  return json(publicUser(auth), { status: 201, headers: { 'Set-Cookie': sessionCookie(request, token) } });
});
