<!--
  Say a German sentence: listen to the model, record yourself, compare both,
  optionally check with speech recognition, then grade yourself.
  Recordings stay in memory and are discarded when the card is left.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { m } from '#lib/paraglide/messages.js';
  import type { Example } from '#lib/content/types';
  import { speech } from '#lib/reading/speech.svelte';
  import { playUrl, Recorder, type Recording } from '#lib/speaking/recorder.svelte';
  import { recognitionSupported, recognize } from '#lib/speaking/recognition';
  import type { Grade, StoredCard } from '#lib/review/scheduler';
  import { compareWords, suggestedRating, type Comparison } from '#lib/writing/compare';
  import { app } from '#lib/state.svelte';
  import GradeButtons from './GradeButtons.svelte';
  import Tr from './Tr.svelte';
  import WordDiff from './WordDiff.svelte';

  let {
    sentence,
    example,
    card,
    onresult
  }: { sentence: string; example?: Example; card: StoredCard | undefined; onresult: (g: Grade) => void } = $props();

  const recorder = new Recorder();
  let recording = $state<Recording | null>(null);
  let heard = $state<Comparison | null>(null);
  let listening = $state(false);
  let recognitionError = $state(false);
  let stopRecognition: (() => void) | undefined;

  const canRecognize = $derived(app.settings.recognition && recognitionSupported() && app.online);
  const suggested = $derived<Grade | undefined>(heard ? suggestedRating(heard) : undefined);

  async function toggleRecord() {
    if (recorder.state === 'recording') {
      recording = (await recorder.stop()) ?? recording;
    } else {
      await recorder.start();
    }
  }

  async function check() {
    if (listening) {
      stopRecognition?.();
      return;
    }
    recognitionError = false;
    listening = true;
    const r = recognize();
    stopRecognition = r.stop;
    try {
      heard = compareWords(await r.result, sentence);
    } catch {
      recognitionError = true;
    } finally {
      listening = false;
    }
  }

  onDestroy(() => {
    recorder.dispose();
    stopRecognition?.();
  });
</script>

<p class="sentence" lang="de">{sentence}</p>
{#if example}<Tr texts={example} block />{/if}

<div class="controls">
  {#if speech.available}
    <button type="button" onclick={() => speech.say(sentence)}>▶ {m.speak_model()}</button>
  {/if}
  <button
    type="button"
    class="record"
    class:on={recorder.state === 'recording'}
    onclick={toggleRecord}
    aria-pressed={recorder.state === 'recording'}
  >
    {#if recorder.state === 'recording'}■ {m.speak_stop()} ({recorder.seconds}s){:else}● {recording ? m.speak_record_again() : m.speak_record()}{/if}
  </button>
  {#if recording}
    <button type="button" onclick={() => playUrl(recording!.url)}>▶ {m.speak_mine()}</button>
    {#if speech.available}
      <button
        type="button"
        onclick={async () => {
          await playUrl(recording!.url);
          await speech.say(sentence);
        }}>⇄ {m.speak_compare()}</button>
    {/if}
  {/if}
</div>

{#if recorder.state === 'denied'}
  <p class="notice error" role="alert">{m.speak_denied()}</p>
{:else if recorder.state === 'error'}
  <p class="notice error" role="alert">{m.speak_error()}</p>
{/if}

{#if canRecognize}
  <p class="row">
    <button type="button" onclick={check} aria-pressed={listening}>
      {listening ? `■ ${m.speak_listening()}` : `🎤 ${m.speak_check()}`}
    </button>
  </p>
  {#if recognitionError}<p class="muted small">{m.speak_check_failed()}</p>{/if}
  {#if heard}<WordDiff comparison={heard} label={m.speak_heard()} />{/if}
{/if}

<p class="muted small privacy">{m.speak_privacy()}</p>

<!-- always available: saying it aloud without recording, or a blocked microphone, must not block the card -->
<GradeButtons {card} {onresult} {suggested} />

<style>
  .sentence {
    font-size: 1.3rem;
    margin: var(--space-2) 0;
  }
  .controls,
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2);
    margin: var(--space-3) 0;
  }
  .record.on {
    border-color: var(--danger);
    color: var(--danger);
    font-weight: 600;
  }
  .small {
    font-size: 0.85rem;
  }
  .privacy {
    margin: var(--space-2) 0;
  }
</style>
