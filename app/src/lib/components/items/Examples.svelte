<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { Example } from '#lib/content/types';
  import Tr from '../Tr.svelte';
  import SpeakButton from '../SpeakButton.svelte';

  let { examples }: { examples: Example[] } = $props();
</script>

{#if examples.length}
  <h2>{m.examples()}</h2>
  <ul>
    {#each examples as ex, i (i)}
      <li>
        <span lang="de">{ex.de}</span> <SpeakButton text={ex.de} small />
        <Tr texts={ex} block />
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--space-3);
  }
  li {
    border-left: 3px solid var(--border);
    padding-left: var(--space-3);
  }
  li :global(p.tr) {
    margin: 0;
  }
</style>
