/** Progress backup as a file (also a manual way to move progress between devices). */
import type { DekursDB } from '$lib/content/db';
import type { SchedulerOptions } from '$lib/review/scheduler';
import { rebuildCards } from '$lib/review/store';
import { importEvents, parse, serialize, type SyncEvent } from './progress';

export const BACKUP_FORMAT = 'dekurs-progress';

export async function exportProgress(db: DekursDB, now = Date.now()): Promise<{ name: string; text: string; count: number }> {
  const events = (await db.reviews.toArray()) as SyncEvent[];
  const header = JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: new Date(now).toISOString() });
  return {
    name: `dekurs-progress-${new Date(now).toISOString().slice(0, 10)}.jsonl`,
    text: `${header}\n${serialize(events)}`,
    count: events.length
  };
}

/** Merge a backup file into this device's log; returns the number of new answers. */
export async function importProgress(db: DekursDB, text: string, opts: SchedulerOptions): Promise<number> {
  const first = text.split('\n', 1)[0];
  let header: { format?: string } = {};
  try {
    header = JSON.parse(first);
  } catch {
    /* handled below */
  }
  if (header.format !== BACKUP_FORMAT) throw new Error('not a DEKurs progress file');
  const added = await importEvents(db, parse(text.slice(first.length)));
  if (added) await rebuildCards(db, opts);
  return added;
}
