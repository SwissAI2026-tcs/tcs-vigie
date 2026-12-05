import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BUILD_ID = Date.now().toString(36);

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      // Keep the static public/manifest.webmanifest (it has share_target).
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,mjs,wasm,csv,png,svg,webmanifest,woff2,ico}'],
        navigateFallback: '/index.html',
        clientsClaim: true,
        skipWaiting: false,
        // The anydoc WASM bundle (~6.7 MB) must be precached for offline PDF checks.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        runtimeCaching: [
          // Edge functions and Supabase must always hit the network.
          {
            urlPattern: ({ url }) =>
              url.pathname.includes('/functions/') || url.hostname.endsWith('.supabase.co'),
            handler: 'NetworkOnly',
          },
          // version.json is the deploy stamp — never serve a stale copy.
          {
            urlPattern: ({ url }) => url.pathname === '/version.json',
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: { enabled: false },
    }),
    {
      name: 'tcs-vigie-build-stamp',
      apply: 'build',
      closeBundle() {
        const outDir = fileURLToPath(new URL('./dist', import.meta.url));
        mkdirSync(outDir, { recursive: true });
        writeFileSync(resolve(outDir, 'version.json'), JSON.stringify({ buildId: BUILD_ID }));
      },
    },
  ],
  define: {
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
