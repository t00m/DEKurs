import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Serves the compiler output (../dist) under <base>/content/ during `vite dev`
 * and `vite preview` — the same place it has on GitHub Pages.
 * Build it first with `npm run content`.
 */
function devContent(): Plugin {
  const root = fileURLToPath(new URL('../dist', import.meta.url));
  const prefix = `${process.env.BASE_PATH ?? ''}/content/`;
  const types: Record<string, string> = {
    json: 'application/json; charset=utf-8',
    ogg: 'audio/ogg', mp3: 'audio/mpeg', png: 'image/png', jpg: 'image/jpeg',
    jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf'
  };
  const handler = (req: { url?: string }, res: any, next: () => void) => {
    if (!req.url?.startsWith(prefix)) return next();
    const rel = decodeURIComponent(req.url.slice(prefix.length).split('?')[0]);
    const file = normalize(resolve(root, rel));
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.statusCode = 404;
      return res.end('not found');
    }
    res.setHeader('Content-Type', types[file.split('.').pop() ?? ''] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    createReadStream(file).pipe(res);
  };
  return {
    name: 'dekurs-dev-content',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler)
  };
}

export default defineConfig({
  plugins: [
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/lib/paraglide',
      // UI language: saved choice → browser language → English
      strategy: ['localStorage', 'preferredLanguage', 'baseLocale']
    }),
    // SvelteKit 3: the configuration lives here (svelte.config.js is no longer used)
    sveltekit({
      preprocess: vitePreprocess(),
      // Single-page app: one index.html, routing in the browser.
      // The same build is served on localhost (PWA), on GitHub Pages and packaged by Tauri.
      adapter: adapter({ pages: 'build', assets: 'build', fallback: 'index.html', strict: true }),
      // GitHub Pages serves the app under /<repository>/; BASE_PATH=/DEKurs for that build.
      // Absolute asset URLs (/_app/…): the fallback page is served for every deep link,
      // also from the Service Worker cache when offline.
      paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}`, relative: false },
      // Registered by hand in +layout.svelte: production web build only, never in Tauri.
      serviceWorker: { register: false }
    }),
    devContent()
  ],
  // Fixed port: Tauri's devUrl points here. TAURI_DEV_HOST is set by
  // `tauri android dev` so a phone/emulator can reach the dev server.
  server: {
    port: 5173,
    strictPort: true,
    host: process.env.TAURI_DEV_HOST || false,
    hmr: process.env.TAURI_DEV_HOST ? { protocol: 'ws', host: process.env.TAURI_DEV_HOST, port: 5174 } : undefined,
    watch: { ignored: ['**/src-tauri/**'] }
  },
  preview: { port: 4173, strictPort: true },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['fake-indexeddb/auto']
  }
});
