/**
 * Which card to show next. Pure functions, no storage access.
 *
 * - Only vocabulary (nouns, verbs, other words) becomes flashcards, and only
 *   when it has a translation to show.
 * - Every item gives two cards: *recognize* (German → meaning) first; the
 *   *produce* card (meaning → German, with article) is introduced only once
 *   the recognize card has graduated to long-term review (answered correctly
 *   again after its learning step), so a word is first recognised, then
 *   produced.
 * - Due cards come first (most overdue first), then new cards in course
 *   order, limited per day. Cards still in learning that become due within
 *   LEARN_AHEAD are shown early when nothing else is left.
 */
import { helperText } from '#lib/content/i18n';
import type { Item, Noun, Verb, Word } from '#lib/content/types';
import { cardId, isFlashcard, State, type Direction, type StoredCard } from './scheduler';

export type VocabItem = Noun | Verb | Word;

export const LEARN_AHEAD = 20 * 60 * 1000;
export const DEFAULT_NEW_PER_DAY = 10;
/** The learning day starts at 04:00 local time (late-night reviews count for the day before). */
export const DAY_START_HOUR = 4;

export function isVocab(item: Item): item is VocabItem {
  return item.type === 'noun' || item.type === 'verb' || item.type === 'word';
}

export function hasCard(item: Item, helper: string): item is VocabItem {
  return isVocab(item) && helperText(item.translations, helper) !== undefined;
}

export interface QueueEntry {
  id: string;
  item: VocabItem;
  direction: Direction;
  card?: StoredCard; // undefined = new card
}

export interface QueueInput {
  /** vocabulary in course order (unit order, lesson order); duplicates allowed */
  items: Item[];
  cards: Map<string, StoredCard>;
  now: number;
  /** new cards still allowed today */
  newRemaining: number;
  helper: string;
}

export interface Queue {
  due: QueueEntry[];
  fresh: QueueEntry[];
  /** learning cards due later today (after LEARN_AHEAD) */
  later: number;
  /** earliest due time among cards not yet shown, if any */
  nextDue?: number;
}

export function uniqueVocab(items: Item[], helper: string): VocabItem[] {
  const seen = new Set<string>();
  const out: VocabItem[] = [];
  for (const item of items) {
    if (!seen.has(item.id) && hasCard(item, helper)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function buildQueue({ items, cards, now, newRemaining, helper }: QueueInput): Queue {
  const vocab = uniqueVocab(items, helper);
  const due: QueueEntry[] = [];
  const ahead: QueueEntry[] = [];
  const fresh: QueueEntry[] = [];
  let later = 0;
  let nextDue: number | undefined;

  for (const item of vocab) {
    for (const direction of ['recognize', 'produce'] as const) {
      const card = cards.get(cardId(item.id, direction));
      if (!card) continue;
      const entry = { id: card.id, item, direction, card };
      const learning = card.state === State.Learning || card.state === State.Relearning;
      if (card.due <= now) due.push(entry);
      else if (learning && card.due <= now + LEARN_AHEAD) ahead.push(entry);
      else {
        if (learning) later++;
        nextDue = nextDue === undefined ? card.due : Math.min(nextDue, card.due);
      }
    }
  }

  for (const item of vocab) {
    if (fresh.length >= newRemaining) break;
    const recognize = cards.get(cardId(item.id, 'recognize'));
    if (!recognize) fresh.push({ id: cardId(item.id, 'recognize'), item, direction: 'recognize' });
    else if (recognize.state === State.Review && !cards.has(cardId(item.id, 'produce')))
      fresh.push({ id: cardId(item.id, 'produce'), item, direction: 'produce' });
  }

  due.sort((a, b) => a.card!.due - b.card!.due);
  ahead.sort((a, b) => a.card!.due - b.card!.due);
  // Learn-ahead cards only when nothing else is waiting; otherwise they are "next".
  const nothingElse = due.length === 0 && fresh.length === 0;
  const queueDue = nothingElse ? ahead : due;
  if (!nothingElse) for (const e of ahead) nextDue = nextDue === undefined ? e.card!.due : Math.min(nextDue, e.card!.due);
  return { due: queueDue, fresh, later, nextDue };
}

/** The card to show now, or undefined when the session is finished. */
export function nextCard(queue: Queue): QueueEntry | undefined {
  return queue.due[0] ?? queue.fresh[0];
}

/** Start of the learning day containing `now` (local time, DAY_START_HOUR). */
export function dayStart(now: number): number {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), DAY_START_HOUR);
  if (d.getTime() < start.getTime()) start.setDate(start.getDate() - 1);
  return start.getTime();
}

/** Cards first answered today; `filter` selects flashcards or drills. */
export function introducedToday(
  cards: Iterable<StoredCard>,
  now: number,
  filter: (c: StoredCard) => boolean = (c) => isFlashcard(c.direction)
): number {
  const start = dayStart(now);
  let n = 0;
  for (const c of cards) if (c.introducedAt >= start && filter(c)) n++;
  return n;
}

export interface Progress {
  /** vocabulary items with cards */
  total: number;
  /** items whose recognize card was answered at least once */
  started: number;
  /** items whose both cards are in long-term review */
  learned: number;
}

export function progressFor(items: Item[], cards: Map<string, StoredCard>, helper: string): Progress {
  const vocab = uniqueVocab(items, helper);
  let started = 0;
  let learned = 0;
  for (const item of vocab) {
    const r = cards.get(cardId(item.id, 'recognize'));
    const p = cards.get(cardId(item.id, 'produce'));
    if (r) started++;
    if (r?.state === State.Review && p?.state === State.Review) learned++;
  }
  return { total: vocab.length, started, learned };
}

/** Number of cards due on each of the next `days` learning days (index 0 = today, incl. overdue). */
export function forecast(cards: Iterable<StoredCard>, now: number, days = 7): number[] {
  const out = new Array(days).fill(0);
  const start = dayStart(now);
  for (const c of cards) {
    const idx = c.due <= now ? 0 : Math.round((dayStart(c.due) - start) / 86_400_000);
    if (idx >= 0 && idx < days) out[idx]++;
  }
  return out;
}
