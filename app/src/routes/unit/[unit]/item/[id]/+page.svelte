<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { m } from '#lib/paraglide/messages.js';
  import { useUnit } from '#lib/unit.svelte';
  import Headword from '#lib/components/Headword.svelte';
  import SpeakButton from '#lib/components/SpeakButton.svelte';
  import Tr from '#lib/components/Tr.svelte';
  import NounView from '#lib/components/items/NounView.svelte';
  import VerbView from '#lib/components/items/VerbView.svelte';
  import WordView from '#lib/components/items/WordView.svelte';
  import GrammarView from '#lib/components/items/GrammarView.svelte';
  import TextView from '#lib/components/items/TextView.svelte';
  import MediaView from '#lib/components/items/MediaView.svelte';
  import ExerciseView from '#lib/components/items/ExerciseView.svelte';
  import UnitActions from '#lib/components/UnitActions.svelte';
  import { app } from '#lib/state.svelte';

  const unitId = $derived(page.params.unit ?? '');
  const itemId = $derived(page.params.id ?? '');
  const unit = useUnit(() => unitId);
  const item = $derived(unit.bundle?.items[itemId]);
  const items = $derived(unit.bundle?.items ?? {});
  /** the unit is in the course but not on this device (e.g. opened from Words) */
  const unitRef = $derived(app.manifest?.units.find((u) => u.id === unitId));

  const typeLabel = {
    noun: m.type_noun,
    verb: m.type_verb,
    word: m.type_word,
    grammar: m.type_grammar,
    text: m.type_text,
    media: m.type_media,
    exercise: m.type_exercise
  };
  const subtitle = $derived(
    !item
      ? undefined
      : item.type === 'grammar' || item.type === 'text' || item.type === 'media'
        ? item.title
        : item.type === 'exercise'
          ? undefined
          : item.translations
  );
</script>

<svelte:head><title>{item?.headword ?? itemId} – DEKurs</title></svelte:head>

<p class="back">
  <a href={resolve('/unit/[unit]', { unit: unitId })}>← {m.back_to_unit({ unit: unit.bundle?.unit.title.de ?? unitRef?.title.de ?? unitId })}</a>
</p>

{#if item}
  <p class="type">
    <span class="badge">{typeLabel[item.type]()}</span>
    {#if item.level}<span class="badge">{item.level}</span>{/if}
  </p>
  <h1>
    <Headword {item} />
    {#if item.type === 'noun' || item.type === 'verb' || item.type === 'word'}
      <SpeakButton text={item.type === 'noun' ? `${item.article} ${item.lemma}` : item.headword} />
    {/if}
  </h1>
  {#if subtitle}<Tr texts={subtitle} block />{/if}

  {#if item.type === 'noun'}
    <NounView {item} />
  {:else if item.type === 'verb'}
    <VerbView {item} />
  {:else if item.type === 'word'}
    <WordView {item} />
  {:else if item.type === 'grammar'}
    <GrammarView {item} {items} {unitId} />
  {:else if item.type === 'text'}
    <TextView {item} {items} {unitId} />
  {:else if item.type === 'media'}
    <MediaView {item} />
  {:else if item.type === 'exercise'}
    <ExerciseView {item} {items} {unitId} />
  {/if}
{:else if unit.loaded && !unit.bundle && unitRef}
  <div class="card missing">
    <p>{m.item_in_unit({ unit: unitRef.title.de })}</p>
    <UnitActions {unitId} />
  </div>
{:else if unit.loaded}
  <div class="notice error">{m.item_not_found()}</div>
{/if}

<style>
  .back {
    margin: var(--space-3) 0 0;
    font-size: 0.95rem;
  }
  .missing {
    margin-top: var(--space-4);
  }
  .missing p {
    margin-top: 0;
  }
  .back a {
    color: var(--text-muted);
  }
  .type {
    display: flex;
    gap: var(--space-2);
    margin: var(--space-4) 0 0;
  }
  h1 {
    margin: var(--space-2) 0 0;
  }
  h1 + :global(p.tr) {
    font-size: 1.15rem;
    margin-top: var(--space-1);
  }
</style>
