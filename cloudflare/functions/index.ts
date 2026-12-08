// GET / — the marketing site. Serves the SPA shell with search and link-preview tags,
// since crawlers and chat apps don't run JavaScript.
import { BRAND } from '../shared/brand';
import type { Env } from '../server/env';

const TITLE = `${BRAND.name}: digital business cards that capture leads`;
const DESCRIPTION =
  'Share your contact details with a QR code, get theirs back in one tap, and send every new lead to your CRM. For individuals and teams. No app to download.';

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const url = new URL(ctx.request.url);
  const shell = await ctx.env.ASSETS.fetch(new URL('/', url));
  const head = [
    `<meta name="description" content="${DESCRIPTION}">`,
    `<link rel="canonical" href="${BRAND.url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${BRAND.name}">`,
    `<meta property="og:title" content="${TITLE}">`,
    `<meta property="og:description" content="${DESCRIPTION}">`,
    `<meta property="og:url" content="${BRAND.url}">`,
    `<meta property="og:image" content="${new URL('/icons/icon-512.png', BRAND.url)}">`,
    `<meta name="twitter:card" content="summary">`,
  ].join('\n    ');
  const html = (await shell.text())
    .replace(/<title>[^<]*<\/title>/, `<title>${TITLE}</title>`)
    .replace(/<body class="[^"]*"/, '<body class="bg-white text-slate-900 antialiased"')
    .replace('</head>', `    ${head}\n  </head>`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
};
