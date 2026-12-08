// GET /c/:slug — serves the SPA shell with the card data inlined (no extra API round trip)
// and Open Graph tags so shared links unfurl nicely in iMessage, WhatsApp, Slack, LinkedIn…
import { plainBio } from '../../shared/bio';
import { getActiveCardBySlug, toPublicCard } from '../../server/db';
import type { Env } from '../../server/env';
import { param } from '../../server/http';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const url = new URL(ctx.request.url);
  const shell = await ctx.env.ASSETS.fetch(new URL('/', url));
  // Public card visitors shouldn't be offered "Install app" — that's for the card owner's team.
  let html = (await shell.text()).replace(/\s*<link rel="manifest"[^>]*>/, '');
  let row = null;
  try {
    row = await getActiveCardBySlug(ctx.env.DB, param(ctx, 'slug'));
  } catch (err) {
    console.error(err); // fall back to client-side fetch
  }
  if (!row) {
    return new Response(html, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  const card = toPublicCard(row);
  const title = card.name + (card.title || card.company ? ` — ${[card.title, card.company].filter(Boolean).join(', ')}` : '');
  const description = plainBio(card.bio) || `Save ${card.name}'s contact details in one tap.`;
  const image = card.photo_url ? new URL(card.photo_url, url).toString() : '';
  const data = JSON.stringify(card).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
  const head = [
    `<meta name="description" content="${esc(description.slice(0, 200))}">`,
    `<meta property="og:type" content="profile">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description.slice(0, 200))}">`,
    `<meta property="og:url" content="${esc(`${url.origin}/c/${card.slug}`)}">`,
    image ? `<meta property="og:image" content="${esc(image)}">` : '',
    `<meta name="twitter:card" content="summary">`,
    `<meta name="theme-color" content="${esc(card.theme_color)}">`,
    `<script>window.__CARD__=${data}</script>`,
  ].join('\n    ');
  html = html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="theme-color"[^>]*>/, '')
    .replace('</head>', `    ${head}\n  </head>`);
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
};
