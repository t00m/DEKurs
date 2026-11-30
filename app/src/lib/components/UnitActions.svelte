<!-- Download / update / remove buttons and status of one unit. -->
<script lang="ts">
  import { resolve } from '$app/paths';
  import { m } from '#lib/paraglide/messages.js';
  import { app } from '#lib/state.svelte';

  let { unitId, showOpen = false }: { unitId: string; showOpen?: boolean } = $props();

  const status = $derived(app.statuses[unitId] ?? 'missing');
  const progress = $derived(app.progress[unitId]);
  const canFetch = $derived(app.online && !app.manifestOffline);
</script>

<div class="actions">
  {#if progress}
    <span class="badge" role="status">{m.downloading({ done: progress.done, total: progress.total })}</span>
  {:else if status === 'current'}
    <span class="badge ok">✓ {m.unit_current()}</span>
  {:else if status === 'outdated'}
    <span class="badge warn">{m.unit_outdated()}</span>
  {:else}
    <span class="badge">{m.unit_missing()}</span>
  {/if}

  <span class="buttons">
    {#if status === 'missing'}
      <button class="primary" disabled={!!progress || !canFetch} onclick={() => app.download(unitId)}>
        {m.action_download()}
      </button>
    {:else}
      {#if status === 'outdated'}
        <button class="primary" disabled={!!progress || !canFetch} onclick={() => app.download(unitId)}>
          {m.action_update()}
        </button>
      {/if}
      {#if showOpen}
        <a class="button" href={resolve('/unit/[unit]', { unit: unitId })}>{m.action_open()}</a>
      {:else}
        <button class="danger" disabled={!!progress} onclick={() => app.remove(unitId)}>{m.action_remove()}</button>
      {/if}
    {/if}
  </span>
</div>

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .buttons {
    display: flex;
    gap: var(--space-2);
  }
</style>
