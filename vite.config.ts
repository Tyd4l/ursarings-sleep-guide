import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** In the built app, only the app's own files may load: no remote code, ever. */
const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="utf-8" />',
      `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'" />`,
    ),
});

export default defineConfig({
  // Relative paths: the desktop app loads dist/index.html straight from disk.
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Neroli's Lab shared code and production simulator, built by `npm run build:vendor`.
      'sleepapi-common': fileURLToPath(new URL('./vendor/nerolis-lab-common/dist/index.js', import.meta.url)),
      'nerolis-lab-sim': fileURLToPath(new URL('./vendor/nerolis-lab-sim/dist/index.js', import.meta.url)),
    },
  },
  plugins: [vue(), contentSecurityPolicy()],
  build: {
    target: 'esnext', // Electron's Chromium is always current
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
