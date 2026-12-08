import { getRole } from '../../../server/auth';
import { handle, json } from '../../../server/http';

export const onRequestGet = handle(async (ctx) => {
  const role = await getRole(ctx);
  return json({ role, app_name: ctx.env.APP_NAME || 'Digital Cards' }, { status: role ? 200 : 401 });
});
