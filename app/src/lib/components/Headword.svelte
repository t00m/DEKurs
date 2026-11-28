<!-- German headword; nouns show their article in its gender colour. -->
<script lang="ts">
  import type { Item } from '$lib/content/types';

  let { item }: { item: Item } = $props();
</script>

<span lang="de" class="hw">
  {#if item.type === 'noun'}
    <span class="art-{item.article}">{item.article}</span> {item.lemma}
  {:else if item.type === 'grammar' || item.type === 'text' || item.type === 'media'}
    {item.title.de}
  {:else}
    {item.headword}
  {/if}
</span>
