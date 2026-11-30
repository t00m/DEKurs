import { describe, expect, it } from 'vitest';
import { DekursDB } from '#lib/content/db';
import type { Item, Noun, Verb } from '#lib/content/types';
import {
  buildQueue,
  dayStart,
  forecast,
  introducedToday,
  LEARN_AHEAD,
  nextCard,
  progressFor,
  type QueueInput
} from './queue';
import { applyReview, cardId, previewDue, Rating, replay, State, type StoredCard } from './scheduler';
import { loadCards, rebuildCards, recordReview, reviewsSince } from './store';

const OPTS = { retention: 0.9 };
const T0 = new Date(2026, 10, 30, 10, 0).getTime(); // 30 Nov 2026 10:00 local
const MIN = 60_000;
const DAY = 86_400_000;

function noun(id: string, en = id): Noun {
  return {
    id: `noun.${id}`, type: 'noun', lemma: id[0].toUpperCase() + id.slice(1), gender: 'm', article: 'der',
    plural: undefined, translations: { en }, examples: [], tags: [], headword: `der ${id}`
  };
}
const verb: Verb = {
  id: 'verb.trinken', type: 'verb', infinitive: 'trinken', auxiliary: 'haben', partizip2: 'getrunken',
  praeteritum: 'trank', present: { ich: 'trinke', du: 'trinkst', er: 'trinkt', wir: 'trinken', ihr: 'trinkt', sie: 'trinken' },
  reflexive: false, irregular: true, translations: { en: 'to drink' }, examples: [], tags: [], headword: 'trinken'
};
const grammar = { id: 'grammar.x', type: 'grammar', title: { de: 'X' }, body: '', examples: [], tables: [], related: [], tags: [], headword: 'X' } as Item;
const untranslated = { ...noun('ohne'), translations: {} };

function input(items: Item[], cards = new Map<string, StoredCard>(), extra: Partial<QueueInput> = {}): QueueInput {
  return { items, cards, now: T0, newRemaining: 10, helper: 'en', ...extra };
}

function answer(cards: Map<string, StoredCard>, id: string, rating: Rating.Again | Rating.Hard | Rating.Good | Rating.Easy, now: number) {
  const c = applyReview(cards.get(id), id, rating, now, OPTS);
  cards.set(id, c);
  return c;
}

describe('scheduler', () => {
  it('schedules a new card and keeps the first-review time', () => {
    const c = applyReview(undefined, cardId('noun.tisch', 'recognize'), Rating.Good, T0, OPTS);
    expect(c.itemId).toBe('noun.tisch');
    expect(c.direction).toBe('recognize');
    expect(c.state).toBe(State.Learning);
    expect(c.due).toBeGreaterThan(T0);
    expect(c.introducedAt).toBe(T0);
    const again = applyReview(c, c.id, Rating.Good, c.due, OPTS);
    expect(again.introducedAt).toBe(T0);
    expect(again.state).toBe(State.Review);
  });

  it('previews a later due date for better answers', () => {
    const p = previewDue(undefined, T0, OPTS);
    expect(p[Rating.Again]).toBeLessThanOrEqual(p[Rating.Hard]);
    expect(p[Rating.Hard]).toBeLessThanOrEqual(p[Rating.Good]);
    expect(p[Rating.Good]).toBeLessThan(p[Rating.Easy]);
  });

  it('replaying the log gives exactly the cached cards (needed for sync)', () => {
    const cards = new Map<string, StoredCard>();
    const events = [];
    let t = T0;
    for (const [id, r] of [
      ['noun.a::recognize', Rating.Good], ['noun.b::recognize', Rating.Again], ['noun.a::recognize', Rating.Good],
      ['noun.b::recognize', Rating.Good], ['noun.a::recognize', Rating.Again], ['noun.a::recognize', Rating.Easy]
    ] as const) {
      answer(cards, id, r, t);
      events.push({ cardId: id, ts: t, rating: r, deviceId: 'd' });
      t += 3 * DAY;
    }
    // order of events must not matter (logs from several devices)
    expect(replay([...events].reverse(), OPTS)).toEqual(cards);
  });
});

describe('queue', () => {
  it('only vocabulary with a translation becomes cards', () => {
    const q = buildQueue(input([grammar, untranslated, noun('tisch'), verb]));
    expect(q.fresh.map((e) => e.id)).toEqual(['noun.tisch::recognize', 'verb.trinken::recognize']);
  });

  it('introduces new cards in course order, once per item, up to the daily limit', () => {
    const items = [noun('a'), noun('b'), noun('a'), noun('c')];
    expect(buildQueue(input(items, undefined, { newRemaining: 2 })).fresh.map((e) => e.item.id)).toEqual(['noun.a', 'noun.b']);
    expect(buildQueue(input(items, undefined, { newRemaining: 0 })).fresh).toEqual([]);
  });

  it('introduces the produce card only after the recognize card graduated', () => {
    const cards = new Map<string, StoredCard>();
    const first = answer(cards, 'noun.a::recognize', Rating.Good, T0); // learning
    expect(buildQueue(input([noun('a'), noun('b')], cards, { now: T0 })).fresh.map((e) => e.id)).toEqual(['noun.b::recognize']);
    answer(cards, 'noun.a::recognize', Rating.Good, first.due); // graduates to review
    const q = buildQueue(input([noun('a')], cards, { now: T0 + 10 * DAY }));
    expect(q.fresh.map((e) => e.id)).toEqual(['noun.a::produce']);
  });

  it('shows due cards first, most overdue first', () => {
    const cards = new Map<string, StoredCard>();
    answer(cards, 'noun.a::recognize', Rating.Good, T0 - 3 * DAY);
    answer(cards, 'noun.b::recognize', Rating.Good, T0 - 5 * DAY);
    const q = buildQueue(input([noun('a'), noun('b'), noun('c')], cards));
    expect(q.due.map((e) => e.id)).toEqual(['noun.b::recognize', 'noun.a::recognize']);
    expect(nextCard(q)?.id).toBe('noun.b::recognize');
  });

  it('shows learning cards early only when nothing else is left', () => {
    const cards = new Map<string, StoredCard>();
    const c = answer(cards, 'noun.a::recognize', Rating.Again, T0); // due in ~1 min
    expect(c.due - T0).toBeLessThan(LEARN_AHEAD);
    const withNew = buildQueue(input([noun('a'), noun('b')], cards, { now: T0 }));
    expect(withNew.due).toEqual([]);
    expect(nextCard(withNew)?.id).toBe('noun.b::recognize'); // new cards first
    const nothingElse = buildQueue(input([noun('a')], cards, { now: T0, newRemaining: 0 }));
    expect(nextCard(nothingElse)?.id).toBe('noun.a::recognize');
  });

  it('reports when the next card is due', () => {
    const cards = new Map<string, StoredCard>();
    const c = answer(cards, 'noun.a::recognize', Rating.Easy, T0);
    const q = buildQueue(input([noun('a')], cards, { newRemaining: 0 }));
    expect(nextCard(q)).toBeUndefined();
    expect(q.nextDue).toBe(c.due);
  });
});

describe('days, progress and forecast', () => {
  it('the learning day starts at 04:00', () => {
    const late = new Date(2026, 10, 30, 2, 30).getTime();
    expect(new Date(dayStart(late)).getDate()).toBe(29);
    expect(new Date(dayStart(T0)).getHours()).toBe(4);
  });

  it('counts cards introduced today', () => {
    const cards = new Map<string, StoredCard>();
    answer(cards, 'noun.a::recognize', Rating.Good, T0 - DAY);
    answer(cards, 'noun.b::recognize', Rating.Good, T0);
    answer(cards, 'noun.a::recognize', Rating.Good, T0); // reviewing an old card is not "new"
    expect(introducedToday(cards.values(), T0 + MIN)).toBe(1);
  });

  it('progress counts started and learned items', () => {
    const cards = new Map<string, StoredCard>();
    let t = T0;
    for (let i = 0; i < 4; i++) {
      answer(cards, 'noun.a::recognize', Rating.Good, t);
      answer(cards, 'noun.a::produce', Rating.Good, t);
      t += 2 * DAY;
    }
    answer(cards, 'noun.b::recognize', Rating.Again, T0);
    expect(progressFor([noun('a'), noun('b'), noun('c'), grammar], cards, 'en')).toEqual({ total: 3, started: 2, learned: 1 });
  });

  it('forecast puts overdue cards on today', () => {
    const cards = new Map<string, StoredCard>();
    answer(cards, 'noun.a::recognize', Rating.Good, T0 - 10 * DAY); // overdue
    const c = answer(cards, 'noun.b::recognize', Rating.Easy, T0); // a few days ahead
    const f = forecast(cards.values(), T0, 30);
    expect(f[0]).toBe(1);
    expect(f.reduce((a, b) => a + b, 0)).toBe(2);
    expect(f[Math.round((dayStart(c.due) - dayStart(T0)) / DAY)]).toBe(1);
  });
});

describe('store', () => {
  it('records answers atomically and can rebuild cards from the log', async () => {
    const db = new DekursDB(`review-${Math.random()}`);
    const id = 'noun.a::recognize';
    let card = await recordReview(db, undefined, id, Rating.Good, T0, OPTS);
    card = await recordReview(db, card, id, Rating.Good, card.due, OPTS);
    const cached = await loadCards(db);
    expect(cached.get(id)).toEqual(card);
    expect(await reviewsSince(db, T0)).toBe(2);
    const events = await db.reviews.toArray();
    expect(new Set(events.map((e) => e.deviceId)).size).toBe(1);

    await db.cards.clear();
    expect(await rebuildCards(db, OPTS)).toBe(1);
    expect((await loadCards(db)).get(id)).toEqual(card);
  });
});
