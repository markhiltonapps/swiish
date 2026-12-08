// GET / — the marketing site. Serves the SPA shell with search and link-preview tags,
// since crawlers and chat apps don't run JavaScript.
import { BRAND } from '../shared/brand';
import type { Env } from '../server/env';

const FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Outfit:wght@300..700&display=swap';

const TITLE = `${BRAND.name} · Digital business cards from ${BRAND.company}`;
const DESCRIPTION =
  'A business card that lives on your phone. Share it with a QR code, get their details back, and send every lead to your CRM. Nothing for them to install.';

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
    `<link rel="preconnect" href="https://fonts.googleapis.com">`,
    `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`,
    `<link rel="stylesheet" href="${FONTS_HREF}">`,
    `<link rel="preload" as="image" href="/brand/skyline.webp" fetchpriority="high">`,
  ].join('\n    ');
  const html = (await shell.text())
    .replace(/<meta name="theme-color" content="[^"]*"/, '<meta name="theme-color" content="#f6f5ee"')
    .replace(/<title>[^<]*<\/title>/, `<title>${TITLE}</title>`)
    .replace(/<body class="[^"]*"/, '<body class="antialiased" style="background:#f6f5ee;color:#291a14"')
    .replace('</head>', `    ${head}\n  </head>`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
};
