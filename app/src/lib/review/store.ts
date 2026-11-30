/** Learning progress in IndexedDB: the review log and the cached card states. */
import type { DekursDB } from '$lib/content/db';
import { applyReview, replay, type Grade, type ReviewEvent, type SchedulerOptions, type StoredCard } from './scheduler';

export async function loadCards(db: DekursDB): Promise<Map<string, StoredCard>> {
  return new Map((await db.cards.toArray()).map((c) => [c.id, c]));
}

/** Stable random id of this device, part of every review event. */
export async function deviceId(db: DekursDB): Promise<string> {
  let id = await db.getKV<string>('deviceId');
  if (!id) {
    id = crypto.randomUUID();
    await db.setKV('deviceId', id);
  }
  return id;
}

/** Store one answer: append to the log and update the cached card, atomically. */
export async function recordReview(
  db: DekursDB,
  card: StoredCard | undefined,
  id: string,
  rating: Grade,
  now: number,
  opts: SchedulerOptions
): Promise<StoredCard> {
  const device = await deviceId(db);
  const next = applyReview(card, id, rating, now, opts);
  const event: ReviewEvent = { cardId: id, ts: now, rating, deviceId: device };
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.reviews.add(event);
    await db.cards.put(next);
  });
  return next;
}

/** Recompute every card from the log (after changing retention, or after a sync merge). */
export async function rebuildCards(db: DekursDB, opts: SchedulerOptions): Promise<number> {
  const cards = replay(await db.reviews.toArray(), opts);
  await db.transaction('rw', db.cards, async () => {
    await db.cards.clear();
    await db.cards.bulkPut([...cards.values()]);
  });
  return cards.size;
}

export async function reviewsSince(db: DekursDB, since: number): Promise<number> {
  return db.reviews.where('ts').aboveOrEqual(since).count();
}
