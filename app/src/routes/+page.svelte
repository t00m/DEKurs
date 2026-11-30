<script lang="ts">
  import { resolve } from '$app/paths';
  import { m } from '$lib/paraglide/messages.js';
  import { app } from '$lib/state.svelte';
  import Tr from '$lib/components/Tr.svelte';
  import UnitActions from '$lib/components/UnitActions.svelte';
  import { review } from '$lib/review/review.svelte';
  import { nextCard } from '$lib/review/queue';

  const manifest = $derived(app.manifest);
  const units = $derived(new Map(manifest?.units.map((u) => [u.id, u]) ?? []));

  // reload when units are downloaded or removed
  $effect(() => {
    void app.statuses;
    void review.load();
  });
  const queue = $derived(review.loaded ? review.queue(Date.now()) : null);
</script>

<svelte:head><title>DEKurs</title></svelte:head>

{#if manifest}
  <h1><span lang="de">{manifest.course.title.de}</span></h1>
  <Tr texts={manifest.course.title} block />

  {#if app.manifestOffline && app.online}
    <div class="notice" role="status">
      {m.status_stale()}
      <button onclick={() => app.refresh()}>{m.retry()}</button>
    </div>
  {/if}
  {#if app.error && !app.manifestOffline}
    <div class="notice error" role="alert">{m.error_details({ message: app.error })}</div>
  {/if}

  {#if queue && nextCard(queue)}
    <a class="card review-cta" href={resolve('/review')}>
      <span>
        <strong>{m.review_due({ count: queue.due.length })}</strong> · {m.review_new({ count: queue.fresh.length })}
      </span>
      <span class="button primary">{m.review_start()}</span>
    </a>
  {/if}

  <p class="muted">{m.course_intro()}</p>

  {#each manifest.course.levels as level (level.id)}
    <h2>{m.level({ level: level.id })}</h2>
    <ul class="units">
      {#each level.units as unitId (unitId)}
        {@const unit = units.get(unitId)}
        {#if unit}
          <li class="card">
            <a class="title" href={resolve('/unit/[unit]', { unit: unit.id })}>
              <span lang="de">{unit.title.de}</span>
            </a>
            <Tr texts={unit.title} block />
            <p class="muted small">
              {m.unit_items({ count: unit.items })}
              {#if review.loaded && app.statuses[unit.id] && app.statuses[unit.id] !== 'missing'}
                {@const p = review.progress(unit.id)}
                {#if p.total}· {m.unit_progress({ started: p.started, total: p.total })}{/if}
              {/if}
            </p>
            <UnitActions unitId={unit.id} showOpen />
          </li>
        {/if}
      {/each}
    </ul>
  {/each}
{:else if app.loading || !app.ready}
  <p class="muted" role="status">{m.loading()}</p>
{:else}
  <div class="notice error" role="alert">
    <p>{m.error_no_content()}</p>
    {#if app.error}<p class="muted small">{m.error_details({ message: app.error })}</p>{/if}
    <p>
      <button onclick={() => app.refresh()}>{m.retry()}</button>
      <a class="button" href={resolve('/settings')}>{m.nav_settings()}</a>
    </p>
  </div>
{/if}

<style>
  h1 {
    margin-bottom: 0;
  }
  .review-cta {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-3);
    text-decoration: none;
    margin: var(--space-4) 0;
    border-color: var(--accent);
  }
  .units {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--space-3);
  }
  .title {
    font-size: 1.15rem;
    font-weight: 600;
    text-decoration: none;
  }
  .card :global(.tr) {
    margin: 0;
  }
  .small {
    font-size: 0.9rem;
    margin: var(--space-2) 0 var(--space-3);
  }
  .notice button,
  .notice .button {
    margin-top: var(--space-2);
  }
</style>
