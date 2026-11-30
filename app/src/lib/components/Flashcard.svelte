<!-- One flashcard. Front: the question; back (revealed): answer + grammar details. -->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { QueueEntry } from '#lib/review/queue';
  import Headword from './Headword.svelte';
  import Tr from './Tr.svelte';
  import AudioPlayer from './items/AudioPlayer.svelte';
  import SpeakButton from './SpeakButton.svelte';

  let { entry, revealed }: { entry: QueueEntry; revealed: boolean } = $props();

  const item = $derived(entry.item);
  const recognize = $derived(entry.direction === 'recognize');
  const hint = $derived(
    recognize ? m.card_recognize_hint() : item.type === 'noun' ? m.card_produce_hint_noun() : m.card_produce_hint()
  );
  const example = $derived(item.examples[0]);
  const german = $derived(item.type === 'noun' ? `${item.article} ${item.lemma}` : item.headword);
  const perfekt = $derived(
    item.type === 'verb' ? `${item.auxiliary === 'sein' ? 'ist' : 'hat'} ${item.partizip2}` : ''
  );
</script>

<article class="card flashcard" aria-live="polite">
  <p class="hint muted">
    {hint}
    {#if !entry.card}<span class="badge new">{m.card_new()}</span>{/if}
  </p>

  <div class="question">
    {#if recognize}
      <p class="big"><Headword {item} /> {#if !item.audio}<SpeakButton text={german} />{/if}</p>
    {:else}
      <p class="big"><Tr texts={item.translations} /></p>
    {/if}
  </div>

  {#if revealed}
    <hr />
    <div class="answer">
      {#if recognize}
        <p class="big"><Tr texts={item.translations} /></p>
      {:else}
        <p class="big"><Headword {item} /> {#if !item.audio}<SpeakButton text={german} />{/if}</p>
      {/if}

      <p class="details" lang="de">
        {#if item.type === 'noun'}
          {#if item.plural}<span class="art-die">die</span> {item.plural}{:else}<span class="muted" lang="">–</span>{/if}
        {:else if item.type === 'verb'}
          er {item.present.er} · {item.praeteritum} · {perfekt}
        {/if}
      </p>

      {#if example}
        <blockquote>
          <span lang="de">{example.de}</span> <SpeakButton text={example.de} small />
          <Tr texts={example} block />
        </blockquote>
      {/if}
      <AudioPlayer path={item.audio} />
    </div>
  {/if}
</article>

<style>
  .flashcard {
    min-height: 16rem;
    display: flex;
    flex-direction: column;
    text-align: center;
    padding: var(--space-5) var(--space-4);
  }
  .hint {
    margin: 0;
    font-size: 0.9rem;
    display: flex;
    justify-content: center;
    gap: var(--space-2);
    align-items: center;
  }
  .badge.new {
    color: var(--accent);
  }
  .question {
    flex: 1;
    display: grid;
    place-items: center;
  }
  .big {
    font-size: 1.7rem;
    line-height: 1.3;
    margin: var(--space-4) 0;
  }
  .big :global(.tr) {
    color: var(--text);
  }
  hr {
    width: 100%;
    border: 0;
    border-top: 1px dashed var(--border);
    margin: var(--space-2) 0;
  }
  .answer .big {
    margin: var(--space-3) 0 var(--space-2);
  }
  .details {
    margin: 0 0 var(--space-3);
    color: var(--text-muted);
  }
  blockquote {
    margin: var(--space-3) 0 0;
    padding: var(--space-2) var(--space-3);
    border-left: 3px solid var(--border);
    text-align: left;
  }
  blockquote :global(p.tr) {
    margin: 0;
  }
</style>
