import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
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

// The hologram editor cuts the person out of a photo with MediaPipe, which loads its Wasm engine
// from /mediapipe/. Ship those two files with the site (built and in dev) instead of using a CDN.
const MEDIAPIPE_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];
const mediapipeDir = fileURLToPath(new URL('./node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url));
const mediapipeWasm: Plugin = {
  name: 'mediapipe-wasm',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const name = req.url?.match(/^\/mediapipe\/([\w.]+)$/)?.[1];
      if (!name || !MEDIAPIPE_FILES.includes(name)) return next();
      res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
      res.end(readFileSync(mediapipeDir + name));
    });
  },
  generateBundle() {
    for (const name of MEDIAPIPE_FILES) {
      this.emitFile({ type: 'asset', fileName: `mediapipe/${name}`, source: readFileSync(mediapipeDir + name) });
    }
  },
};

// In `npm run dev`, Vite serves the React app with HMR on :5173 and forwards
// API calls to `wrangler pages dev` (Pages Functions + local D1) on :8788.
export default defineConfig({
  plugins: [toCanonicalHost, mediapipeWasm, react(), tailwindcss()],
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
