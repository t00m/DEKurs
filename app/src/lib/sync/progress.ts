/**
 * Progress sync through a private Git repository.
 *
 * Layout of the progress repository:
 *   logs/<device id>/<YYYY-MM>.jsonl   one review event per line, oldest first
 *
 * Each device writes only its own folder, so devices never edit the same
 * file and there are no merge conflicts. A sync
 *   1. downloads the logs of the other devices that changed since the last
 *      sync (by blob sha) and adds the events this device does not have,
 *   2. uploads this device's months whose content changed,
 *   and rebuilds the card schedule from the merged log as soon as something
 *   new arrived (replay is deterministic, so all devices agree).
 */
import type { DekursDB } from '#lib/content/db';
import { GRADES, type Grade, type ReviewEvent, type SchedulerOptions } from '#lib/review/scheduler';
import { rebuildCards } from '#lib/review/store';
import type { Remote, RemoteFile } from './github';

const LOG_PATH = /^logs\/([A-Za-z0-9-]+)\/(\d{4}-\d{2})\.jsonl$/;

export type SyncEvent = Omit<ReviewEvent, 'id'>;

export function eventKey(e: SyncEvent): string {
  return `${e.deviceId}|${e.ts}|${e.cardId}`;
}

export function monthOf(ts: number): string {
  return new Date(ts).toISOString().slice(0, 7); // UTC, stable across time zones
}

export function logPath(deviceId: string, month: string): string {
  return `logs/${deviceId}/${month}.jsonl`;
}

export function serialize(events: SyncEvent[]): string {
  return (
    [...events]
      .sort((a, b) => a.ts - b.ts || a.cardId.localeCompare(b.cardId))
      .map((e) => JSON.stringify({ cardId: e.cardId, ts: e.ts, rating: e.rating, deviceId: e.deviceId }))
      .join('\n') + '\n'
  );
}

/** Parse a log file; malformed lines are skipped (never trust remote data blindly). */
export function parse(text: string): SyncEvent[] {
  const out: SyncEvent[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line);
      if (
        typeof o.cardId === 'string' && o.cardId.includes('::') &&
        Number.isFinite(o.ts) && GRADES.includes(o.rating) &&
        typeof o.deviceId === 'string' && /^[A-Za-z0-9-]+$/.test(o.deviceId)
      ) {
        out.push({ cardId: o.cardId, ts: o.ts, rating: o.rating as Grade, deviceId: o.deviceId });
      }
    } catch {
      /* skip */
    }
  }
  return out;
}

interface SyncState {
  /** remote files already imported: path → blob sha */
  imported: Record<string, string>;
  /** own files uploaded: path → { sha, count } */
  uploaded: Record<string, { sha: string; count: number }>;
}

export interface SyncResult {
  imported: number;
  uploaded: number;
  devices: number;
  at: number;
}

const STATE_KEY = 'sync.state';

/** Add events that are not stored yet. Returns how many were new. */
export async function importEvents(db: DekursDB, events: SyncEvent[]): Promise<number> {
  if (!events.length) return 0;
  const known = new Set((await db.reviews.toArray()).map(eventKey));
  const fresh: SyncEvent[] = [];
  for (const e of events) {
    const k = eventKey(e);
    if (!known.has(k)) {
      known.add(k);
      fresh.push(e);
    }
  }
  if (fresh.length) await db.reviews.bulkAdd(fresh as ReviewEvent[]);
  return fresh.length;
}

export async function syncProgress(
  db: DekursDB,
  remote: Remote,
  deviceId: string,
  opts: SchedulerOptions,
  now = Date.now()
): Promise<SyncResult> {
  const state: SyncState = { imported: {}, uploaded: {}, ...(await db.getKV<SyncState>(STATE_KEY)) };
  const files = (await remote.files()).filter((f) => LOG_PATH.test(f.path));
  const byPath = new Map(files.map((f) => [f.path, f]));
  const devices = new Set(files.map((f) => f.path.match(LOG_PATH)![1]));

  // 1. download what other devices wrote since the last sync
  const incoming: SyncEvent[] = [];
  const read: RemoteFile[] = [];
  for (const f of files) {
    const device = f.path.match(LOG_PATH)![1];
    if (device === deviceId || state.imported[f.path] === f.sha) continue;
    incoming.push(...parse(await remote.read(f)));
    read.push(f);
  }
  const imported = await importEvents(db, incoming);
  // new events from elsewhere change the schedule: rebuild from the full log
  // right away (before uploading, so a failed upload cannot skip it)
  if (imported) await rebuildCards(db, opts);
  for (const f of read) state.imported[f.path] = f.sha;
  await db.setKV(STATE_KEY, state);

  // 2. upload this device's months that changed
  const own = (await db.reviews.toArray()).filter((e) => e.deviceId === deviceId);
  const months = new Map<string, SyncEvent[]>();
  for (const e of own) months.set(monthOf(e.ts), [...(months.get(monthOf(e.ts)) ?? []), e]);
  let uploaded = 0;
  for (const [month, events] of [...months].sort()) {
    const path = logPath(deviceId, month);
    const remoteFile = byPath.get(path);
    const done = state.uploaded[path];
    if (done && remoteFile?.sha === done.sha && done.count === events.length) continue;
    const sha = await remote.write(path, serialize(events), remoteFile?.sha, `DEKurs progress ${month} (${events.length} answers)`);
    state.uploaded[path] = { sha, count: events.length };
    uploaded++;
  }
  if (own.length) devices.add(deviceId);

  const result = { imported, uploaded, devices: devices.size, at: now };
  await db.setKV(STATE_KEY, state);
  await db.setKV('sync.last', result);
  return result;
}

/** Forget what was synced (e.g. after connecting another repository). */
export async function resetSyncState(db: DekursDB): Promise<void> {
  await db.kv.bulkDelete([STATE_KEY, 'sync.last']);
}
