import Dexie, { type EntityTable } from 'dexie';
import type { Manifest, UnitBundle } from './types';

/** A downloaded unit. `sha256` is the hash listed in the manifest it came from. */
export interface StoredUnit {
  id: string;
  sha256: string;
  bundle: UnitBundle;
  downloadedAt: number;
}

export interface StoredMedia {
  path: string;
  sha256: string;
  blob: Blob;
}

export interface KeyValue {
  key: string;
  value: unknown;
}

/**
 * Local storage of DEKurs. Content (units, media, last manifest) is kept apart
 * from settings; learning progress (phase 2) will get its own tables, so
 * deleting downloaded content never touches progress.
 */
export class DekursDB extends Dexie {
  units!: EntityTable<StoredUnit, 'id'>;
  media!: EntityTable<StoredMedia, 'path'>;
  kv!: EntityTable<KeyValue, 'key'>;

  constructor(name = 'dekurs') {
    super(name);
    this.version(1).stores({
      units: 'id',
      media: 'path',
      kv: 'key'
    });
  }

  async getKV<T>(key: string): Promise<T | undefined> {
    return (await this.kv.get(key))?.value as T | undefined;
  }

  async setKV(key: string, value: unknown): Promise<void> {
    await this.kv.put({ key, value });
  }

  async storedManifest(): Promise<Manifest | undefined> {
    return this.getKV<Manifest>('manifest');
  }
}

let instance: DekursDB | undefined;

export function db(): DekursDB {
  instance ??= new DekursDB();
  return instance;
}
