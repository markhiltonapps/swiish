import type { Ctx } from './env';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function errorResponse(status: number, message: string): Response {
  return json({ error: message }, { status });
}

/** Wraps a handler so thrown HttpErrors become JSON responses and anything else a 500. */
export function handle<P extends string = string>(fn: (ctx: Ctx<P>) => Promise<Response>) {
  return async (ctx: Ctx<P>): Promise<Response> => {
    try {
      return await fn(ctx);
    } catch (err) {
      if (err instanceof HttpError) return errorResponse(err.status, err.message);
      console.error(err);
      return errorResponse(500, 'Something went wrong. Please try again.');
    }
  };
}

/** Parses a JSON body, enforcing a size limit (bytes). */
export async function readJson<T = Record<string, unknown>>(request: Request, maxBytes = 64 * 1024): Promise<T> {
  const type = request.headers.get('Content-Type') ?? '';
  if (!type.includes('application/json')) throw new HttpError(415, 'Expected application/json');
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > maxBytes) throw new HttpError(413, 'Request is too large');
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'Request is too large');
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object') throw new Error('not an object');
    return body as T;
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
}

export function param(ctx: Ctx, name: string): string {
  const v = ctx.params[name];
  return Array.isArray(v) ? v.join('/') : String(v ?? '');
}

export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ?? '0.0.0.0';
}

/** A file download response with an ASCII-safe filename plus the UTF-8 variant. */
export function download(body: string, filename: string, contentType: string): Response {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return new Response(body, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'no-store',
    },
  });
}

export const VCARD_TYPE = 'text/vcard; charset=utf-8';
