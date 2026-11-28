/**
 * Platform layer: the only place that knows whether we run as a web app (PWA on
 * localhost) or inside Tauri (Android). Course and exercise code must use this
 * module instead of calling browser or Tauri APIs directly.
 *
 * Phase 1: both platforms use the WebView's fetch and IndexedDB.
 * Phase 5 will add Tauri secure storage for the sync token (see ARCHITECTURE.md §7).
 */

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
  /**
   * Ask the browser not to evict our IndexedDB data under storage pressure.
   * Returns true/false, or undefined when the platform has no such concept.
   */
  persistStorage(): Promise<boolean | undefined>;
  isStoragePersisted(): Promise<boolean | undefined>;
}

const storage = () => (typeof navigator !== 'undefined' ? navigator.storage : undefined);

export function createPlatform(kind: PlatformKind = detectPlatform()): Platform {
  return {
    kind,
    fetch: (input, init) => globalThis.fetch(input, init),
    // Tauri ships the app shell inside the package; no Service Worker needed.
    supportsServiceWorker: kind === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    // App data in Tauri is only removed on uninstall.
    persistStorage: async () => (kind === 'tauri' ? undefined : storage()?.persist?.()),
    isStoragePersisted: async () => (kind === 'tauri' ? undefined : storage()?.persisted?.())
  };
}

export const platform: Platform = createPlatform();
