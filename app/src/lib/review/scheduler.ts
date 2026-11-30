/**
 * Spaced repetition with FSRS (ts-fsrs).
 *
 * Every answer is stored as an event (the review log); the card state is a
 * cache that can always be rebuilt by replaying the log. ts-fsrs is
 * deterministic (also with interval fuzz), so replaying the merged logs of
 * several devices gives the same schedule everywhere — the basis for sync
 * in phase 5 (ARCHITECTURE.md §6).
 */
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type FSRS,
  type Grade
} from 'ts-fsrs';

export { Rating, State };
export type { Grade };

export const GRADES: Grade[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];

/** Flashcards — recognize: German → meaning; produce: meaning → German (with article). */
export type Direction = 'recognize' | 'produce';

/** Grammar drills (phase 3), scheduled with the same FSRS engine and review log. */
export type DrillKind =
  | 'article'
  | 'plural'
  | 'present'
  | 'perfekt'
  | 'declension'
  | 'order'
  | 'dictation'
  | 'speak'
  | 'exercise';

export type CardKind = Direction | DrillKind;

export const FLASHCARD_KINDS: readonly CardKind[] = ['recognize', 'produce'];

export function isFlashcard(kind: CardKind): kind is Direction {
  return kind === 'recognize' || kind === 'produce';
}

export function cardId(itemId: string, kind: CardKind): string {
  return `${itemId}::${kind}`;
}

export function parseCardId(id: string): { itemId: string; direction: CardKind } {
  const [itemId, direction] = id.split('::');
  return { itemId, direction: direction as CardKind };
}

/** ts-fsrs card with dates as epoch milliseconds (IndexedDB/JSON friendly). */
export interface FsrsState {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: State;
  last_review?: number;
}

/** Cached schedule of one card (table `cards`). */
export interface StoredCard {
  id: string;
  itemId: string;
  /** card kind (named `direction` since phase 2; kept so stored progress stays valid) */
  direction: CardKind;
  due: number;
  state: State;
  /** first review; used for the daily limit of new cards */
  introducedAt: number;
  fsrs: FsrsState;
}

/** One answer (table `reviews`). The log is the source of truth. */
export interface ReviewEvent {
  id?: number;
  cardId: string;
  ts: number;
  rating: Grade;
  deviceId: string;
}

export interface SchedulerOptions {
  /** desired probability of remembering a card when it is due (0.7–0.97) */
  retention: number;
}

export const DEFAULT_RETENTION = 0.9;

const engines = new Map<number, FSRS>();
function engine(opts: SchedulerOptions): FSRS {
  let f = engines.get(opts.retention);
  if (!f) {
    f = fsrs(generatorParameters({ request_retention: opts.retention, enable_fuzz: true }));
    engines.set(opts.retention, f);
  }
  return f;
}

function toFsrs(card: Card): FsrsState {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.getTime()
  };
}

function fromFsrs(s: FsrsState): Card {
  return {
    ...s,
    due: new Date(s.due),
    last_review: s.last_review === undefined ? undefined : new Date(s.last_review)
  };
}

function current(stored: StoredCard | undefined, now: number): Card {
  return stored ? fromFsrs(stored.fsrs) : createEmptyCard(new Date(now));
}

/** Apply one answer. Returns the new cached card. */
export function applyReview(
  stored: StoredCard | undefined,
  id: string,
  rating: Grade,
  now: number,
  opts: SchedulerOptions
): StoredCard {
  const { card } = engine(opts).next(current(stored, now), new Date(now), rating);
  const { itemId, direction } = parseCardId(id);
  return {
    id,
    itemId,
    direction,
    due: card.due.getTime(),
    state: card.state,
    introducedAt: stored?.introducedAt ?? now,
    fsrs: toFsrs(card)
  };
}

/** When the card would be due next for each possible answer (for the buttons). */
export function previewDue(stored: StoredCard | undefined, now: number, opts: SchedulerOptions): Record<Grade, number> {
  const preview = engine(opts).repeat(current(stored, now), new Date(now));
  const out = {} as Record<Grade, number>;
  for (const g of GRADES) out[g] = preview[g].card.due.getTime();
  return out;
}

/** Rebuild all cards from the review log (e.g. after merging logs of several devices). */
export function replay(events: ReviewEvent[], opts: SchedulerOptions): Map<string, StoredCard> {
  const sorted = [...events].sort((a, b) => a.ts - b.ts || a.cardId.localeCompare(b.cardId));
  const cards = new Map<string, StoredCard>();
  for (const ev of sorted) cards.set(ev.cardId, applyReview(cards.get(ev.cardId), ev.cardId, ev.rating, ev.ts, opts));
  return cards;
}
