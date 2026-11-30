<script lang="ts">
  import { onMount } from 'svelte';
  import { m } from '$lib/paraglide/messages.js';
  import { getLocale, locales, setLocale } from '$lib/paraglide/runtime.js';
  import { db } from '$lib/content/db';
  import { DEFAULT_HELPER, HELPER_NAMES } from '$lib/content/i18n';
  import { clearContent, storageInfo, type StorageInfo } from '$lib/content/sync';
  import { platform } from '$lib/platform';
  import { app, DEFAULT_CONTENT_URL } from '$lib/state.svelte';
  import { review } from '$lib/review/review.svelte';
  import { RATES, speech } from '$lib/reading/speech.svelte';

  // Language names are written in their own language and not translated.
  const UI_NAMES: Record<string, string> = { en: 'English', de: 'Deutsch' };

  let contentUrl = $state(app.settings.contentUrl);
  let saved = $state(false);
  let info = $state<StorageInfo | null>(null);

  const helperLocales = $derived(
    [...new Set([DEFAULT_HELPER, ...(app.manifest?.course.helper_locales ?? [])])].filter((l) => l !== 'de')
  );

  async function refreshInfo() {
    info = await storageInfo(db());
  }

  onMount(() => {
    void refreshInfo();
  });

  $effect(() => {
    // keep the field in sync once settings have been loaded from storage
    if (app.ready) contentUrl = app.settings.contentUrl;
  });

  async function saveSource(event: SubmitEvent) {
    event.preventDefault();
    await app.saveSettings({ contentUrl: contentUrl.trim() });
    saved = true;
    setTimeout(() => (saved = false), 2000);
  }

  async function clearAll() {
    if (!confirm(m.settings_clear_confirm())) return;
    await clearContent(db());
    await app.refresh();
    await refreshInfo();
  }

  function formatBytes(bytes: number): string {
    const fmt = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 });
    if (bytes < 1024 * 1024) return `${fmt.format(bytes / 1024)} KB`;
    return `${fmt.format(bytes / 1024 / 1024)} MB`;
  }
</script>

<svelte:head><title>{m.settings_title()} – DEKurs</title></svelte:head>

<h1>{m.settings_title()}</h1>

<section class="card">
  <label for="ui-lang">{m.settings_ui_language()}</label>
  <p class="hint muted">{m.settings_ui_language_hint()}</p>
  <select id="ui-lang" value={getLocale()} onchange={(e) => setLocale(e.currentTarget.value as (typeof locales)[number])}>
    {#each locales as locale (locale)}
      <option value={locale} lang={locale}>{UI_NAMES[locale] ?? locale}</option>
    {/each}
  </select>
</section>

<section class="card">
  <label for="helper-lang">{m.settings_helper_language()}</label>
  <p class="hint muted">{m.settings_helper_language_hint()}</p>
  <select
    id="helper-lang"
    value={app.settings.helperLocale}
    onchange={(e) => app.saveSettings({ helperLocale: e.currentTarget.value })}
  >
    {#each helperLocales as locale (locale)}
      <option value={locale} lang={locale}>{HELPER_NAMES[locale] ?? locale}</option>
    {/each}
  </select>
</section>

<section class="card">
  <h2>{m.settings_review()}</h2>
  <label for="new-per-day">{m.settings_new_per_day()}</label>
  <p class="hint muted">{m.settings_new_per_day_hint()}</p>
  <input
    id="new-per-day"
    type="number"
    min="0"
    max="100"
    inputmode="numeric"
    value={app.settings.newPerDay}
    onchange={(e) => {
      const n = Math.max(0, Math.min(100, Math.round(Number(e.currentTarget.value) || 0)));
      void app.saveSettings({ newPerDay: n });
    }}
  />
  <label for="new-drills" class="spaced">{m.settings_new_drills()}</label>
  <p class="hint muted">{m.settings_new_drills_hint()}</p>
  <input
    id="new-drills"
    type="number"
    min="0"
    max="100"
    inputmode="numeric"
    value={app.settings.newDrillsPerDay}
    onchange={(e) => {
      const n = Math.max(0, Math.min(100, Math.round(Number(e.currentTarget.value) || 0)));
      void app.saveSettings({ newDrillsPerDay: n });
    }}
  />
  <label for="retention" class="spaced">{m.settings_retention()}</label>
  <p class="hint muted">{m.settings_retention_hint()}</p>
  <select
    id="retention"
    value={String(app.settings.retention)}
    onchange={async (e) => {
      await app.saveSettings({ retention: Number(e.currentTarget.value) });
      await review.rebuild(); // reschedule every card from the review log
    }}
  >
    {#each [0.8, 0.85, 0.9, 0.95] as r (r)}
      <option value={String(r)}>{Math.round(r * 100)} %</option>
    {/each}
  </select>
</section>

<section class="card">
  <h2>{m.settings_listening()}</h2>
  {#if speech.available}
    <label for="voice">{m.settings_voice()}</label>
    <select id="voice" value={app.settings.ttsVoice} onchange={(e) => app.saveSettings({ ttsVoice: e.currentTarget.value })}>
      <option value="">{m.settings_voice_auto()}</option>
      {#each speech.voices as v (v.voiceURI)}
        <option value={v.voiceURI}>{v.name} ({v.lang})</option>
      {/each}
    </select>
    <label for="rate" class="spaced">{m.settings_rate()}</label>
    <select id="rate" value={String(app.settings.ttsRate)} onchange={(e) => app.saveSettings({ ttsRate: Number(e.currentTarget.value) })}>
      {#each RATES as r (r)}
        <option value={String(r)}>{r === 0.7 ? m.rate_slow() : r === 0.85 ? m.rate_medium() : m.rate_normal()}</option>
      {/each}
    </select>
    <p class="row"><button onclick={() => speech.say('Guten Tag! Wie geht es Ihnen?')}>▶ {m.settings_test_voice()}</button></p>
  {:else}
    <p class="hint muted">{m.settings_voice_none()}</p>
  {/if}
</section>

<section class="card">
  <form onsubmit={saveSource}>
    <label for="source">{m.settings_content_url()}</label>
    <p class="hint muted">{m.settings_content_url_hint({ url: DEFAULT_CONTENT_URL })}</p>
    <input id="source" type="url" inputmode="url" placeholder={DEFAULT_CONTENT_URL} bind:value={contentUrl} />
    <p class="row">
      <button class="primary" type="submit">{m.settings_save()}</button>
      {#if saved}<span class="badge ok" role="status">✓ {m.settings_saved()}</span>{/if}
    </p>
  </form>
</section>

<section class="card">
  <h2>{m.settings_storage()}</h2>
  {#if info}
    <p>
      {m.storage_units({ count: info.units })} · {m.storage_media({ count: info.mediaFiles })}
      {#if info.mediaBytes}({formatBytes(info.mediaBytes)}){/if}
    </p>
  {/if}
  {#if app.persisted === true}
    <p class="hint ok">✓ {m.storage_persistent()}</p>
  {:else if app.persisted === false}
    <p class="hint muted">{m.storage_not_persistent()}</p>
  {/if}
  <button class="danger" disabled={!info?.units} onclick={clearAll}>{m.settings_clear()}</button>
</section>

<section class="card">
  <h2>{m.settings_about()}</h2>
  <p class="muted">
    {m.about_content_version({ version: app.manifest?.content_version ?? m.about_none() })}<br />
    {m.about_platform({ platform: platform.kind })}
  </p>
</section>

<style>
  section {
    margin: var(--space-4) 0;
  }
  section h2 {
    margin-top: 0;
  }
  label {
    font-weight: 600;
  }
  label.spaced {
    display: block;
    margin-top: var(--space-4);
  }
  .hint {
    margin: var(--space-1) 0 var(--space-2);
    font-size: 0.9rem;
  }
  .ok {
    color: var(--ok);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin-bottom: 0;
  }
</style>
