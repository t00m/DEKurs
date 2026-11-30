<script lang="ts">
  import { onMount } from 'svelte';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale, locales, setLocale } from '#lib/paraglide/runtime.js';
  import { db } from '#lib/content/db';
  import { DEFAULT_HELPER, HELPER_NAMES } from '#lib/content/i18n';
  import { clearContent, storageInfo, type StorageInfo } from '#lib/content/sync';
  import { platform } from '#lib/platform';
  import { app, DEFAULT_CONTENT_URL } from '#lib/state.svelte';
  import { review } from '#lib/review/review.svelte';
  import { RATES, speech } from '#lib/reading/speech.svelte';
  import { sync, type SyncErrorCode } from '#lib/sync/sync.svelte';
  import { exportProgress, importProgress } from '#lib/sync/backup';
  import { formatAgo } from '#lib/review/format';
  import { recognitionSupported } from '#lib/speaking/recognition';

  let repoInput = $state('');
  let tokenInput = $state('');
  let backupMessage = $state<string | null>(null);

  const syncErrors: Record<SyncErrorCode, () => string> = {
    auth: m.sync_err_auth,
    forbidden: m.sync_err_forbidden,
    'not-found': m.sync_err_not_found,
    'public-repo': m.sync_err_public,
    network: m.sync_err_network,
    conflict: m.sync_err_other,
    http: m.sync_err_other,
    other: m.sync_err_other
  };
  const syncError = $derived(
    sync.error ? (sync.error.message === 'repo' ? m.sync_bad_repo() : syncErrors[sync.error.code]()) : null
  );

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    if (await sync.connect(repoInput, tokenInput)) tokenInput = '';
  }

  async function saveBackup() {
    const { name, text } = await exportProgress(db());
    const url = URL.createObjectURL(new Blob([text], { type: 'application/x-ndjson' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function loadBackup(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const added = await importProgress(db(), await file.text(), { retention: app.settings.retention });
      await review.load();
      backupMessage = m.backup_imported({ count: added });
    } catch {
      backupMessage = m.backup_invalid();
    }
  }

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
  <h2>{m.settings_speaking()}</h2>
  {#if recognitionSupported()}
    <label class="check">
      <input
        type="checkbox"
        checked={app.settings.recognition}
        onchange={(e) => app.saveSettings({ recognition: e.currentTarget.checked })}
      />
      {m.settings_recognition()}
    </label>
    <p class="hint muted">{m.settings_recognition_hint()}</p>
  {:else}
    <p class="hint muted">{m.settings_recognition_unavailable()}</p>
  {/if}
  <p class="hint muted">{m.speak_privacy()}</p>
</section>

<section class="card" id="sync">
  <h2>{m.sync_title()}</h2>
  <p class="hint muted">{m.sync_intro()}</p>
  {#if sync.configured && sync.repo}
    <p><strong>✓ {m.sync_connected({ repo: `${sync.repo.owner}/${sync.repo.name}` })}</strong></p>
    <p class="hint muted">
      {#if sync.last}
        {m.sync_last({ when: formatAgo(sync.last.at, Date.now(), getLocale()) })} ·
        {m.sync_received({ count: sync.last.imported })} · {m.sync_sent({ count: sync.last.uploaded })} ·
        {m.sync_devices({ count: sync.last.devices })}
      {:else}
        {m.sync_never()}
      {/if}
    </p>
    <p class="hint muted">{m.sync_auto()}</p>
    <p class="row">
      <button class="primary" disabled={sync.running || !app.online} onclick={() => sync.run()}>
        {sync.running ? m.sync_running() : m.sync_now()}
      </button>
      <button class="danger" onclick={() => sync.disconnect()}>{m.sync_disconnect()}</button>
    </p>
  {:else}
    <ol class="steps">
      <li>{m.sync_step1()} <a href="https://github.com/new" target="_blank" rel="noopener noreferrer">{m.sync_new_repo()} ↗</a></li>
      <li>{m.sync_step2()} <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">{m.sync_new_token()} ↗</a></li>
      <li>{m.sync_step3()}</li>
    </ol>
    <form onsubmit={connect}>
      <label for="sync-repo">{m.sync_repo()}</label>
      <input id="sync-repo" bind:value={repoInput} placeholder="your-name/dekurs-progress" autocapitalize="off" autocomplete="off" spellcheck="false" />
      <label for="sync-token" class="spaced">{m.sync_token()}</label>
      <p class="hint muted">{m.sync_token_hint()}</p>
      <input id="sync-token" type="password" bind:value={tokenInput} autocomplete="off" spellcheck="false" />
      <p class="row">
        <button class="primary" type="submit" disabled={sync.running || !repoInput.trim() || !tokenInput.trim() || !app.online}>
          {sync.running ? m.sync_running() : m.sync_connect()}
        </button>
      </p>
    </form>
  {/if}
  {#if syncError}<p class="notice error" role="alert">{syncError}</p>{/if}
</section>

<section class="card">
  <h2>{m.backup_title()}</h2>
  <p class="hint muted">{m.backup_hint()}</p>
  <p class="row">
    <button onclick={saveBackup}>{m.backup_export()}</button>
    <label class="button file">
      {m.backup_import()}
      <input type="file" accept=".jsonl,.json,application/x-ndjson,text/plain" onchange={loadBackup} />
    </label>
  </p>
  {#if backupMessage}<p class="hint" role="status">{backupMessage}</p>{/if}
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
  <p class="muted small-print">
    {m.about_content_licence()}
    <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>
    · {m.about_code_licence()}
    <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener noreferrer">GPL-3.0</a>
    · <a href="https://github.com/t00m/DEKurs" target="_blank" rel="noopener noreferrer">GitHub</a>
    <br />{m.about_fictional()}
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
  .steps {
    padding-left: var(--space-5);
    margin: var(--space-2) 0 var(--space-3);
    font-size: 0.95rem;
  }
  .steps li + li {
    margin-top: var(--space-1);
  }
  label.check {
    display: flex;
    gap: var(--space-2);
    align-items: center;
  }
  label.check input {
    width: auto;
    min-height: 0;
  }
  label.file {
    font-weight: 400;
  }
  label.file input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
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
  .small-print {
    font-size: 0.85rem;
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin-bottom: 0;
  }
</style>
