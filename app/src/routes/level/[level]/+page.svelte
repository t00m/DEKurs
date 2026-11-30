<!-- One level (A1, A2, …): its units, its vocabulary by part of speech, its grammar and texts. -->
<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { m } from '#lib/paraglide/messages.js';
  import { app } from '#lib/state.svelte';
  import Tr from '#lib/components/Tr.svelte';
  import UnitActions from '#lib/components/UnitActions.svelte';
  import type { IndexEntry } from '#lib/content/types';
  import { buildEntries, CATEGORIES, counts, isLevel, levelOf, unitLevels } from '#lib/dictionary/dictionary';
  import { categoryLabel } from '#lib/dictionary/labels';

  const level = $derived(page.params.level ?? '');
  const known = $derived(isLevel(level) ? app.manifest?.course.levels.find((l) => l.id === level) : undefined);
  const units = $derived(new Map(app.manifest?.units.map((u) => [u.id, u]) ?? []));

  const entries = $derived(app.index ? buildEntries(app.index, app.manifest) : []);
  const count = $derived(isLevel(level) ? counts(entries, { level }).categories : new Map());
  const words = $derived([...count.values()].reduce((a, b) => a + b, 0));

  function ofType(type: 'grammar' | 'text'): IndexEntry[] {
    if (!app.index || !isLevel(level)) return [];
    const levels = unitLevels(app.manifest);
    return app.index
      .filter((e) => e.type === type && levelOf(e, levels) === level)
      .sort((a, b) => a.headword.localeCompare(b.headword, 'de'));
  }
  const grammar = $derived(ofType('grammar'));
  const texts = $derived(ofType('text'));

  function itemHref(e: IndexEntry): string {
    const unit = e.units.find((u) => app.statuses[u] && app.statuses[u] !== 'missing') ?? e.units[0];
    return resolve('/unit/[unit]/item/[id]', { unit, id: e.id });
  }
  const wordsHref = (pos?: string) =>
    `${resolve('/words')}?${new URLSearchParams({ ...(pos ? { pos } : {}), level }).toString()}`;
</script>

<svelte:head><title>{m.level({ level })} – DEKurs</title></svelte:head>

<p class="back"><a href={`${resolve('/')}?level=${level}`}>← {m.nav_course()}</a></p>
<h1>{m.level({ level })}</h1>

{#if known}
  <h2>{m.level_units()}</h2>
  {#if known.units.length}
    <ul class="units">
      {#each known.units as unitId (unitId)}
        {@const unit = units.get(unitId)}
        {#if unit}
          <li class="card">
            <a class="title" href={resolve('/unit/[unit]', { unit: unit.id })}><span lang="de">{unit.title.de}</span></a>
            <Tr texts={unit.title} block />
            <UnitActions unitId={unit.id} showOpen />
          </li>
        {/if}
      {/each}
    </ul>
  {:else}
    <p class="muted">{m.level_no_units()}</p>
  {/if}

  {#if words}
    <h2>{m.section_vocabulary()}</h2>
    <ul class="chips">
      {#each CATEGORIES.filter((c) => count.has(c)) as c (c)}
        <li><a class="chip" href={wordsHref(c)}>{categoryLabel[c]()} <span class="count">{count.get(c)}</span></a></li>
      {/each}
    </ul>
    <p><a href={wordsHref()}>{m.level_all_words({ level })} ({words}) →</a></p>
  {/if}

  {#snippet list(items: IndexEntry[])}
    <ul class="list">
      {#each items as e (e.id)}
        <li>
          <a href={itemHref(e)} lang="de">{e.title?.de ?? e.headword}</a>
          <Tr texts={e.title} />
        </li>
      {/each}
    </ul>
  {/snippet}

  {#if grammar.length}
    <h2>{m.section_grammar()}</h2>
    {@render list(grammar)}
  {/if}
  {#if texts.length}
    <h2>{m.section_texts()}</h2>
    {@render list(texts)}
  {/if}
{:else if app.manifest}
  <p class="muted">{m.level_no_units()}</p>
{:else}
  <p class="muted" role="status">{m.loading()}</p>
{/if}

<style>
  .back {
    margin: var(--space-3) 0 0;
    font-size: 0.95rem;
  }
  .back a {
    color: var(--text-muted);
  }
  .units {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--space-3);
  }
  .title {
    font-size: 1.1rem;
    font-weight: 600;
    text-decoration: none;
  }
  .card :global(.tr) {
    margin: 0 0 var(--space-2);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--space-3);
    align-items: baseline;
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--border);
  }
  .list a {
    text-decoration: none;
    font-weight: 500;
  }
</style>
