/**
 * Grammar drills generated from the course data, plus the hand-written
 * exercises made interactive. Each drill is an FSRS card (`<item id>::<kind>`)
 * in the same review log as the flashcards.
 *
 *   article     noun          der / die / das?                     choice
 *   plural      noun          die … (type the plural)              typed
 *   declension  noun + table  "Dativ Plural: …"                    typed
 *   present     verb          "du … (nehmen)"  → nimmst            typed
 *   perfekt     verb          "er/sie/es … (trinken)" → hat getrunken  typed
 *   order       example       put the words of a sentence in order tiles
 *   dictation   example       hear the sentence (speech), type it   typed
 *   speak       example       say the sentence, record it, compare with
 *                             the model voice, self-graded (needs a microphone)
 *                             — only when the device can speak German
 *   exercise    exercise      cloze (typed gaps) / choice / free text
 */
import type { Exercise, Item, Noun, Person, Verb } from '#lib/content/types';
import { LEARN_AHEAD } from '#lib/review/queue';
import { cardId, State, type DrillKind, type StoredCard } from '#lib/review/scheduler';
import { gapAnswers } from './check';

export const DEFAULT_NEW_DRILLS_PER_DAY = 10;

/** Round-robin order of kinds inside a lesson, for variety. */
const KIND_ORDER: DrillKind[] = ['article', 'present', 'exercise', 'plural', 'order', 'perfekt', 'dictation', 'speak', 'declension'];

const ORDER_MIN_WORDS = 3;
const ORDER_MAX_WORDS = 10;

export function orderSentence(item: Item): string | undefined {
  if (item.type !== 'noun' && item.type !== 'verb' && item.type !== 'word') return undefined;
  return item.examples
    .map((e) => e.de.trim())
    .find((s) => {
      const n = s.split(/\s+/).length;
      return n >= ORDER_MIN_WORDS && n <= ORDER_MAX_WORDS;
    });
}

export interface DrillOptions {
  /** the device can speak German (enables dictation) */
  speech?: boolean;
  /** the device can record audio (enables speaking practice) */
  microphone?: boolean;
}

export function drillKinds(item: Item, opts: DrillOptions = {}): DrillKind[] {
  const kinds: DrillKind[] = [];
  if (item.type === 'noun') {
    kinds.push('article');
    if (item.plural) kinds.push('plural');
    if (item.declension) kinds.push('declension');
  } else if (item.type === 'verb') {
    kinds.push('present', 'perfekt');
  } else if (item.type === 'exercise') {
    kinds.push('exercise');
  }
  if (orderSentence(item)) {
    kinds.push('order');
    if (opts.speech) kinds.push('dictation');
    if (opts.microphone) kinds.push('speak');
  }
  return kinds;
}

export interface DrillEntry {
  id: string;
  item: Item;
  kind: DrillKind;
  card?: StoredCard;
}

export interface DrillQueue {
  due: DrillEntry[];
  fresh: DrillEntry[];
  nextDue?: number;
}

/**
 * @param lessons items of each lesson, in course order (duplicates across lessons allowed)
 */
export function buildDrillQueue(
  lessons: Item[][],
  cards: Map<string, StoredCard>,
  now: number,
  newRemaining: number,
  opts: DrillOptions = {}
): DrillQueue {
  const seen = new Set<string>();
  const ordered: DrillEntry[] = [];
  for (const lesson of lessons) {
    const byKind = new Map<DrillKind, DrillEntry[]>();
    for (const item of lesson) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      for (const kind of drillKinds(item, opts)) {
        const id = cardId(item.id, kind);
        byKind.set(kind, [...(byKind.get(kind) ?? []), { id, item, kind, card: cards.get(id) }]);
      }
    }
    // interleave: one of each kind in turn
    for (let i = 0; ; i++) {
      let added = false;
      for (const kind of KIND_ORDER) {
        const e = byKind.get(kind)?.[i];
        if (e) {
          ordered.push(e);
          added = true;
        }
      }
      if (!added) break;
    }
  }

  const due: DrillEntry[] = [];
  const ahead: DrillEntry[] = [];
  const fresh: DrillEntry[] = [];
  let nextDue: number | undefined;
  for (const e of ordered) {
    if (!e.card) {
      if (fresh.length < newRemaining) fresh.push(e);
      continue;
    }
    // a dictation card is not shown on a device without German speech
    if (e.kind === 'dictation' && !opts.speech) continue;
    if (e.kind === 'speak' && !opts.microphone) continue;
    const learning = e.card.state === State.Learning || e.card.state === State.Relearning;
    if (e.card.due <= now) due.push(e);
    else if (learning && e.card.due <= now + LEARN_AHEAD) ahead.push(e);
    else nextDue = nextDue === undefined ? e.card.due : Math.min(nextDue, e.card.due);
  }
  due.sort((a, b) => a.card!.due - b.card!.due);
  ahead.sort((a, b) => a.card!.due - b.card!.due);
  const nothingElse = due.length === 0 && fresh.length === 0;
  if (!nothingElse) for (const e of ahead) nextDue = nextDue === undefined ? e.card!.due : Math.min(nextDue, e.card!.due);
  return { due: nothingElse ? ahead : due, fresh, nextDue };
}

export function nextDrill(q: DrillQueue): DrillEntry | undefined {
  return q.due[0] ?? q.fresh[0];
}

// ---------------------------------------------------------------- prompts

export const PERSONS: [Person, string][] = [
  ['ich', 'ich'],
  ['du', 'du'],
  ['er', 'er/sie/es'],
  ['wir', 'wir'],
  ['ihr', 'ihr'],
  ['sie', 'sie/Sie']
];

/** Small deterministic hash, so the same card + review count gives the same prompt. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The person asked changes with every review of the card. */
export function presentPerson(entry: DrillEntry): [Person, string] {
  const reps = entry.card?.fsrs.reps ?? 0;
  return PERSONS[(hash(entry.id) + reps * 5) % PERSONS.length];
}

export function perfekt(verb: Verb): string {
  return `${verb.auxiliary === 'sein' ? 'ist' : 'hat'} ${verb.partizip2}`;
}

const CASES = ['nom', 'akk', 'dat', 'gen'] as const;
export type Case = (typeof CASES)[number];

export function declensionAsk(entry: DrillEntry): { kase: Case; number: 'sg' | 'pl'; answer: string } | undefined {
  const noun = entry.item as Noun;
  if (!noun.declension) return undefined;
  const options = CASES.flatMap((kase) =>
    (['sg', 'pl'] as const)
      .filter((n) => noun.declension![kase][n])
      .map((number) => ({ kase, number, answer: noun.declension![kase][number]! }))
  ).filter((o) => o.kase !== 'nom' || o.number !== 'sg'); // the nominative singular is the prompt itself
  if (!options.length) return undefined;
  return options[(hash(entry.id) + (entry.card?.fsrs.reps ?? 0) * 3) % options.length];
}

export interface OrderTask {
  /** tiles in shuffled order (never the original order when avoidable) */
  tiles: string[];
  solution: string[];
  /** final punctuation, appended to the answer */
  end: string;
}

export function orderTask(entry: DrillEntry): OrderTask | undefined {
  const sentence = orderSentence(entry.item);
  if (!sentence) return undefined;
  const m = sentence.match(/^(.*?)([.!?…]*)$/)!;
  const solution = m[1].trim().split(/\s+/);
  const tiles = [...solution];
  let seed = hash(entry.id) + (entry.card?.fsrs.reps ?? 0);
  const rand = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0) % 1000) / 1000;
  for (let attempt = 0; attempt < 5; attempt++) {
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    if (tiles.join(' ') !== solution.join(' ')) break;
  }
  return { tiles, solution, end: m[2] };
}

/** Dictation is compared without punctuation and quotes (they are not heard). */
export function dictationText(text: string): string {
  return text.replace(/[.,;:!?…„“”"'‚‘’()–—-]/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface ClozePart {
  text: string;
  /** accepted answers when this part is a gap */
  answers?: string[];
}

export function clozeParts(exercise: Exercise): ClozePart[] {
  return (exercise.text ?? '')
    .split(/(\{\{[^{}]+\}\})/)
    .filter((p) => p !== '')
    .map((p) => {
      const gap = p.match(/^\{\{([^{}]+)\}\}$/);
      return gap ? { text: '', answers: gapAnswers(gap[1]) } : { text: p };
    });
}
