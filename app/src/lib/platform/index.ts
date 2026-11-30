/**
 * Platform layer: the one place that talks to browser capabilities (network,
 * storage persistence, service worker, secrets, microphone). Course and
 * exercise code use this module instead of calling those APIs directly, so a
 * different packaging can be added later without touching them.
 *
 * DEKurs runs as a web app (PWA) — installed from GitHub Pages on phones and
 * computers, or served on localhost during development.
 */

import { db } from '#lib/content/db';
import { recordingSupported } from '#lib/speaking/recorder.svelte';

export type PlatformKind = 'web';

export interface Platform {
  kind: PlatformKind;
  /** HTTP. GitHub Pages and api.github.com allow cross-origin requests. */
  fetch: typeof fetch;
  /** Whether a Service Worker can provide the offline app shell. */
  supportsServiceWorker: boolean;
  /** Microphone recording (MediaRecorder, secure context). */
  supportsRecording: boolean;
  /**
   * Ask the browser not to evict our IndexedDB data under storage pressure.
   * Returns true/false, or undefined when the browser has no such concept.
   */
  persistStorage(): Promise<boolean | undefined>;
  isStoragePersisted(): Promise<boolean | undefined>;
  /**
   * Secrets (the sync token): kept in this site's IndexedDB only and never
   * sent anywhere but to the service they are for.
   */
  secrets: {
    get(name: string): Promise<string | undefined>;
    set(name: string, value: string): Promise<void>;
    delete(name: string): Promise<void>;
  };
}

const storage = () => (typeof navigator !== 'undefined' ? navigator.storage : undefined);

export function createPlatform(): Platform {
  return {
    kind: 'web',
    fetch: (input, init) => globalThis.fetch(input, init),
    supportsServiceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    supportsRecording: recordingSupported(),
    persistStorage: async () => storage()?.persist?.(),
    isStoragePersisted: async () => storage()?.persisted?.(),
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
