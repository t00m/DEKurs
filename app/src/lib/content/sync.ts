/**
 * Downloading content for offline use.
 *
 * The content source is a base URL serving the compiler output
 * (manifest.json, units/*.json, media/*). Every file is verified against the
 * SHA-256 in the manifest before it is stored.
 */
import type { DekursDB } from './db';
import { SUPPORTED_SCHEMA, type IndexEntry, type Item, type Manifest, type UnitBundle } from './types';

export type UnitStatus = 'missing' | 'current' | 'outdated';

export class ContentError extends Error {
  constructor(
    message: string,
    readonly code: 'network' | 'http' | 'integrity' | 'schema' | 'not-found'
  ) {
    super(message);
    this.name = 'ContentError';
  }
}

export interface Source {
  baseUrl: string;
  fetch: typeof fetch;
}

export function resolveUrl(base: string, path: string): string {
  return (base.endsWith('/') ? base : base + '/') + path.replace(/^\/+/, '');
}

export async function sha256(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function get(src: Source, path: string, noCache = false): Promise<ArrayBuffer> {
  let resp: Response;
  try {
    resp = await src.fetch(resolveUrl(src.baseUrl, path), noCache ? { cache: 'no-cache' } : undefined);
  } catch (err) {
    throw new ContentError(`cannot reach ${path}: ${(err as Error).message}`, 'network');
  }
  if (!resp.ok) throw new ContentError(`${path}: HTTP ${resp.status}`, 'http');
  return resp.arrayBuffer();
}

async function getVerified(src: Source, path: string, expected: string): Promise<ArrayBuffer> {
  const data = await get(src, path);
  const actual = await sha256(data);
  if (actual !== expected) {
    throw new ContentError(`${path}: checksum mismatch (content changed while downloading?)`, 'integrity');
  }
  return data;
}

function decode<T>(data: ArrayBuffer): T {
  return JSON.parse(new TextDecoder().decode(data)) as T;
}

function checkSchema(version: number, what: string): void {
  if (version > SUPPORTED_SCHEMA) {
    throw new ContentError(`${what} uses schema ${version}; this app supports ${SUPPORTED_SCHEMA}. Please update the app.`, 'schema');
  }
}

export interface ManifestResult {
  manifest: Manifest;
  /** true when the network failed and the last stored manifest is used */
  offline: boolean;
  error?: ContentError;
}

/** Fetch the manifest; when that fails, fall back to the last stored one. */
export async function loadManifest(db: DekursDB, src: Source): Promise<ManifestResult | null> {
  try {
    const manifest = decode<Manifest>(await get(src, 'manifest.json', true));
    checkSchema(manifest.schema_version, 'manifest.json');
    await db.setKV('manifest', manifest);
    return { manifest, offline: false };
  } catch (err) {
    const error = err instanceof ContentError ? err : new ContentError(String(err), 'network');
    if (error.code === 'schema') throw error;
    const stored = await db.storedManifest();
    if (!stored) throw error;
    return { manifest: stored, offline: true, error };
  }
}

interface StoredIndex {
  sha256: string;
  entries: IndexEntry[];
}

/**
 * The course index (every item, for the dictionary). Downloaded when the
 * manifest lists a new version, otherwise the stored copy is used; when the
 * download fails, the last stored copy (possibly older) is returned, or null.
 */
export async function loadIndex(db: DekursDB, src: Source, manifest: Manifest): Promise<IndexEntry[] | null> {
  const stored = await db.getKV<StoredIndex>('index');
  if (stored && stored.sha256 === manifest.index.sha256) return stored.entries;
  try {
    const entries = decode<IndexEntry[]>(await getVerified(src, manifest.index.file, manifest.index.sha256));
    await db.setKV('index', { sha256: manifest.index.sha256, entries } satisfies StoredIndex);
    return entries;
  } catch {
    return stored?.entries ?? null;
  }
}

export async function unitStatuses(db: DekursDB, manifest: Manifest): Promise<Record<string, UnitStatus>> {
  const stored = new Map((await db.units.toArray()).map((u) => [u.id, u.sha256]));
  const result: Record<string, UnitStatus> = {};
  for (const ref of manifest.units) {
    const sha = stored.get(ref.id);
    result[ref.id] = sha === undefined ? 'missing' : sha === ref.sha256 ? 'current' : 'outdated';
  }
  return result;
}

export function mediaPaths(items: Record<string, Item>): string[] {
  const paths = new Set<string>();
  for (const item of Object.values(items)) {
    for (const field of ['audio', 'image'] as const) {
      const value = (item as unknown as Record<string, unknown>)[field];
      if (typeof value === 'string') paths.add(value);
    }
  }
  return [...paths].sort();
}

export interface Progress {
  done: number;
  total: number;
}

/** Download (or update) one unit and the media it uses. */
export async function downloadUnit(
  db: DekursDB,
  src: Source,
  manifest: Manifest,
  unitId: string,
  onProgress?: (p: Progress) => void
): Promise<void> {
  const ref = manifest.units.find((u) => u.id === unitId);
  if (!ref) throw new ContentError(`unit ${unitId} is not in the manifest`, 'not-found');

  const bundle = decode<UnitBundle>(await getVerified(src, ref.file, ref.sha256));
  checkSchema(bundle.schema_version, ref.file);

  const mediaIndex = new Map(manifest.media.map((m) => [m.path, m]));
  const needed = mediaPaths(bundle.items).filter((p) => mediaIndex.has(p));
  const total = needed.length + 1;
  onProgress?.({ done: 0, total });

  const blobs: { path: string; sha256: string; blob: Blob }[] = [];
  let done = 0;
  for (const path of needed) {
    const media = mediaIndex.get(path)!;
    const existing = await db.media.get(path);
    if (existing?.sha256 !== media.sha256) {
      blobs.push({ path, sha256: media.sha256, blob: new Blob([await getVerified(src, path, media.sha256)]) });
    }
    onProgress?.({ done: ++done, total });
  }

  // Store everything at once, so an interrupted download leaves no half unit.
  await db.transaction('rw', db.units, db.media, async () => {
    await db.media.bulkPut(blobs);
    await db.units.put({ id: unitId, sha256: ref.sha256, bundle, downloadedAt: Date.now() });
  });
  onProgress?.({ done: total, total });
}

/** Remove a unit and every media file no other stored unit uses. */
export async function removeUnit(db: DekursDB, unitId: string): Promise<void> {
  await db.transaction('rw', db.units, db.media, async () => {
    await db.units.delete(unitId);
    const keep = new Set((await db.units.toArray()).flatMap((u) => mediaPaths(u.bundle.items)));
    const orphans = (await db.media.toCollection().primaryKeys()).filter((p) => !keep.has(p));
    await db.media.bulkDelete(orphans);
  });
}

export async function storedUnit(db: DekursDB, unitId: string): Promise<UnitBundle | undefined> {
  return (await db.units.get(unitId))?.bundle;
}

export interface StorageInfo {
  units: number;
  mediaFiles: number;
  mediaBytes: number;
}

export async function storageInfo(db: DekursDB): Promise<StorageInfo> {
  const media = await db.media.toArray();
  return {
    units: await db.units.count(),
    mediaFiles: media.length,
    mediaBytes: media.reduce((sum, m) => sum + m.blob.size, 0)
  };
}

/** Delete all downloaded content (not settings, not progress). */
export async function clearContent(db: DekursDB): Promise<void> {
  await db.transaction('rw', db.units, db.media, db.kv, async () => {
    await db.units.clear();
    await db.media.clear();
    await db.kv.bulkDelete(['manifest', 'index']);
  });
}
