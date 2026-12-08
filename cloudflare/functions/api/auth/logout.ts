import { sessionCookie } from '../../../server/auth';
import { json } from '../../../server/http';

export const onRequestPost: PagesFunction = async ({ request }) =>
  json({ ok: true }, { headers: { 'Set-Cookie': sessionCookie(request, '', 0) } });
