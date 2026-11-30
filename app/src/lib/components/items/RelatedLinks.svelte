<!-- Links to other items of the same unit (glossary, related, …). -->
<script lang="ts">
  import { resolve } from '$app/paths';
  import type { Item } from '#lib/content/types';
  import Headword from '../Headword.svelte';

  let { title, ids, items, unitId }: { title: string; ids: string[]; items: Record<string, Item>; unitId: string } =
    $props();

  const linked = $derived(ids.map((id) => items[id]).filter(Boolean));
</script>

{#if linked.length}
  <h2>{title}</h2>
  <ul>
    {#each linked as item (item.id)}
      <li><a class="badge" href={resolve('/unit/[unit]/item/[id]', { unit: unitId, id: item.id })}><Headword {item} /></a></li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  a.badge {
    font-size: 0.95rem;
    color: var(--text);
    text-decoration: none;
    border: 1px solid var(--border);
    padding: 0.25rem 0.7rem;
  }
</style>
