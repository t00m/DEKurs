<!-- Search: words, texts and grammar topics of the whole course. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { m } from '#lib/paraglide/messages.js';
  import { app } from '#lib/state.svelte';
  import { db } from '#lib/content/db';
  import { helperLang, helperText } from '#lib/content/i18n';
  import { buildEntries, filterEntries, type Entry } from '#lib/dictionary/dictionary';
  import { categoryTypeLabel } from '#lib/dictionary/labels';
  import { buildDocs, highlight, queryTerms, searchDocs, type DocType, type Hit } from '#lib/search/search';
  import type { UnitBundle } from '#lib/content/types';

  type Scope = 'all' | 'words' | DocType;
  const SCOPES: Scope[] = ['all', 'words', 'text', 'grammar'];
  const WORDS_PREVIEW = 8;
  const STEP = 50;

  let query = $state(page.url.searchParams.get('q') ?? '');
  let scope = $state<Scope>('all');
  let limit = $state(STEP);
  let bundles = $state.raw<UnitBundle[]>([]);
  let input: HTMLInputElement | undefined = $state();

  async function loadBundles() {
    bundles = (await db().units.toArray()).map((u) => u.bundle);
  }
  onMount(() => {
    input?.focus();
    void loadBundles();
  });
  // a unit was downloaded or removed → search its full text (or not)
  $effect(() => {
    void JSON.stringify(app.statuses);
    void loadBundles();
  });
  $effect(() => {
    void query;
    void scope;
    limit = STEP;
  });

  const terms = $derived(queryTerms(query));
  const entries = $derived(app.index ? buildEntries(app.index, app.manifest) : []);
  const docs = $derived(app.index ? buildDocs(app.index, bundles, app.manifest) : []);
  const words = $derived(terms.length && (scope === 'all' || scope === 'words') ? filterEntries(entries, { query }) : []);
  const hits = $derived(scope === 'words' || !terms.length ? [] : searchDocs(docs, query, scope === 'all' ? null : scope));
  const shownWords = $derived(scope === 'words' ? words.slice(0, limit) : words.slice(0, WORDS_PREVIEW));
  const shownHits = $derived(hits.slice(0, limit));
  const titlesOnly = $derived(docs.some((d) => !d.full));
  const total = $derived(words.length + hits.length);

  const scopeLabel: Record<Scope, () => string> = {
    all: m.filter_all,
    words: m.nav_words,
    text: m.search_texts,
    grammar: m.search_grammar
  };

  /** open in a unit that is on the device, if there is one */
  function itemHref(id: string, units: string[]): string {
    const unit = units.find((u) => app.statuses[u] && app.statuses[u] !== 'missing') ?? units[0];
    return resolve('/unit/[unit]/item/[id]', { unit, id });
  }

  function unitTitle(unitId: string): string {
    const u = app.manifest?.units.find((x) => x.id === unitId);
    return u ? u.title.de : unitId;
  }
</script>

<svelte:head><title>{m.search_title()} – DEKurs</title></svelte:head>

<h1>{m.search_title()}</h1>
<p class="muted intro">{m.search_intro()}</p>

{#if app.index}
  <form class="search" role="search" onsubmit={(e) => e.preventDefault()}>
    <input
      bind:this={input}
      type="search"
      bind:value={query}
      placeholder={m.search_placeholder()}
      aria-label={m.search_placeholder()}
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
    />
  </form>

  <nav aria-label={m.search_scope()}>
    <ul class="chips">
      {#each SCOPES as s (s)}
        <li>
          <button type="button" class="chip" aria-pressed={scope === s} onclick={() => (scope = s)}>{scopeLabel[s]()}</button>
        </li>
      {/each}
    </ul>
  </nav>

  {#if terms.length}
    <p class="muted small" role="status">{m.search_count({ count: total })}</p>
  {/if}

  {#if terms.length && !total}
    <p class="muted">{m.search_none()}</p>
  {/if}

  {#if words.length}
    <section aria-labelledby="h-words">
      <h2 id="h-words">{m.nav_words()} <span class="count">{words.length}</span></h2>
      <ul class="list">
        {#each shownWords as e (e.id)}
          {@render wordRow(e)}
        {/each}
      </ul>
      {#if scope === 'all' && words.length > shownWords.length}
        <p><a href={`${resolve('/words')}?q=${encodeURIComponent(query)}`}>{m.search_all_words({ count: words.length })}</a></p>
      {/if}
    </section>
  {/if}

  {#if shownHits.length}
    <section aria-labelledby="h-docs">
      <h2 id="h-docs">{scope === 'all' ? m.search_texts_grammar() : scopeLabel[scope]()} <span class="count">{hits.length}</span></h2>
      <ul class="list">
        {#each shownHits as h (h.doc.id)}
          {@render hitRow(h)}
        {/each}
      </ul>
    </section>
  {/if}

  {#if (scope === 'words' ? words.length : hits.length) > limit}
    <p><button onclick={() => (limit += STEP)}>{m.words_more()}</button></p>
  {/if}

  {#if titlesOnly && terms.length && scope !== 'words'}
    <p class="muted small">{m.search_titles_only()}</p>
  {/if}
{:else if app.loading || !app.ready}
  <p class="muted" role="status">{m.loading()}</p>
{:else}
  <div class="notice">{m.words_unavailable()}</div>
{/if}

{#snippet wordRow(e: Entry)}
  {@const text = helperText(e.translations, app.settings.helperLocale)}
  <li>
    <div class="main">
      <a href={itemHref(e.id, e.units)}>
        <span lang="de">
          {#if e.article}<span class="art-{e.article}">{e.article}</span>{/if}
          {e.lemma}
        </span>
      </a>
      {#if text}<span class="tr" lang={helperLang(e.translations, app.settings.helperLocale)}>{text}</span>{/if}
    </div>
    <span class="meta">
      <span class="muted small">{categoryTypeLabel[e.category]()}</span>
      {#if e.level}<span class="badge">{e.level}</span>{/if}
    </span>
  </li>
{/snippet}

{#snippet hitRow(h: Hit)}
  {@const sub = helperText(h.doc.title, app.settings.helperLocale)}
  <li>
    <div class="main">
      <a href={itemHref(h.doc.id, h.doc.units)}><span lang="de">{h.doc.title.de}</span></a>
      {#if sub && sub !== h.doc.title.de}<span class="tr">{sub}</span>{/if}
      {#if h.line}
        <p class="snippet" lang={h.line.lang}>
          {#each highlight(h.line.text, terms) as piece, i (i)}{#if piece.mark}<mark>{piece.text}</mark>{:else}{piece.text}{/if}{/each}
        </p>
      {/if}
      <span class="muted small unit">{h.doc.units.map(unitTitle).join(', ')}</span>
    </div>
    <span class="meta">
      <span class="muted small">{h.doc.type === 'text' ? m.type_text() : m.type_grammar()}</span>
      {#if h.doc.level}<span class="badge">{h.doc.level}</span>{/if}
    </span>
  </li>
{/snippet}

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
  h2 {
    font-size: 1rem;
    margin: var(--space-4) 0 0;
  }
  h2 .count {
    color: var(--text-muted);
    font-weight: normal;
    margin-left: var(--space-1);
  }
  .small {
    font-size: 0.85rem;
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
  .snippet {
    flex-basis: 100%;
    margin: var(--space-1) 0 0;
    overflow-wrap: anywhere;
  }
  .unit {
    flex-basis: 100%;
  }
  mark {
    background: color-mix(in srgb, var(--accent) 22%, transparent);
    color: inherit;
    border-radius: 2px;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-1) var(--space-2);
    align-items: baseline;
  }
</style>
