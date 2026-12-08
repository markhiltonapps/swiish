// Every /api/admin/* route requires an admin session.
import { requireRole } from '../../../server/auth';
import { HttpError, errorResponse } from '../../../server/http';
import type { Env } from '../../../server/env';

export const onRequest: PagesFunction<Env> = async (ctx) => {
  try {
    await requireRole(ctx, 'admin');
  } catch (err) {
    if (err instanceof HttpError) return errorResponse(err.status, err.message);
    throw err;
  }
  return ctx.next();
};
