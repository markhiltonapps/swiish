// POST /api/auth/signup { name, email, password, company? } — anyone can start a company on the Free
// plan and is signed in straight away. Pro (with its 7-day trial) is started from the Billing page.
import {
  assertLoginAllowed,
  createSessionToken,
  hashIp,
  publicUser,
  recordFailedLogin,
  sessionCookie,
  userCount,
  type AuthUser,
} from '../../../server/auth';
import { HttpError, handle, json, readJson } from '../../../server/http';
import { hashPassword, newPassword } from '../../../server/password';
import { EMAIL_TAKEN, isUniqueEmailError } from '../../../server/team';
import { loginEmail, personName, str } from '../../../server/validate';

export const onRequestPost = handle(async (ctx) => {
  const { env, request } = ctx;
  if ((await userCount(env)) === 0) throw new HttpError(409, 'This app hasn’t been set up yet.');
  const body = await readJson(request, 4096);
  // Each sign-up counts toward the same per-address limit as failed sign-ins, which stops scripted sign-ups.
  const ipHash = await hashIp(env, request);
  await assertLoginAllowed(env, ipHash);
  if (str(body.website, 200)) throw new HttpError(400, 'Please try again'); // hidden field only bots fill in
  const name = personName(body.name, 'Your name');
  const email = loginEmail(body.email);
  const company = str(body.company, 120) || name;
  const hash = await hashPassword(newPassword(body.password));
  if (await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) throw new HttpError(409, EMAIL_TAKEN);
  await recordFailedLogin(env, ipHash);

  const account = await env.DB.prepare("INSERT INTO accounts (name, signup_source) VALUES (?, 'self') RETURNING id")
    .bind(company)
    .first<{ id: number }>();
  let user: { id: number; session_version: number } | null;
  try {
    user = await env.DB.prepare(
      `INSERT INTO users (account_id, email, name, role, password_hash, last_login_at)
       VALUES (?, ?, ?, 'owner', ?, datetime('now')) RETURNING id, session_version`,
    )
      .bind(account!.id, email, name, hash)
      .first<{ id: number; session_version: number }>();
  } catch (err) {
    await env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(account!.id).run();
    if (isUniqueEmailError(err)) throw new HttpError(409, EMAIL_TAKEN);
    throw err;
  }
  const auth: AuthUser = {
    id: user!.id,
    account_id: account!.id,
    account_name: company,
    name,
    email,
    role: 'owner',
    session_version: user!.session_version,
    must_change_password: false,
    is_platform_admin: false,
    private_leads: false,
    pro: false,
  };
  const token = await createSessionToken(env, auth);
  return json(publicUser(auth), { status: 201, headers: { 'Set-Cookie': sessionCookie(request, token) } });
});
