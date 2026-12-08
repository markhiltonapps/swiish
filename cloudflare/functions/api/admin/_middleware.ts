// Every /api/admin/* route needs a signed-in person; each route limits data to what that person may see.
import { requireUser } from '../../../server/auth';
import { HttpError, errorResponse } from '../../../server/http';
import type { Env } from '../../../server/env';

export const onRequest: PagesFunction<Env> = async (ctx) => {
  try {
    await requireUser(ctx);
  } catch (err) {
    if (err instanceof HttpError) return errorResponse(err.status, err.message);
    throw err;
  }
  return ctx.next();
};
