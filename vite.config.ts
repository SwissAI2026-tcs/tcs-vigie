import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildCsp } from './scripts/csp.mjs';
import {
  dataflowCspHeader,
  pagesHeaders,
  securityHeaders,
} from './scripts/security-headers.mjs';

const BUILD_ID = Date.now().toString(36);

type Env = Record<string, string | undefined>;

function isEmbeddedReportRequest(url: string | undefined): boolean {
  const path = (url ?? '').split('?')[0].split('#')[0];
  return path === '/dataflow.html' || path === '/ai-report.html';
}

// Emits dist/_headers during build (Cloudflare Pages / Netlify-style
// static hosts) and mirrors the identical headers on `vite preview`
// responses, with the relaxed variant for the embeddable report pages.
function securityHeadersPlugin(env: Env): Plugin {
  return {
    name: 'tcs-vigie-security-headers',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: pagesHeaders(env),
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const headers = isEmbeddedReportRequest(req.url)
          ? { ...securityHeaders(env), 'Content-Security-Policy': dataflowCspHeader(env), 'X-Frame-Options': 'SAMEORIGIN' }
          : securityHeaders(env);
        for (const [name, value] of Object.entries(headers)) {
          res.setHeader(name, value);
        }
        next();
      });
    },
  };
}

// Defense in depth for hosts that ignore _headers: the CSP is also
// injected as a <meta> tag. frame-ancestors is ignored in meta and stays
// exclusively in the HTTP headers.
function cspMetaPlugin(env: Env): Plugin {
  return {
    name: 'tcs-vigie-csp-meta',
    apply: 'build',
    transformIndexHtml(html: string) {
      return html.replace(
        '</head>',
        `    <meta http-equiv="Content-Security-Policy" content="${buildCsp(env)}" />\n  </head>`,
      );
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Vite_* env from shell + .env files; the CSP builder only reads
  // VITE_SUPABASE_URL from it.
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env };

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        // Keep the static public/manifest.webmanifest (it has share_target).
        manifest: false,
        workbox: {
          globPatterns: ['**/*.{js,css,html,mjs,wasm,csv,png,svg,webmanifest,woff2,ico}'],
          navigateFallback: '/index.html',
          clientsClaim: true,
          skipWaiting: true,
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
      securityHeadersPlugin(env),
      cspMetaPlugin(env),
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
  };
});
