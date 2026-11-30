<!-- Helper-language text shown next to German (falls back to English). -->
<script lang="ts">
  import { helperLang, helperText } from '#lib/content/i18n';
  import { app } from '#lib/state.svelte';
  import type { Translations } from '#lib/content/types';

  let { texts, block = false }: { texts: Translations | undefined; block?: boolean } = $props();

  const text = $derived(helperText(texts, app.settings.helperLocale));
  const lang = $derived(helperLang(texts, app.settings.helperLocale));
</script>

{#if text}
  {#if block}
    <p class="tr" {lang}>{text}</p>
  {:else}
    <span class="tr" {lang}>{text}</span>
  {/if}
{/if}
