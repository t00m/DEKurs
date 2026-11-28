<script lang="ts">
  import { useMediaUrl } from '$lib/media.svelte';

  let { path }: { path: string | undefined } = $props();
  const media = useMediaUrl(() => path);
</script>

{#if media.url}
  <audio controls preload="none" src={media.url}></audio>
{/if}

<style>
  audio {
    width: 100%;
    margin-top: var(--space-3);
  }
</style>
