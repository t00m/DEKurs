import { beforeEach, describe, expect, it } from 'vitest';
import { DekursDB } from './db';
import {
  clearContent,
  ContentError,
  downloadUnit,
  loadIndex,
  loadManifest,
  mediaPaths,
  removeUnit,
  resolveUrl,
  sha256,
  storageInfo,
  storedUnit,
  unitStatuses,
  type Source
} from './sync';
import type { Manifest, UnitBundle } from './types';

const enc = (s: string) => new TextEncoder().encode(s);
const hash = async (data: Uint8Array) => sha256(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);

function bundle(id: string, audio?: string): UnitBundle {
  return {
    schema_version: 1,
    level: 'A1',
    unit: { id, title: { de: id }, lessons: [{ id: `${id}-l1`, title: { de: 'L' }, items: ['noun.tisch'] }] },
    items: {
      'noun.tisch': {
        id: 'noun.tisch', type: 'noun', lemma: 'Tisch', gender: 'm', article: 'der', plural: 'Tische',
        translations: { en: 'table' }, examples: [], tags: [], headword: 'der Tisch', ...(audio ? { audio } : {})
      }
    }
  };
}

/** In-memory content server; returns the fetch function and the files map. */
async function server(units: Record<string, UnitBundle>, media: Record<string, Uint8Array> = {}, index: unknown[] = []) {
  const files = new Map<string, Uint8Array>();
  const indexData = enc(JSON.stringify(index));
  files.set('index.json', indexData);
  const manifest: Manifest = {
    schema_version: 1,
    content_version: 'v1',
    course: { id: 'c', title: { de: 'Kurs' }, source_locale: 'de', helper_locales: ['en'], levels: [] },
    index: { file: 'index.json', sha256: await hash(indexData), size: indexData.length },
    units: [],
    media: []
  };
  for (const [id, b] of Object.entries(units)) {
    const data = enc(JSON.stringify(b));
    files.set(`units/${id}.json`, data);
    manifest.units.push({ id, level: 'A1', title: { de: id }, file: `units/${id}.json`, sha256: await hash(data), size: data.length, items: 1 });
  }
  for (const [path, data] of Object.entries(media)) {
    files.set(path, data);
    manifest.media.push({ path, sha256: await hash(data), size: data.length });
  }
  files.set('manifest.json', enc(JSON.stringify(manifest)));
  const requests: string[] = [];
  let down = false;
  const fetchFn = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requests.push(url);
    if (down) throw new TypeError('Failed to fetch');
    const data = files.get(url.replace('https://example.org/c/', ''));
    return data ? new Response(new Blob([data as BlobPart])) : new Response('nope', { status: 404 });
  }) as typeof fetch;
  const src: Source = { baseUrl: 'https://example.org/c/', fetch: fetchFn };
  return { src, files, manifest, requests, setDown: (v: boolean) => (down = v) };
}

let db: DekursDB;
let n = 0;
beforeEach(() => {
  db = new DekursDB(`test-${n++}`);
});

describe('resolveUrl', () => {
  it('joins with exactly one slash', () => {
    expect(resolveUrl('https://x/c', 'units/a.json')).toBe('https://x/c/units/a.json');
    expect(resolveUrl('/content-dev/', '/manifest.json')).toBe('/content-dev/manifest.json');
  });
});

describe('loadManifest', () => {
  it('fetches and stores the manifest', async () => {
    const s = await server({ u1: bundle('u1') });
    const result = await loadManifest(db, s.src);
    expect(result?.offline).toBe(false);
    expect((await db.storedManifest())?.units[0].id).toBe('u1');
  });

  it('falls back to the stored manifest when offline', async () => {
    const s = await server({ u1: bundle('u1') });
    await loadManifest(db, s.src);
    s.setDown(true);
    const result = await loadManifest(db, s.src);
    expect(result?.offline).toBe(true);
    expect(result?.error?.code).toBe('network');
    expect(result?.manifest.units).toHaveLength(1);
  });

  it('fails when offline and nothing is stored', async () => {
    const s = await server({});
    s.setDown(true);
    await expect(loadManifest(db, s.src)).rejects.toBeInstanceOf(ContentError);
  });

  it('refuses a newer schema', async () => {
    const s = await server({});
    s.files.set('manifest.json', enc(JSON.stringify({ schema_version: 99 })));
    await expect(loadManifest(db, s.src)).rejects.toMatchObject({ code: 'schema' });
  });
});

describe('loadIndex', () => {
  const entry = { id: 'noun.tisch', type: 'noun', headword: 'der Tisch', level: 'A1', units: ['u1'], article: 'der' };

  it('downloads the index once and reuses it while the manifest is unchanged', async () => {
    const s = await server({}, {}, [entry]);
    const { manifest } = (await loadManifest(db, s.src))!;
    expect((await loadIndex(db, s.src, manifest))?.[0].id).toBe('noun.tisch');
    const before = s.requests.length;
    expect(await loadIndex(db, s.src, manifest)).toHaveLength(1);
    expect(s.requests.length).toBe(before);
  });

  it('keeps the stored index when the download fails', async () => {
    const s = await server({}, {}, [entry]);
    const { manifest } = (await loadManifest(db, s.src))!;
    await loadIndex(db, s.src, manifest);
    s.setDown(true);
    expect(await loadIndex(db, s.src, { ...manifest, index: { ...manifest.index, sha256: 'new' } })).toHaveLength(1);
  });

  it('refuses an index that does not match its checksum', async () => {
    const s = await server({}, {}, [entry]);
    const { manifest } = (await loadManifest(db, s.src))!;
    s.files.set('index.json', enc('[]'));
    expect(await loadIndex(db, s.src, manifest)).toBeNull();
  });
});

describe('downloadUnit', () => {
  it('stores the unit and its media, then reports it current', async () => {
    const audio = new Uint8Array([1, 2, 3]);
    const s = await server({ u1: bundle('u1', 'media/audio/tisch.ogg') }, { 'media/audio/tisch.ogg': audio });
    const { manifest } = (await loadManifest(db, s.src))!;
    expect(await unitStatuses(db, manifest)).toEqual({ u1: 'missing' });

    const progress: number[] = [];
    await downloadUnit(db, s.src, manifest, 'u1', (p) => progress.push(p.done));
    expect((await storedUnit(db, 'u1'))?.items['noun.tisch'].headword).toBe('der Tisch');
    expect(await unitStatuses(db, manifest)).toEqual({ u1: 'current' });
    expect(await storageInfo(db)).toEqual({ units: 1, mediaFiles: 1, mediaBytes: 3 });
    expect(progress.at(-1)).toBe(2);
  });

  it('rejects a file whose checksum does not match and stores nothing', async () => {
    const s = await server({ u1: bundle('u1') });
    const { manifest } = (await loadManifest(db, s.src))!;
    s.files.set('units/u1.json', enc('{"tampered":true}'));
    await expect(downloadUnit(db, s.src, manifest, 'u1')).rejects.toMatchObject({ code: 'integrity' });
    expect(await storedUnit(db, 'u1')).toBeUndefined();
  });

  it('detects an outdated unit after the content changes', async () => {
    const s = await server({ u1: bundle('u1') });
    const { manifest } = (await loadManifest(db, s.src))!;
    await downloadUnit(db, s.src, manifest, 'u1');
    const changed = { ...manifest, units: [{ ...manifest.units[0], sha256: 'different' }] };
    expect(await unitStatuses(db, changed)).toEqual({ u1: 'outdated' });
  });

  it('does not download media again when unchanged', async () => {
    const audio = new Uint8Array([9]);
    const s = await server(
      { u1: bundle('u1', 'media/a.ogg'), u2: bundle('u2', 'media/a.ogg') },
      { 'media/a.ogg': audio }
    );
    const { manifest } = (await loadManifest(db, s.src))!;
    await downloadUnit(db, s.src, manifest, 'u1');
    await downloadUnit(db, s.src, manifest, 'u2');
    expect(s.requests.filter((r) => r.endsWith('media/a.ogg'))).toHaveLength(1);
  });
});

describe('removing content', () => {
  it('keeps media still used by another unit', async () => {
    const s = await server(
      { u1: bundle('u1', 'media/a.ogg'), u2: bundle('u2', 'media/a.ogg') },
      { 'media/a.ogg': new Uint8Array([9]) }
    );
    const { manifest } = (await loadManifest(db, s.src))!;
    await downloadUnit(db, s.src, manifest, 'u1');
    await downloadUnit(db, s.src, manifest, 'u2');
    await removeUnit(db, 'u1');
    expect((await storageInfo(db)).mediaFiles).toBe(1);
    await removeUnit(db, 'u2');
    expect(await storageInfo(db)).toEqual({ units: 0, mediaFiles: 0, mediaBytes: 0 });
  });

  it('clearContent keeps settings', async () => {
    const s = await server({ u1: bundle('u1') });
    const { manifest } = (await loadManifest(db, s.src))!;
    await downloadUnit(db, s.src, manifest, 'u1');
    await db.setKV('settings', { helperLocale: 'en' });
    await clearContent(db);
    expect(await storedUnit(db, 'u1')).toBeUndefined();
    expect(await db.storedManifest()).toBeUndefined();
    expect(await db.getKV('settings')).toEqual({ helperLocale: 'en' });
  });
});

describe('mediaPaths', () => {
  it('collects audio and image paths once', () => {
    const b = bundle('u', 'media/x.ogg');
    expect(mediaPaths({ ...b.items, other: { ...b.items['noun.tisch'], id: 'other' } })).toEqual(['media/x.ogg']);
  });
});
