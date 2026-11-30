<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import type { Media } from '$lib/content/types';
  import { app } from '$lib/state.svelte';
  import Notes from './Notes.svelte';
  import Tr from '../Tr.svelte';

  let { item }: { item: Media } = $props();

  /** YouTube video id from the usual URL shapes. */
  function youtubeId(url: string): string | undefined {
    try {
      const u = new URL(url);
      if (u.hostname === 'youtu.be') return u.pathname.slice(1) || undefined;
      if (u.hostname.endsWith('youtube.com')) {
        return u.searchParams.get('v') ?? u.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1];
      }
    } catch {
      /* invalid URL: show the plain link */
    }
    return undefined;
  }

  function seconds(time: string): number {
    return time.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
  }

  const videoId = $derived(item.provider === 'youtube' ? youtubeId(item.url) : undefined);
  let start = $state(0);
  let audioEl = $state<HTMLAudioElement>();
  function jump(seg: { start: string }) {
    if (item.provider === 'audio' && audioEl) {
      audioEl.currentTime = seconds(seg.start);
      void audioEl.play();
    } else start = seconds(seg.start);
  }
  // Privacy-friendly embed domain; nothing is downloaded or stored.
  const embedUrl = $derived(
    videoId ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0${start ? `&start=${start}` : ''}` : undefined
  );
</script>

{#if item.provider === 'audio' && app.online}
  <!-- streamed from its source, not downloaded -->
  <audio class="external" controls preload="metadata" src={item.url} bind:this={audioEl}></audio>
{:else if embedUrl && app.online}
  <div class="video">
    <iframe
      src={embedUrl}
      title={item.meta.title ?? item.title.de}
      allow="encrypted-media; picture-in-picture"
      allowfullscreen
      loading="lazy"
      referrerpolicy="strict-origin-when-cross-origin"
    ></iframe>
  </div>
{:else}
  <a class="card link" href={item.url} target="_blank" rel="noopener noreferrer">
    {#if item.meta.thumbnail_url && app.online}
      <img src={item.meta.thumbnail_url} alt="" loading="lazy" />
    {/if}
    <span>
      <strong>{item.meta.title ?? item.title.de}</strong><br />
      <span class="muted small">{new URL(item.url).hostname}</span>
    </span>
  </a>
{/if}

{#if !app.online}
  <p class="muted">{m.media_offline()}</p>
{:else}
  <p><a class="button" href={item.url} target="_blank" rel="noopener noreferrer">{m.media_open()} ↗</a></p>
{/if}

{#if item.segments.length}
  <h2>{m.media_segments()}</h2>
  <ul class="segments">
    {#each item.segments as seg, i (i)}
      <li>
        {#if videoId || item.provider === 'audio'}
          <button onclick={() => jump(seg)}>{seg.start}{seg.end ? `–${seg.end}` : ''}</button>
        {:else}
          <span class="badge">{seg.start}{seg.end ? `–${seg.end}` : ''}</span>
        {/if}
        {#if seg.note}
          <span lang="de">{seg.note.de}</span>
          <Tr texts={seg.note} />
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<Notes notes={item.notes} />

<style>
  .external {
    width: 100%;
    margin: var(--space-4) 0;
  }
  .video {
    position: relative;
    aspect-ratio: 16 / 9;
    margin: var(--space-4) 0;
  }
  iframe {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: var(--radius);
  }
  .link {
    display: flex;
    gap: var(--space-3);
    align-items: center;
    text-decoration: none;
    margin: var(--space-4) 0;
  }
  .link img {
    width: 8rem;
    border-radius: calc(var(--radius) / 2);
  }
  .small {
    font-size: 0.9rem;
  }
  .segments {
    list-style: none;
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }
  .segments li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }
</style>
