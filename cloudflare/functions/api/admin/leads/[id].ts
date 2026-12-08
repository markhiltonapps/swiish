// DELETE /api/admin/leads/:id
import { leadScope, requireUser } from '../../../../server/auth';
import { HttpError, handle, json, param } from '../../../../server/http';

export const onRequestDelete = handle(async (ctx) => {
  const user = await requireUser(ctx);
  const scope = leadScope(user, 'leads');
  const res = await ctx.env.DB.prepare(`DELETE FROM leads WHERE id = ? AND ${scope.sql}`)
    .bind(Number(param(ctx, 'id')), ...scope.binds)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'Lead not found');
  return json({ ok: true });
});
