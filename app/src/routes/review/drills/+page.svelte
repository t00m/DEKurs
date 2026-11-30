<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { review } from '#lib/review/review.svelte';
  import { nextDrill } from '#lib/drills/drills';
  import { formatWhen } from '#lib/review/format';
  import type { Grade } from '#lib/review/scheduler';
  import DrillCard from '#lib/components/DrillCard.svelte';

  const unitId = $derived(page.url.searchParams.get('unit') ?? undefined);
  const back = $derived(unitId ? `${resolve('/review')}?unit=${encodeURIComponent(unitId)}` : resolve('/review'));

  let now = $state(Date.now());
  let done = $state(0);
  let busy = $state(false);

  const queue = $derived(review.loaded ? review.drillQueue(now, unitId) : null);
  const current = $derived(queue ? nextDrill(queue) : undefined);

  onMount(() => void review.load());

  async function onresult(grade: Grade) {
    if (!current || busy) return;
    busy = true;
    try {
      await review.answer(current.id, grade, Date.now());
      done++;
      now = Date.now();
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>{m.drills_title()} – DEKurs</title></svelte:head>

<div class="session">
  <p class="top">
    {#if queue && current}
      <span class="muted small">{m.review_remaining({ due: queue.due.length, fresh: queue.fresh.length })}</span>
    {:else}
      <span></span>
    {/if}
    <a class="button small" href={back}>{m.review_end()}</a>
  </p>

  {#if !review.loaded}
    <p class="muted">{m.loading()}</p>
  {:else if current}
    {#key `${current.id}:${done}`}
      <DrillCard entry={current} {onresult} />
    {/key}
  {:else}
    <section class="card end" role="status">
      {#if done}
        <h2>{m.review_done_title()}</h2>
        <p>{m.drills_done({ count: done })}</p>
      {:else}
        <p>{m.drills_nothing()}</p>
      {/if}
      {#if review.newDrillsRemaining(now) === 0}<p class="muted small">{m.drills_new_limit()}</p>{/if}
      {#if queue?.nextDue}<p class="muted small">{m.review_next_due({ when: formatWhen(queue.nextDue, now, getLocale()) })}</p>{/if}
      <a class="button primary" href={back}>{m.drills_back()}</a>
    </section>
  {/if}
</div>

<style>
  .session {
    display: grid;
    gap: var(--space-3);
    margin-top: var(--space-3);
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 0;
  }
  .small {
    font-size: 0.9rem;
  }
  .button.small {
    min-height: 2rem;
    padding: var(--space-1) var(--space-3);
  }
  .end h2 {
    margin-top: 0;
  }
</style>
