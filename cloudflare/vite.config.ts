import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { BRAND } from './shared/brand.ts';

// Cloudflare also serves the site at <project>.pages.dev. Send people from there to the real address,
// before any app file loads: phones that saved broken copies of files for that address then never
// need them, and links and QR codes made on it keep working. Preview addresses
// (<id>.<project>.pages.dev) and localhost are left alone.
const toCanonicalHost = {
  name: 'redirect-pages-dev',
  transformIndexHtml(html: string) {
    const origin = new URL(BRAND.url).origin;
    const script = `<script>if(/^[^.]+\\.pages\\.dev$/.test(location.hostname))location.replace(${JSON.stringify(origin)}+location.pathname+location.search+location.hash)</script>`;
    return html.replace('<head>', `<head>\n    ${script}`);
  },
};

// In `npm run dev`, Vite serves the React app with HMR on :5173 and forwards
// API calls to `wrangler pages dev` (Pages Functions + local D1) on :8788.
export default defineConfig({
  plugins: [toCanonicalHost, react(), tailwindcss()],
  // Tailwind runs through its Vite plugin, so no PostCSS is needed. An inline (empty) config also
  // stops Vite from picking up the parent Swiish app's postcss.config.js.
  css: { postcss: {} },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8788',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      // "v2" gives every file a name no browser has seen, so copies a phone saved wrongly
      // (before missing files returned 404) are never used again.
      output: {
        entryFileNames: 'assets/[name]-v2-[hash].js',
        chunkFileNames: 'assets/[name]-v2-[hash].js',
        assetFileNames: 'assets/[name]-v2-[hash][extname]',
      },
    },
  },
});
