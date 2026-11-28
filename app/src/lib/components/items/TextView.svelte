<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import { renderMarkdown } from '$lib/markdown';
  import { helperLang, helperText } from '$lib/content/i18n';
  import type { Item, Text } from '$lib/content/types';
  import { app } from '$lib/state.svelte';
  import AudioPlayer from './AudioPlayer.svelte';
  import RelatedLinks from './RelatedLinks.svelte';
  import Tr from '../Tr.svelte';

  let { item, items, unitId }: { item: Text; items: Record<string, Item>; unitId: string } = $props();

  let showTranslation = $state(false);
  let shownAnswers = $state<Record<number, boolean>>({});

  const translation = $derived(helperText(item.translations, app.settings.helperLocale));
  const translationLang = $derived(helperLang(item.translations, app.settings.helperLocale));
</script>

<AudioPlayer path={item.audio} />

<article class="card prose" lang="de">{@html renderMarkdown(item.body)}</article>

{#if translation}
  <p>
    <button aria-expanded={showTranslation} onclick={() => (showTranslation = !showTranslation)}>
      {showTranslation ? m.hide_translation() : m.show_translation()}
    </button>
  </p>
  {#if showTranslation}
    <div class="card prose translation" lang={translationLang}>{@html renderMarkdown(translation)}</div>
  {/if}
{/if}

{#if item.questions.length}
  <h2>{m.questions()}</h2>
  <ol class="questions">
    {#each item.questions as q, i (i)}
      <li>
        <span lang="de">{q.prompt.de}</span>
        <Tr texts={q.prompt} block />
        <button
          class="small"
          aria-expanded={!!shownAnswers[i]}
          onclick={() => (shownAnswers = { ...shownAnswers, [i]: !shownAnswers[i] })}
        >
          {shownAnswers[i] ? m.hide_answer() : m.show_answer()}
        </button>
        {#if shownAnswers[i]}
          <p class="answer" lang="de">{q.answer}</p>
        {/if}
      </li>
    {/each}
  </ol>
{/if}

<RelatedLinks title={m.glossary()} ids={item.glossary} {items} {unitId} />

<style>
  .prose :global(p) {
    margin: 0 0 var(--space-3);
  }
  .prose :global(p:last-child) {
    margin-bottom: 0;
  }
  .translation {
    color: var(--text-muted);
  }
  .questions {
    padding-left: var(--space-5);
    display: grid;
    gap: var(--space-4);
  }
  .questions :global(p.tr) {
    margin: 0 0 var(--space-2);
  }
  button.small {
    min-height: 2rem;
    padding: var(--space-1) var(--space-3);
    font-size: 0.9rem;
  }
  .answer {
    margin: var(--space-2) 0 0;
    font-weight: 600;
  }
</style>
