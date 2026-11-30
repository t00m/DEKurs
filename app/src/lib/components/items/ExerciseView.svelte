<!-- Read-only preview; interactive practice comes in phases 3 and 6. -->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { Exercise, Item } from '#lib/content/types';
  import RelatedLinks from './RelatedLinks.svelte';
  import Tr from '../Tr.svelte';

  let { item, items, unitId }: { item: Exercise; items: Record<string, Item>; unitId: string } = $props();

  let reveal = $state(false);

  /** Split cloze text into plain parts and gaps ({{answer|alternative}}). */
  const parts = $derived(
    (item.text ?? '').split(/(\{\{[^{}]+\}\})/).map((p) => {
      const gap = p.match(/^\{\{([^{}]+)\}\}$/);
      return gap ? { gap: true, text: gap[1].split('|').join(' / ') } : { gap: false, text: p };
    })
  );
</script>

<p class="muted">{m.exercise_preview()}</p>

<div class="card">
  {#if item.kind === 'cloze'}
    <p class="big" lang="de">
      {#each parts as part, i (i)}
        {#if part.gap}
          <span class="gap" class:shown={reveal}>{reveal ? part.text : '_____'}</span>
        {:else}{part.text}{/if}
      {/each}
    </p>
    <Tr texts={item.translations} block />
  {:else if item.prompt}
    <p class="big" lang="de">{item.prompt.de}</p>
    <Tr texts={item.prompt} block />
    {#if item.kind === 'choice'}
      <ol type="a" lang="de">
        {#each item.options as option, i (i)}
          <li class:correct={reveal && i === item.answer}>{option}</li>
        {/each}
      </ol>
    {/if}
  {/if}

  <button aria-expanded={reveal} onclick={() => (reveal = !reveal)}>
    {reveal ? m.hide_answer() : m.show_answer()}
  </button>
  {#if reveal && item.kind === 'free_text' && item.model_answer}
    <p><span class="muted">{m.exercise_model_answer()}:</span> <strong lang="de">{item.model_answer}</strong></p>
  {/if}
</div>

<RelatedLinks title={m.related()} ids={item.items} {items} {unitId} />

<style>
  .big {
    font-size: 1.2rem;
    margin-top: 0;
  }
  .gap {
    border-bottom: 2px solid var(--text-muted);
    padding: 0 var(--space-1);
  }
  .gap.shown {
    color: var(--ok);
    font-weight: 600;
  }
  .correct {
    color: var(--ok);
    font-weight: 600;
  }
  .correct::after {
    content: ' ✓';
  }
</style>
