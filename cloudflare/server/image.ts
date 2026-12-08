/** Serves an image stored as a data: URL (or redirects to an https URL). */
export function imageResponse(value: string | null | undefined): Response {
  if (!value) return new Response('Not found', { status: 404 });
  if (!value.startsWith('data:')) return Response.redirect(value, 302);
  const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(value);
  if (!m) return new Response('Not found', { status: 404 });
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // The URL carries ?v=<updated_at>, so a long cache is safe.
  return new Response(bytes, {
    headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
