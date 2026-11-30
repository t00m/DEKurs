<script lang="ts">
  import { resolve } from '$app/paths';
  import type { Item } from '#lib/content/types';
  import Headword from './Headword.svelte';
  import Tr from './Tr.svelte';

  let { item, unitId }: { item: Item; unitId: string } = $props();

  const translations = $derived(
    item.type === 'grammar' || item.type === 'text' || item.type === 'media'
      ? item.title
      : item.type === 'exercise'
        ? (item.prompt ?? item.translations)
        : item.translations
  );
</script>

<li>
  <a href={resolve('/unit/[unit]/item/[id]', { unit: unitId, id: item.id })}>
    <Headword {item} />
    <Tr texts={translations} />
  </a>
</li>

<style>
  li {
    border-bottom: 1px solid var(--border);
  }
  a {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 var(--space-3);
    padding: var(--space-3) var(--space-2);
    text-decoration: none;
  }
  a:hover {
    background: var(--surface-2);
  }
  a :global(.tr) {
    font-size: 0.95rem;
  }
</style>
