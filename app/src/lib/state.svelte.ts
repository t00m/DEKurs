/**
 * Application state shared by all pages (Svelte 5 runes).
 */
import { db } from '$lib/content/db';
import { DEFAULT_HELPER } from '$lib/content/i18n';
import {
  ContentError,
  downloadUnit,
  loadManifest,
  removeUnit,
  unitStatuses,
  type Progress,
  type Source,
  type UnitStatus
} from '$lib/content/sync';
import type { Manifest } from '$lib/content/types';
import { platform } from '$lib/platform';

export const DEFAULT_CONTENT_URL: string = import.meta.env.VITE_CONTENT_URL ?? '/content-dev/';

export interface Settings {
  /** Empty string = use the build's default content source. */
  contentUrl: string;
  /** Language shown next to German (content translations). */
  helperLocale: string;
}

const DEFAULT_SETTINGS: Settings = { contentUrl: '', helperLocale: DEFAULT_HELPER };

class AppState {
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  settings = $state<Settings>({ ...DEFAULT_SETTINGS });
  manifest = $state<Manifest | null>(null);
  /** true when the manifest shown is the stored copy because the network failed */
  manifestOffline = $state(false);
  loading = $state(false);
  error = $state<string | null>(null);
  statuses = $state<Record<string, UnitStatus>>({});
  progress = $state<Record<string, Progress>>({});
  ready = $state(false);

  get contentUrl(): string {
    return this.settings.contentUrl.trim() || DEFAULT_CONTENT_URL;
  }

  get source(): Source {
    return { baseUrl: this.contentUrl, fetch: platform.fetch };
  }

  async init(): Promise<void> {
    if (this.ready) return;
    const saved = await db().getKV<Partial<Settings>>('settings');
    this.settings = { ...DEFAULT_SETTINGS, ...saved };
    window.addEventListener('online', () => {
      this.online = true;
      void this.refresh();
    });
    window.addEventListener('offline', () => (this.online = false));
    this.ready = true;
    await this.refresh();
  }

  async saveSettings(patch: Partial<Settings>): Promise<void> {
    const sourceChanged = patch.contentUrl !== undefined && patch.contentUrl !== this.settings.contentUrl;
    this.settings = { ...this.settings, ...patch };
    await db().setKV('settings', $state.snapshot(this.settings));
    if (sourceChanged) await this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading = true;
    this.error = null;
    try {
      const result = await loadManifest(db(), this.source);
      this.manifest = result?.manifest ?? null;
      this.manifestOffline = result?.offline ?? false;
      if (result?.error) this.error = result.error.message;
    } catch (err) {
      this.manifest = null;
      this.error = err instanceof Error ? err.message : String(err);
    } finally {
      await this.updateStatuses();
      this.loading = false;
    }
  }

  async updateStatuses(): Promise<void> {
    this.statuses = this.manifest ? await unitStatuses(db(), this.manifest) : {};
  }

  async download(unitId: string): Promise<void> {
    if (!this.manifest) return;
    this.error = null;
    try {
      await downloadUnit(db(), this.source, $state.snapshot(this.manifest) as Manifest, unitId, (p) => {
        this.progress = { ...this.progress, [unitId]: p };
      });
    } catch (err) {
      this.error = err instanceof ContentError ? err.message : String(err);
    } finally {
      const { [unitId]: _, ...rest } = this.progress;
      this.progress = rest;
      await this.updateStatuses();
    }
  }

  async remove(unitId: string): Promise<void> {
    await removeUnit(db(), unitId);
    await this.updateStatuses();
  }
}

export const app = new AppState();
