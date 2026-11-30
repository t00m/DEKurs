<script lang="ts">
  import { page } from '$app/state';
  import { m } from '#lib/paraglide/messages.js';
  import { app } from '#lib/state.svelte';
  import { groupItems, useUnit, type Section } from '#lib/unit.svelte';
  import ItemRow from '#lib/components/ItemRow.svelte';
  import Tr from '#lib/components/Tr.svelte';
  import UnitActions from '#lib/components/UnitActions.svelte';
  import { resolve } from '$app/paths';
  import { review } from '#lib/review/review.svelte';

  const unitId = $derived(page.params.unit ?? '');
  const unit = useUnit(() => unitId);
  const ref = $derived(app.manifest?.units.find((u) => u.id === unitId));
  const title = $derived(unit.bundle?.unit.title ?? ref?.title);

  // reload progress when this unit is downloaded/updated
  $effect(() => {
    if (unit.bundle) void review.load();
  });
  const progress = $derived(review.loaded && unit.bundle ? review.progress(unitId) : null);

  const sectionLabel: Record<Section, () => string> = {
    vocabulary: m.section_vocabulary,
    grammar: m.section_grammar,
    texts: m.section_texts,
    media: m.section_media,
    exercises: m.section_exercises
  };
</script>

<svelte:head><title>{title?.de ?? unitId} – DEKurs</title></svelte:head>

{#if title}
  <h1><span lang="de">{title.de}</span></h1>
  <Tr texts={title} block />
{/if}

{#if ref}
  <div class="card actions"><UnitActions {unitId} /></div>
{/if}

{#if unit.bundle && progress && progress.total > 0}
  <div class="practise">
    <a class="button primary" href={`${resolve('/review')}?unit=${encodeURIComponent(unitId)}`}>{m.unit_practise()}</a>
    <a class="button" href={`${resolve('/review/drills')}?unit=${encodeURIComponent(unitId)}`}>{m.unit_drills()}</a>
    <span class="muted small">{m.unit_progress({ started: progress.started, total: progress.total })}</span>
  </div>
{/if}

{#if unit.bundle}
  {@const bundle = unit.bundle}
  {#each bundle.unit.lessons as lesson, i (lesson.id)}
    <section>
      <h2>
        <span class="num">{i + 1}</span>
        <span lang="de">{lesson.title.de}</span>
      </h2>
      <Tr texts={lesson.title} block />
      {#each groupItems(lesson.items, bundle.items) as [section, items] (section)}
        <h3>{sectionLabel[section]()}</h3>
        <ul>
          {#each items as item (item.id)}
            <ItemRow {item} {unitId} />
          {/each}
        </ul>
      {/each}
    </section>
  {/each}
{:else if unit.loaded}
  {#if ref}
    <p class="muted">{m.unit_not_downloaded()}</p>
  {:else if app.manifest}
    <div class="notice error">{m.unit_unknown()}</div>
  {:else}
    <p class="muted">{m.loading()}</p>
  {/if}
{/if}

<style>
  h1 {
    margin-bottom: 0;
  }
  .actions {
    margin: var(--space-4) 0;
  }
  .practise {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
  }
  .small {
    font-size: 0.9rem;
  }
  h2 {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    margin-bottom: 0;
  }
  .num {
    display: inline-grid;
    place-items: center;
    min-width: 1.6rem;
    height: 1.6rem;
    border-radius: 50%;
    background: var(--surface-2);
    font-size: 0.9rem;
  }
  section :global(p.tr) {
    margin: 0 0 var(--space-2);
  }
  h3 {
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-muted);
    margin: var(--space-4) 0 var(--space-1);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
  }
  ul :global(li:last-child) {
    border-bottom: 0;
  }
  section {
    margin-top: var(--space-6);
  }
</style>
