/**
 * Platform layer: the only place that knows whether we run as a web app (PWA on
 * localhost) or inside Tauri (Android). Course and exercise code must use this
 * module instead of calling browser or Tauri APIs directly.
 *
 * Phase 1: both platforms use the WebView's fetch and IndexedDB.
 * Phase 5 will add Tauri secure storage for the sync token (see ARCHITECTURE.md §7).
 */

import { db } from '#lib/content/db';
import { recordingSupported } from '#lib/speaking/recorder.svelte';

export type PlatformKind = 'web' | 'tauri';

export function detectPlatform(): PlatformKind {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window ? 'tauri' : 'web';
}

export interface Platform {
  kind: PlatformKind;
  /** HTTP. GitHub Pages and api.github.com allow cross-origin requests (needed by the Tauri build). */
  fetch: typeof fetch;
  /** Whether this platform can use a Service Worker for the offline app shell. */
  supportsServiceWorker: boolean;
  /** Microphone recording (MediaRecorder); the Tauri Android build needs RECORD_AUDIO. */
  supportsRecording: boolean;
  /**
   * Ask the browser not to evict our IndexedDB data under storage pressure.
   * Returns true/false, or undefined when the platform has no such concept.
   */
  persistStorage(): Promise<boolean | undefined>;
  isStoragePersisted(): Promise<boolean | undefined>;
  /**
   * Secrets (the sync token). Web: IndexedDB of this site only, never sent
   * anywhere but to the service they are for. A Tauri build may switch this
   * to the OS keystore (Stronghold) without changing callers.
   */
  secrets: {
    get(name: string): Promise<string | undefined>;
    set(name: string, value: string): Promise<void>;
    delete(name: string): Promise<void>;
  };
}

const storage = () => (typeof navigator !== 'undefined' ? navigator.storage : undefined);

export function createPlatform(kind: PlatformKind = detectPlatform()): Platform {
  return {
    kind,
    fetch: (input, init) => globalThis.fetch(input, init),
    // Tauri ships the app shell inside the package; no Service Worker needed.
    supportsServiceWorker: kind === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    supportsRecording: recordingSupported(),
    // App data in Tauri is only removed on uninstall.
    persistStorage: async () => (kind === 'tauri' ? undefined : storage()?.persist?.()),
    isStoragePersisted: async () => (kind === 'tauri' ? undefined : storage()?.persisted?.()),
    secrets: {
      get: async (name) => (await db().getKV<string>(`secret:${name}`)) || undefined,
      set: async (name, value) => db().setKV(`secret:${name}`, value),
      delete: async (name) => {
        await db().kv.delete(`secret:${name}`);
      }
    }
  };
}

export const platform: Platform = createPlatform();
