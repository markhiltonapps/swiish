import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In `npm run dev`, Vite serves the React app with HMR on :5173 and forwards
// API calls to `wrangler pages dev` (Pages Functions + local D1) on :8788.
export default defineConfig({
  plugins: [react(), tailwindcss()],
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
  },
});
