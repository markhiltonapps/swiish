// GET /api/auth/me — who is signed in. When nobody is, says whether first-run setup is still needed.
import { getUser, publicUser, userCount } from '../../../server/auth';
import { handle, json } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const appName = ctx.env.APP_NAME || 'Digital Cards';
  const user = await getUser(ctx);
  if (user) return json({ ...publicUser(user), app_name: appName });
  return json({ user: null, needs_setup: (await userCount(ctx.env)) === 0, app_name: appName }, { status: 401 });
});
