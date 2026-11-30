<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { dev } from '$app/env';
  import { resolve } from '$app/paths';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { app } from '#lib/state.svelte';
  import { platform } from '#lib/platform';
  import { speech } from '#lib/reading/speech.svelte';
  import { sync } from '#lib/sync/sync.svelte';

  let { children } = $props();

  onMount(() => {
    document.documentElement.lang = getLocale();
    void app.init().then(() => sync.init());
    speech.init();
    // Offline app shell (production builds only).
    if (!dev && platform.supportsServiceWorker) {
      navigator.serviceWorker.register(`${resolve('/')}service-worker.js`, { scope: resolve('/') }).catch(() => {});
    }
  });

  const section = $derived(
    page.route.id === '/settings'
      ? 'settings'
      : page.route.id?.startsWith('/review')
        ? 'review'
        : page.route.id === '/words'
          ? 'words'
          : page.route.id === '/search'
            ? 'search'
            : 'course'
  );
</script>

<a class="visually-hidden skip" href="#main">{m.skip_to_content()}</a>

<header>
  <div class="bar">
    <a class="brand" href={resolve('/')} aria-label="DEKurs"><span class="flag" aria-hidden="true"></span><span class="name">DEKurs</span></a>
    <nav>
      <a href={resolve('/')} aria-current={section === 'course' ? 'page' : undefined}>{m.nav_course()}</a>
      <a href={resolve('/words')} aria-current={section === 'words' ? 'page' : undefined}>{m.nav_words()}</a>
      <a href={resolve('/review')} aria-current={section === 'review' ? 'page' : undefined}>{m.nav_review()}</a>
      <a
        class="icon"
        href={resolve('/search')}
        aria-current={section === 'search' ? 'page' : undefined}
        aria-label={m.nav_search()}
        title={m.nav_search()}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        </svg>
      </a>
      <a
        class="icon"
        href={resolve('/settings')}
        aria-current={section === 'settings' ? 'page' : undefined}
        aria-label={m.nav_settings()}
        title={m.nav_settings()}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </a>
    </nav>
  </div>
  {#if !app.online}
    <p class="offline" role="status">{m.status_offline()}</p>
  {/if}
</header>

<main id="main">
  {@render children()}
</main>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 10;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding-top: env(safe-area-inset-top);
  }
  .bar {
    max-width: var(--max-width);
    margin: 0 auto;
    padding: var(--space-2) var(--space-4);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  /* narrow phones: four menu entries must fit next to the logo */
  @media (max-width: 440px) {
    .bar {
      padding-inline: var(--space-3);
    }
    nav a {
      font-size: 0.9rem;
      padding-inline: 0.4rem;
    }
    .brand {
      font-size: 1rem;
    }
  }
  /* very narrow phones: the flag alone stands for the name */
  @media (max-width: 360px) {
    .brand .name {
      display: none;
    }
  }
  .brand {
    font-weight: 700;
    font-size: 1.15rem;
    text-decoration: none;
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .flag {
    width: 0.5rem;
    height: 1.2rem;
    border-radius: 2px;
    background: linear-gradient(#000 0 33%, #dd0000 33% 66%, #ffce00 66%);
  }
  nav {
    display: flex;
    gap: 2px;
    min-width: 0;
  }
  nav a {
    white-space: nowrap;
    text-decoration: none;
    padding: var(--space-2) var(--space-2);
    border-radius: var(--radius);
    color: var(--text-muted);
  }
  nav a.icon {
    display: inline-grid;
    place-items: center;
  }
  nav a[aria-current='page'] {
    color: var(--text);
    background: var(--surface-2);
  }
  .offline {
    margin: 0;
    padding: var(--space-1) var(--space-4);
    text-align: center;
    font-size: 0.85rem;
    background: var(--surface-2);
    color: var(--warn);
  }
  main {
    max-width: var(--max-width);
    margin: 0 auto;
    padding: var(--space-2) var(--space-4) calc(var(--space-6) + env(safe-area-inset-bottom));
  }
  .skip:focus {
    position: fixed !important;
    top: var(--space-2);
    left: var(--space-2);
    width: auto;
    height: auto;
    clip: auto;
    z-index: 20;
    padding: var(--space-2) var(--space-3);
    background: var(--surface);
  }
</style>
