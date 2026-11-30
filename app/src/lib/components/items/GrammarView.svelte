<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { renderMarkdown } from '#lib/markdown';
  import type { Grammar, Item } from '#lib/content/types';
  import Examples from './Examples.svelte';
  import Notes from './Notes.svelte';
  import RelatedLinks from './RelatedLinks.svelte';
  import Tr from '../Tr.svelte';

  let { item, items, unitId }: { item: Grammar; items: Record<string, Item>; unitId: string } = $props();
</script>

{#if item.body}
  <!-- The explanation is written in the default helper language (English). -->
  <div class="prose" lang="en">{@html renderMarkdown(item.body)}</div>
{/if}

{#each item.tables as table, i (i)}
  {#if table.title}
    <h2><span lang="de">{table.title.de}</span></h2>
    <Tr texts={table.title} block />
  {/if}
  <div class="card table-wrap">
    <table lang="de">
      <thead>
        <tr>{#each table.columns as col, c (c)}<th>{col}</th>{/each}</tr>
      </thead>
      <tbody>
        {#each table.rows as row, r (r)}
          <tr>{#each row as cell, c (c)}<td class:first={c === 0}>{cell}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  </div>
{/each}

<Examples examples={item.examples} />
<RelatedLinks title={m.related()} ids={item.related} {items} {unitId} />
<Notes notes={item.notes} />

<style>
  .prose :global(p) {
    margin: var(--space-3) 0;
  }
  td.first {
    color: var(--text-muted);
  }
</style>
