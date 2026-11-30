/**
 * Application state shared by all pages (Svelte 5 runes).
 */
import { db } from '#lib/content/db';
import { DEFAULT_HELPER } from '#lib/content/i18n';
import {
  ContentError,
  downloadUnit,
  loadIndex,
  loadManifest,
  removeUnit,
  unitStatuses,
  type Progress,
  type Source,
  type UnitStatus
} from '#lib/content/sync';
import type { IndexEntry, Manifest } from '#lib/content/types';
import { resolve } from '$app/paths';
import { platform } from '#lib/platform';
import { DEFAULT_NEW_PER_DAY } from '#lib/review/queue';
import { DEFAULT_RETENTION } from '#lib/review/scheduler';
import { DEFAULT_NEW_DRILLS_PER_DAY } from '#lib/drills/drills';

/**
 * Content is published next to the app (<base>/content/), on GitHub Pages and
 * in `vite dev` / `vite preview`. VITE_CONTENT_URL overrides it at build time
 * (e.g. to use another content source for a special build).
 */
export const DEFAULT_CONTENT_URL: string = import.meta.env.VITE_CONTENT_URL || `${resolve('/')}content/`;

export interface Settings {
  /** Empty string = use the build's default content source. */
  contentUrl: string;
  /** Language shown next to German (content translations). */
  helperLocale: string;
  /** Flashcards: new cards introduced per learning day. */
  newPerDay: number;
  /** Flashcards and drills: FSRS target retention (0.8–0.95). */
  retention: number;
  /** Grammar drills: new drills introduced per learning day. */
  newDrillsPerDay: number;
  /** Listening: speech rate (0.7–1) and chosen German voice ('' = automatic). */
  ttsRate: number;
  ttsVoice: string;
  /** Speaking: check pronunciation with the browser's speech recognition (online; off by default). */
  recognition: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  contentUrl: '',
  helperLocale: DEFAULT_HELPER,
  newPerDay: DEFAULT_NEW_PER_DAY,
  retention: DEFAULT_RETENTION,
  newDrillsPerDay: DEFAULT_NEW_DRILLS_PER_DAY,
  ttsRate: 0.85,
  ttsVoice: '',
  recognition: false
};

class AppState {
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  settings = $state<Settings>({ ...DEFAULT_SETTINGS });
  manifest = $state<Manifest | null>(null);
  /** every item of the course (dictionary); null until loaded or when unavailable */
  index = $state.raw<IndexEntry[] | null>(null);
  /** true when the manifest shown is the stored copy because the network failed */
  manifestOffline = $state(false);
  loading = $state(false);
  error = $state<string | null>(null);
  statuses = $state<Record<string, UnitStatus>>({});
  progress = $state<Record<string, Progress>>({});
  ready = $state(false);
  /** true/false, or undefined if the browser has no persistent-storage API */
  persisted = $state<boolean | undefined>(undefined);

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
    this.persisted = await platform.isStoragePersisted();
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
      if (result) this.index = await loadIndex(db(), this.source, result.manifest);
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
      // Once there is something worth keeping, ask the browser not to evict it.
      if (this.persisted === false) this.persisted = await platform.persistStorage();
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
