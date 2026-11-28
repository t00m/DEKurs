<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import type { Word } from '$lib/content/types';
  import AudioPlayer from './AudioPlayer.svelte';
  import Examples from './Examples.svelte';
  import Notes from './Notes.svelte';

  let { item }: { item: Word } = $props();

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

<p><span class="badge">{posLabel[item.pos]?.() ?? item.pos}</span></p>

<AudioPlayer path={item.audio} />

{#if item.comparison}
  <h2>{m.word_comparison()}</h2>
  <p class="card" lang="de">{item.lemma} – {item.comparison.comparative} – {item.comparison.superlative}</p>
{/if}

<Examples examples={item.examples} />
<Notes notes={item.notes} />
