<!-- Author notes are written in the helper language (Markdown). -->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { renderMarkdown } from '#lib/markdown';

  let { notes }: { notes: string | undefined } = $props();
</script>

{#if notes}
  <h2>{m.notes()}</h2>
  <div class="card notes">{@html renderMarkdown(notes)}</div>
{/if}

<style>
  .notes :global(p) {
    margin: 0;
  }
  .notes :global(p + p) {
    margin-top: var(--space-2);
  }
</style>
