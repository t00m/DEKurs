<!--
  Role play for dialogues: the learner picks a role; the app speaks the other
  roles (device voice) and records the learner's lines. At the end the whole
  conversation can be played with the learner's own voice. Recordings stay in
  memory only.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { m } from '$lib/paraglide/messages.js';
  import type { TextLine } from '$lib/reading/lines';
  import { speech } from '$lib/reading/speech.svelte';
  import { playUrl, Recorder, type Recording } from '$lib/speaking/recorder.svelte';

  let {
    lines,
    current = $bindable(-1),
    hidden = $bindable<string | null>(null),
    onclose
  }: { lines: TextLine[]; current?: number; hidden?: string | null; onclose: () => void } = $props();

  const speakers = $derived([...new Set(lines.map((l) => l.speaker).filter((s): s is string => !!s))]);
  let role = $state<string | null>(null);
  let phase = $state<'choose' | 'running' | 'done'>('choose');
  let waiting = $state(false); // learner's turn (recording or reading)
  let showMine = $state(true);
  let recordings = $state<Record<number, Recording>>({});
  let next: (() => void) | undefined;
  let cancelled = false;
  const recorder = new Recorder();

  $effect(() => {
    hidden = phase === 'running' && !showMine ? role : null;
  });

  function voiceOf(speaker?: string): number {
    const others = speakers.filter((s) => s !== role);
    return Math.max(0, others.indexOf(speaker ?? ''));
  }

  function waitNext(): Promise<void> {
    return new Promise((resolve) => (next = resolve));
  }

  async function run(chosen: string) {
    role = chosen;
    phase = 'running';
    cancelled = false;
    recordings = {};
    for (let i = 0; i < lines.length && !cancelled; i++) {
      const line = lines[i];
      current = i;
      if (line.speaker === chosen) {
        waiting = true;
        const recordingStarted = await recorder.start();
        await waitNext();
        waiting = false;
        if (recordingStarted) {
          const rec = await recorder.stop();
          if (rec) recordings = { ...recordings, [i]: rec };
        }
      } else if (speech.available && line.spoken) {
        await speech.sayAs(line.spoken, voiceOf(line.speaker));
      } else {
        waiting = true;
        await waitNext();
        waiting = false;
      }
    }
    current = -1;
    if (!cancelled) phase = 'done';
  }

  async function playConversation() {
    cancelled = false;
    for (let i = 0; i < lines.length && !cancelled; i++) {
      current = i;
      const rec = recordings[i];
      if (rec) await playUrl(rec.url);
      else if (speech.available && lines[i].speaker !== role && lines[i].spoken) await speech.sayAs(lines[i].spoken, voiceOf(lines[i].speaker));
    }
    current = -1;
  }

  function stop() {
    cancelled = true;
    speech.stop();
    next?.();
    current = -1;
    phase = 'choose';
    role = null;
    onclose();
  }

  onDestroy(() => {
    cancelled = true;
    next?.();
    recorder.dispose();
    hidden = null;
  });
</script>

<section class="card roleplay" aria-live="polite">
  {#if phase === 'choose'}
    <p class="muted small">{m.roleplay_hint()}</p>
    <p class="row">
      <span>{m.roleplay_choose()}</span>
      {#each speakers as s (s)}
        <button class="primary" onclick={() => run(s)} lang="de">{s}</button>
      {/each}
      <button onclick={stop}>{m.gloss_close()}</button>
    </p>
  {:else if phase === 'running'}
    <p class="row">
      {#if waiting}
        <strong>{m.roleplay_your_turn()}</strong>
        {#if recorder.state === 'recording'}<span class="rec">● {recorder.seconds}s</span>{/if}
        <button class="primary" onclick={() => next?.()}>{m.roleplay_next()}</button>
      {:else}
        <span class="muted">…</span>
      {/if}
    </p>
    {#if recorder.state === 'denied'}<p class="notice error">{m.speak_denied()}</p>{/if}
    <p class="row">
      <label class="check"><input type="checkbox" bind:checked={showMine} /> {m.roleplay_show_mine()}</label>
      <button onclick={stop}>{m.roleplay_stop()}</button>
    </p>
  {:else}
    <p><strong>{m.roleplay_done()}</strong></p>
    <p class="row">
      <button class="primary" onclick={playConversation}>▶ {m.roleplay_play()}</button>
      <button onclick={() => role && run(role)}>{m.roleplay_again()}</button>
      <button onclick={stop}>{m.roleplay_stop()}</button>
    </p>
  {/if}
  <p class="muted small">{m.speak_privacy()}</p>
</section>

<style>
  .roleplay {
    margin: var(--space-3) 0;
    border-color: var(--accent);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: var(--space-2) 0;
  }
  .small {
    font-size: 0.85rem;
    margin: 0;
  }
  .rec {
    color: var(--danger);
    font-weight: 600;
  }
  .check {
    display: inline-flex;
    gap: var(--space-1);
    align-items: center;
    font-weight: 400;
  }
  .check input {
    width: auto;
    min-height: 0;
  }
</style>
