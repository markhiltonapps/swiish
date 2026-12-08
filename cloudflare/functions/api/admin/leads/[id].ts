// DELETE /api/admin/leads/:id
import { HttpError, handle, json, param } from '../../../../server/http';

export const onRequestDelete = handle(async (ctx) => {
  const id = Number(param(ctx, 'id'));
  const res = await ctx.env.DB.prepare('DELETE FROM leads WHERE id = ?').bind(id).run();
  if (!res.meta.changes) throw new HttpError(404, 'Lead not found');
  return json({ ok: true });
});
