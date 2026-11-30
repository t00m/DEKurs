<!-- Words: the dictionary of the whole course, by part of speech and level. -->
<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { m } from '#lib/paraglide/messages.js';
  import { app } from '#lib/state.svelte';
  import { helperLang, helperText } from '#lib/content/i18n';
  import {
    buildEntries,
    byLetter,
    CATEGORIES,
    counts,
    filterEntries,
    isCategory,
    isLevel,
    LEVELS,
    type Category,
    type Entry
  } from '#lib/dictionary/dictionary';
  import { categoryLabel, categoryTypeLabel } from '#lib/dictionary/labels';
  import type { Level } from '#lib/content/types';

  const STEP = 150;

  const category = $derived.by(() => {
    const v = page.url.searchParams.get('pos');
    return isCategory(v) ? v : null;
  });
  const level = $derived.by(() => {
    const v = page.url.searchParams.get('level');
    return isLevel(v) ? v : null;
  });
  // the search text stays on the page while the chips change the address
  let query = $state(page.url.searchParams.get('q') ?? '');
  let limit = $state(STEP);

  const entries = $derived(app.index ? buildEntries(app.index, app.manifest) : []);
  const results = $derived(filterEntries(entries, { query, category, level }));
  const shown = $derived(results.slice(0, limit));
  const groups = $derived(query.trim() ? null : byLetter(shown));
  const count = $derived(counts(entries, { category, level }));
  // levels of the course, plus any level a word is tagged with (e.g. a B1 word in an A2 unit)
  const levels = $derived(LEVELS.filter((l) => count.levels.has(l) || l === level));
  const categories = $derived(CATEGORIES.filter((c) => count.categories.has(c) || c === category));

  $effect(() => {
    // new filter → start from the top of the list again
    void query;
    void category;
    void level;
    limit = STEP;
  });

  function href(pos: Category | null, lvl: Level | null): string {
    const params = new URLSearchParams();
    if (pos) params.set('pos', pos);
    if (lvl) params.set('level', lvl);
    const qs = params.toString();
    return resolve('/words') + (qs ? `?${qs}` : '');
  }

  /** open the entry in a unit that is on the device, if there is one */
  function itemHref(e: Entry): string {
    const unit = e.units.find((u) => app.statuses[u] && app.statuses[u] !== 'missing') ?? e.units[0];
    return resolve('/unit/[unit]/item/[id]', { unit, id: e.id });
  }
</script>

<svelte:head><title>{m.words_title()} – DEKurs</title></svelte:head>

<h1>{m.words_title()}</h1>
<p class="muted intro">{m.words_intro()}</p>

{#if app.index}
  <div class="search" role="search">
    <input
      type="search"
      bind:value={query}
      placeholder={m.words_search()}
      aria-label={m.words_search()}
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
    />
  </div>

  {#if levels.length > 1 || level}
    <nav aria-label={m.filter_level()}>
      <ul class="chips">
        <li><a class="chip" href={href(category, null)} aria-current={!level ? 'true' : undefined}>{m.filter_all()}</a></li>
        {#each levels as l (l)}
          <li>
            <a class="chip" href={href(category, l)} aria-current={level === l ? 'true' : undefined}>
              {l} <span class="count">{count.levels.get(l) ?? 0}</span>
            </a>
          </li>
        {/each}
      </ul>
    </nav>
  {/if}

  <nav aria-label={m.filter_pos()}>
    <ul class="chips">
      <li><a class="chip" href={href(null, level)} aria-current={!category ? 'true' : undefined}>{m.filter_all()}</a></li>
      {#each categories as c (c)}
        <li>
          <a class="chip" href={href(c, level)} aria-current={category === c ? 'true' : undefined}>
            {categoryLabel[c]()} <span class="count">{count.categories.get(c) ?? 0}</span>
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <p class="muted small" role="status">{m.words_count({ count: results.length })}</p>

  {#snippet row(e: Entry)}
    {@const text = helperText(e.translations, app.settings.helperLocale)}
    <li>
      <div class="main">
        <a href={itemHref(e)}>
          <span class="hw" lang="de">
            {#if e.article}<span class="art-{e.article}">{e.article}</span>{/if}
            {e.lemma}
          </span>
          {#if e.plural}<span class="muted small" lang="de">· {e.plural}</span>{/if}
        </a>
        {#if text}<span class="tr" lang={helperLang(e.translations, app.settings.helperLocale)}>{text}</span>{/if}
      </div>
      <span class="meta">
        {#if !category}<span class="muted small">{categoryTypeLabel[e.category]()}</span>{/if}
        {#if e.level && !level}<span class="badge">{e.level}</span>{/if}
      </span>
    </li>
  {/snippet}

  {#if !results.length}
    <p class="muted">{m.words_none()}</p>
  {:else if groups}
    {#each groups as [letter, list] (letter)}
      <h2 class="letter">{letter}</h2>
      <ul class="list">
        {#each list as e (e.id)}{@render row(e)}{/each}
      </ul>
    {/each}
  {:else}
    <ul class="list">
      {#each shown as e (e.id)}{@render row(e)}{/each}
    </ul>
  {/if}

  {#if results.length > shown.length}
    <p><button onclick={() => (limit += STEP)}>{m.words_more()}</button></p>
  {/if}
{:else if app.loading || !app.ready}
  <p class="muted" role="status">{m.loading()}</p>
{:else}
  <div class="notice">{m.words_unavailable()}</div>
{/if}

<style>
  h1 {
    margin-bottom: 0;
  }
  .intro {
    margin-top: var(--space-1);
  }
  .search {
    margin: var(--space-3) 0;
  }
  nav + nav {
    border-top: 1px solid var(--border);
  }
  .small {
    font-size: 0.85rem;
  }
  .letter {
    position: sticky;
    top: 3.5rem;
    margin: var(--space-4) 0 0;
    padding: var(--space-1) 0;
    background: var(--bg);
    font-size: 1rem;
    color: var(--text-muted);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-3);
    align-items: start;
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--border);
  }
  .main {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--space-3);
    min-width: 0;
  }
  .list a {
    text-decoration: none;
    font-weight: 500;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-1) var(--space-2);
    align-items: baseline;
  }
</style>
