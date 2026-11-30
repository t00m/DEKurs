<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { m } from '#lib/paraglide/messages.js';
  import { renderInline, renderMarkdown } from '#lib/markdown';
  import { helperLang, helperText } from '#lib/content/i18n';
  import type { Item, Text } from '#lib/content/types';
  import { app } from '#lib/state.svelte';
  import { buildFormIndex } from '#lib/reading/gloss';
  import { glossify } from '#lib/reading/glossify';
  import { alignLines, textLines } from '#lib/reading/lines';
  import { speech } from '#lib/reading/speech.svelte';
  import AudioPlayer from './AudioPlayer.svelte';
  import RelatedLinks from './RelatedLinks.svelte';
  import GlossSheet from '../GlossSheet.svelte';
  import SpeakButton from '../SpeakButton.svelte';
  import Tr from '../Tr.svelte';
  import RolePlay from '../RolePlay.svelte';
  import { platform } from '#lib/platform';

  let { item, items, unitId }: { item: Text; items: Record<string, Item>; unitId: string } = $props();

  type Mode = 'off' | 'below' | 'lines';
  let mode = $state<Mode>('off');
  let current = $state(-1);
  let listening = $state(false);
  let picked = $state<Item | null>(null);
  let shownAnswers = $state<Record<number, boolean>>({});
  let container = $state<HTMLElement>();
  let rolePlay = $state(false);
  let hiddenSpeaker = $state<string | null>(null);

  const lines = $derived(textLines(item.body));
  const translation = $derived(helperText(item.translations, app.settings.helperLocale));
  const translationLang = $derived(helperLang(item.translations, app.settings.helperLocale));
  const aligned = $derived(alignLines(item.body, translation));
  const index = $derived(buildFormIndex(Object.values(items), item.glossary));
  const isDialogue = $derived(new Set(lines.map((l) => l.speaker).filter(Boolean)).size >= 2);

  // make known words tappable after every (re)render of the lines
  $effect(() => {
    void mode;
    const idx = index;
    void lines;
    void tick().then(() => {
      if (container) glossify(container, idx);
    });
  });

  function onclick(event: MouseEvent) {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button.gloss');
    const id = button?.dataset.item;
    if (id && items[id]) picked = items[id];
  }

  async function listen() {
    if (listening) {
      speech.stop();
      return;
    }
    listening = true;
    await speech.sequence(
      lines.map((l) => ({ text: l.spoken, speaker: l.speaker })),
      (i) => {
        current = i;
        container?.querySelector(`[data-line="${i}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    );
    listening = false;
    current = -1;
  }

  onDestroy(() => speech.stop());
</script>

<AudioPlayer path={item.audio} />

<div class="toolbar">
  {#if speech.available}
    <button class="primary listen" onclick={listen} aria-pressed={listening}>
      {listening ? `■ ${m.listen_stop()}` : `▶ ${m.listen_text()}`}
    </button>
  {/if}
  {#if platform.supportsRecording && isDialogue && !rolePlay}
    <button onclick={() => { speech.stop(); listening = false; rolePlay = true; }}>🎭 {m.roleplay()}</button>
  {/if}
  {#if translation}
    <div class="modes" role="radiogroup" aria-label={m.reading_translation()}>
      <span class="label muted">{m.reading_translation()}:</span>
      {#each [['off', m.reading_off()], ['below', m.reading_below()], ...(aligned ? [['lines', m.reading_lines()]] : [])] as [value, label] (value)}
        <button role="radio" aria-checked={mode === value} class:on={mode === value} onclick={() => (mode = value as Mode)}>{label}</button>
      {/each}
    </div>
  {/if}
</div>
<p class="hint muted">{m.reading_tap_hint()}</p>
{#if rolePlay}
  <RolePlay {lines} bind:current bind:hidden={hiddenSpeaker} onclose={() => (rolePlay = false)} />
{/if}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<article class="card text" lang="de" bind:this={container} {onclick}>
  {#each lines as line, i (i)}
    <div
      class="line"
      class:current={i === current}
      class:heading={line.heading}
      class:concealed={hiddenSpeaker !== null && line.speaker === hiddenSpeaker}
      data-line={i}
    >
      {#if line.heading}
        <h3 data-gloss>{@html renderInline(line.md)}</h3>
      {:else}
        <p data-gloss class:bullet={line.bullet}>
          {#if line.speaker}<strong class="speaker">{line.speaker}:</strong>{/if}
          <span class="say">{@html renderInline(line.md)}</span>
        </p>
      {/if}
      {#if mode === 'lines' && aligned}
        <p class="tl" lang={translationLang}>{@html renderInline(aligned[i][1].md)}</p>
      {/if}
    </div>
  {/each}
</article>

{#if mode === 'below' && translation}
  <div class="card prose translation" lang={translationLang}>{@html renderMarkdown(translation)}</div>
{/if}

{#if item.questions.length}
  <h2>{m.questions()}</h2>
  <ol class="questions">
    {#each item.questions as q, i (i)}
      <li>
        <span lang="de">{q.prompt.de}</span>
        <SpeakButton text={q.prompt.de} small />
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

{#if picked}
  <GlossSheet item={picked} {unitId} onclose={() => (picked = null)} />
{/if}

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
    margin: var(--space-4) 0 var(--space-1);
  }
  .modes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }
  .modes button {
    min-height: 2rem;
    padding: var(--space-1) var(--space-3);
    font-size: 0.9rem;
  }
  .modes button.on {
    background: var(--surface-2);
    border-color: var(--text-muted);
    font-weight: 600;
  }
  .label {
    font-size: 0.9rem;
  }
  .hint {
    font-size: 0.85rem;
    margin: 0 0 var(--space-2);
  }
  .text {
    line-height: 1.7;
  }
  .line {
    padding: 2px var(--space-2);
    margin: 0 calc(-1 * var(--space-2));
    border-radius: 6px;
    scroll-margin: 5rem;
  }
  /* role play: hide the learner's words, keep the speaker label */
  .line.concealed .say {
    filter: blur(5px);
  }
  .line.current {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .line p,
  .line h3 {
    margin: 0;
  }
  .line + .line:not(.heading) {
    margin-top: var(--space-1);
  }
  .line.heading {
    margin-top: var(--space-3);
  }
  .line h3 {
    font-size: 1rem;
  }
  .bullet::before {
    content: '• ';
    color: var(--text-muted);
  }
  .speaker {
    margin-right: 0.3em;
  }
  .tl {
    color: var(--text-muted);
    font-size: 0.92rem;
    margin: 0 0 var(--space-2) !important;
  }
  .text :global(button.gloss) {
    all: unset;
    cursor: pointer;
    text-decoration: underline dotted var(--text-muted);
    text-underline-offset: 0.2em;
    border-radius: 3px;
  }
  .text :global(button.gloss:hover),
  .text :global(button.gloss:focus-visible) {
    background: var(--surface-2);
    outline: 2px solid var(--focus);
  }
  .translation {
    color: var(--text-muted);
    margin-top: var(--space-3);
  }
  .prose :global(p) {
    margin: 0 0 var(--space-2);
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
