// POST /api/contact — the "Get started" form on the marketing site.
// The inquiry is saved as a lead for the app owner (the first platform admin) and sent to
// that company's CRM webhook, tagged "website".
import { hashIp } from '../../server/auth';
import { HttpError, handle, json, readJson } from '../../server/http';
import { saveLead } from '../../server/leads';
import { sanitizeContact, str } from '../../server/validate';

const MAX_PER_WINDOW = 5;
const WINDOW_MINUTES = 10;
const TEAM_SIZES = ['Just me', '2–5', '6–20', '21–100', '100+'];

export const onRequestPost = handle(async (ctx) => {
  const body = await readJson(ctx.request, 16 * 1024);
  // Honeypot: real people never see or fill this field.
  if (typeof body.company_website === 'string' && body.company_website.trim()) return json({ ok: true });

  const teamSize = TEAM_SIZES.includes(String(body.team_size)) ? String(body.team_size) : '';
  const message = str(body.message, 1500);
  const contact = sanitizeContact({
    ...body,
    notes: ['Website inquiry', teamSize && `Team size: ${teamSize}`, message].filter(Boolean).join('\n'),
  });
  if (!contact.name) throw new HttpError(400, 'Please enter your name');
  if (!contact.email && !contact.phone) throw new HttpError(400, 'Please enter an email or phone number');

  const ipHash = await hashIp(ctx.env, ctx.request);
  const recent = await ctx.env.DB.prepare(`SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ? AND created_at > datetime('now', ?)`)
    .bind(ipHash, `-${WINDOW_MINUTES} minutes`)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_PER_WINDOW) throw new HttpError(429, 'Too many submissions. Please try again later.');

  const owner = await ctx.env.DB.prepare('SELECT id, account_id FROM users WHERE is_platform_admin = 1 AND is_active = 1 ORDER BY id LIMIT 1').first<{
    id: number;
    account_id: number;
  }>();
  if (!owner) throw new HttpError(503, 'Sign-ups are not open yet. Please try again soon.');

  await saveLead(ctx, { source: 'exchange', contact, card: null, ipHash, accountId: owner.account_id, userId: owner.id, tags: ['website'] });
  return json({ ok: true }, { status: 201 });
});
