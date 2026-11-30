<!-- Bottom sheet with the meaning of a tapped word. -->
<script lang="ts">
  import { resolve } from '$app/paths';
  import { m } from '$lib/paraglide/messages.js';
  import type { Item } from '$lib/content/types';
  import Headword from './Headword.svelte';
  import SpeakButton from './SpeakButton.svelte';
  import Tr from './Tr.svelte';

  let { item, unitId, onclose }: { item: Item; unitId: string; onclose: () => void } = $props();

  let sheet = $state<HTMLElement>();
  $effect(() => {
    sheet?.focus();
  });

  const spoken = $derived(item.type === 'noun' ? `${item.article} ${item.lemma}` : item.headword);
  const posLabel: Record<string, () => string> = {
    adjective: m.pos_adjective,
    adverb: m.pos_adverb,
    preposition: m.pos_preposition,
    conjunction: m.pos_conjunction,
    pronoun: m.pos_pronoun,
    particle: m.pos_particle,
    numeral: m.pos_numeral,
    interjection: m.pos_interjection,
    phrase: m.pos_phrase
  };
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="backdrop" role="presentation" onclick={onclose}></div>
<div class="sheet card" role="dialog" aria-modal="true" aria-label={item.headword} tabindex="-1" bind:this={sheet}>
  <p class="head">
    <span class="hw"><Headword {item} /></span>
    <SpeakButton text={spoken} />
  </p>
  {#if item.type === 'noun' || item.type === 'verb' || item.type === 'word'}
    <p class="meaning"><Tr texts={item.translations} /></p>
    <p class="details muted" lang="de">
      {#if item.type === 'noun'}
        {#if item.plural}<span class="art-die">die</span> {item.plural}{/if}
      {:else if item.type === 'verb'}
        er {item.present.er} · {item.praeteritum} · {item.auxiliary === 'sein' ? 'ist' : 'hat'} {item.partizip2}
      {:else}
        <span lang="">{posLabel[item.pos]?.() ?? item.pos}</span>
      {/if}
    </p>
  {/if}
  <p class="row">
    <a class="button" href={resolve('/unit/[unit]/item/[id]', { unit: unitId, id: item.id })}>{m.gloss_open()}</a>
    <button class="button" onclick={onclose}>{m.gloss_close()}</button>
  </p>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.25);
    z-index: 30;
  }
  .sheet {
    position: fixed;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    width: min(100%, var(--max-width));
    z-index: 31;
    border-radius: var(--radius) var(--radius) 0 0;
    padding: var(--space-4) var(--space-4) calc(var(--space-4) + env(safe-area-inset-bottom));
    box-shadow: 0 -4px 20px rgb(0 0 0 / 0.15);
    outline: none;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin: 0;
  }
  .hw {
    font-size: 1.5rem;
  }
  .meaning {
    font-size: 1.15rem;
    margin: var(--space-2) 0 var(--space-1);
  }
  .meaning :global(.tr) {
    color: var(--text);
  }
  .details {
    margin: 0 0 var(--space-3);
  }
  .row {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
    margin: 0;
  }
</style>
