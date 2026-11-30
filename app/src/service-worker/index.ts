/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

/**
 * Offline app shell of the web app (PWA).
 * Course content is NOT cached here: it lives in IndexedDB (see lib/content/sync.ts).
 */
import { assets, immutable } from '$app/manifest';
import { version } from '$app/env';
import { resolve } from '$app/paths';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `dekurs-shell-${version}`;
// paths in $app/manifest are relative to the base path (e.g. /DEKurs/)
const ROOT = resolve('/');
const SHELL = [ROOT, ...[...immutable, ...assets].map((f) => ROOT + f.path.replace(/^\//, ''))];

sw.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => sw.skipWaiting())
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim())
  );
});

sw.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== sw.location.origin) return; // content source, YouTube, … go to the network
  if (url.pathname.startsWith(`${ROOT}content/`)) return; // course content: stored in IndexedDB

  // Navigations (SPA): network first, fall back to the cached app shell.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(ROOT)) ?? Response.error()));
    return;
  }

  // Build assets are immutable per version: cache first. `ignoreVary`: module
  // scripts are requested with an Origin header, so a server that answers with
  // `Vary: Origin` (e.g. `vite preview`) would otherwise never match the cache.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => cached ?? fetch(request))
  );
});
