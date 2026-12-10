// GET /assets/* — the app's code and style files (their names change with every build).
// Without this, a file that doesn't exist (one from an older build) is answered with the web page,
// marked "keep for a year" by _headers. A phone that ever got that answer kept reusing it, and the
// app loaded with no styles and missing code. Now a missing file is a plain 404 that is never kept.
import type { Env } from '../../server/env';

export const onRequest: PagesFunction<Env> = async (ctx) => {
  const res = await ctx.next();
  if (res.status === 200 && (res.headers.get('content-type') ?? '').startsWith('text/html')) {
    return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  }
  return res;
};
