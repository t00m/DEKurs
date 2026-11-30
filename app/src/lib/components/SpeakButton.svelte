<!-- Speaks German text with the device's voice; hidden when there is no German voice. -->
<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import { speech } from '$lib/reading/speech.svelte';

  let { text, rate, small = false }: { text: string; rate?: number; small?: boolean } = $props();

  let mine = $state(false);

  async function toggle(event: MouseEvent) {
    event.stopPropagation();
    if (mine && speech.speaking) {
      speech.stop();
      mine = false;
      return;
    }
    mine = true;
    await speech.say(text, rate);
    mine = false;
  }
</script>

{#if speech.available}
  <button
    type="button"
    class="speak"
    class:small
    class:active={mine && speech.speaking}
    onclick={toggle}
    aria-label={mine && speech.speaking ? m.listen_stop() : m.listen()}
    title={mine && speech.speaking ? m.listen_stop() : m.listen()}
  >
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      {#if mine && speech.speaking}
        <rect x="6" y="6" width="12" height="12" rx="1" />
      {:else}
        <path d="M11 5 6 9H3v6h3l5 4V5z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M18.5 5.5a9 9 0 0 1 0 13" />
      {/if}
    </svg>
  </button>
{/if}

<style>
  .speak {
    min-height: 2.2rem;
    min-width: 2.2rem;
    padding: 0;
    justify-content: center;
    border-radius: 999px;
    vertical-align: middle;
    color: var(--text-muted);
  }
  .speak.small {
    min-height: 1.8rem;
    min-width: 1.8rem;
  }
  .speak.small svg {
    width: 16px;
    height: 16px;
  }
  .speak.active {
    color: var(--accent);
    border-color: var(--accent);
  }
</style>
