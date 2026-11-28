import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// GitHub Pages serves the app under /<repository>/; set BASE_PATH=/DEKurs for that build.
// Empty (the default) for local use and Tauri.
const base = process.env.BASE_PATH ?? '';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    // Single-page app: one index.html, routing in the browser.
    // The same build is served on localhost (PWA) and packaged by Tauri.
    adapter: adapter({ pages: 'build', assets: 'build', fallback: 'index.html', strict: true }),
    // Absolute asset URLs (/_app/…): the fallback page is served for every deep link,
    // also from the Service Worker cache when offline.
    paths: { base, relative: false },
    // Registered by hand in +layout.svelte: production web build only, never in Tauri.
    serviceWorker: { register: false }
  }
};

export default config;
