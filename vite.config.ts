import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BUILD_ID = Date.now().toString(36);

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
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
