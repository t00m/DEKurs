import { describe, expect, it } from 'vitest';
import type { Exercise, Item, Noun, Verb } from '#lib/content/types';
import { applyReview, Rating, State, type StoredCard } from '#lib/review/scheduler';
import { check, combine, gapAnswers, gradeFor, normalize } from './check';
import {
  buildDrillQueue,
  clozeParts,
  declensionAsk,
  drillKinds,
  nextDrill,
  orderTask,
  perfekt,
  presentPerson,
  type DrillEntry
} from './drills';

const T0 = new Date(2026, 10, 30, 10, 0).getTime();

const glas: Noun = {
  id: 'noun.glas', type: 'noun', lemma: 'Glas', gender: 'n', article: 'das', plural: 'Gläser',
  translations: { en: 'glass' }, tags: [], headword: 'das Glas',
  examples: [{ de: 'Ein Glas Wasser, bitte.', en: 'A glass of water, please.' }],
  declension: {
    nom: { sg: 'das Glas', pl: 'die Gläser' }, akk: { sg: 'das Glas', pl: 'die Gläser' },
    dat: { sg: 'dem Glas', pl: 'den Gläsern' }, gen: { sg: 'des Glases', pl: 'der Gläser' }
  }
};
const milch: Noun = { ...glas, id: 'noun.milch', lemma: 'Milch', gender: 'f', article: 'die', plural: undefined, declension: undefined, examples: [], headword: 'die Milch' };
const mitnehmen: Verb = {
  id: 'verb.mitnehmen', type: 'verb', infinitive: 'mitnehmen', separable_prefix: 'mit', auxiliary: 'haben',
  partizip2: 'mitgenommen', praeteritum: 'nahm mit', reflexive: false, irregular: true,
  present: { ich: 'nehme mit', du: 'nimmst mit', er: 'nimmt mit', wir: 'nehmen mit', ihr: 'nehmt mit', sie: 'nehmen mit' },
  translations: { en: 'to take away' }, examples: [], tags: [], headword: 'mitnehmen'
};
const gehen: Verb = { ...mitnehmen, id: 'verb.gehen', infinitive: 'gehen', separable_prefix: undefined, auxiliary: 'sein', partizip2: 'gegangen', headword: 'gehen' };
const cloze: Exercise = {
  id: 'exercise.x-cloze-1', type: 'exercise', kind: 'cloze', items: [], translations: { en: 'I would like a waffle and a cocoa.' },
  text: 'Ich hätte gern {{eine}} Waffel und {{einen|nen}} Kakao.', options: [], tags: [], headword: ''
};
const grammar = { id: 'grammar.g', type: 'grammar', title: { de: 'G' }, body: '', examples: [], tables: [], related: [], tags: [], headword: 'G' } as Item;

describe('check (German-aware)', () => {
  it('accepts exact answers, ignoring spaces and final punctuation', () => {
    expect(check('  nimmst   mit ', ['nimmst mit']).verdict).toBe('correct');
    expect(check('Ich nehme einen Tee.', ['Ich nehme einen Tee']).verdict).toBe('correct');
    expect(normalize('„Hallo“')).toBe('"Hallo"');
  });

  it('marks wrong capitalisation as almost', () => {
    expect(check('gläser', ['Gläser'])).toMatchObject({ verdict: 'almost', reason: 'case' });
  });

  it('accepts the standard transcription of umlauts and ß as almost', () => {
    expect(check('Glaeser', ['Gläser'])).toMatchObject({ verdict: 'almost', reason: 'umlaut' });
    expect(check('Strasse', ['Straße'])).toMatchObject({ verdict: 'almost', reason: 'eszett' });
  });

  it('a missing umlaut is wrong: it is often the grammar itself', () => {
    expect(check('Mutter', ['Mütter']).verdict).toBe('wrong');
    expect(check('hatte', ['hätte']).verdict).toBe('wrong');
    expect(check('Glaser', ['Gläser']).verdict).toBe('wrong');
  });

  it('has no typo tolerance: one letter is often the grammar mistake', () => {
    expect(check('eine', ['einen']).verdict).toBe('wrong');
    expect(check('nimmt mit', ['nimmst mit']).verdict).toBe('wrong');
    expect(check('dem', ['den']).verdict).toBe('wrong');
  });

  it('takes the best of several accepted answers', () => {
    expect(check('nen', gapAnswers('einen|nen'))).toMatchObject({ verdict: 'correct', expected: 'nen' });
    expect(check('', ['x']).verdict).toBe('wrong');
  });

  it('combines parts and maps verdicts to FSRS grades', () => {
    expect(combine([check('eine', ['eine']), check('Einen', ['einen'])])).toBe('almost');
    expect(combine([check('eine', ['eine']), check('ein', ['einen'])])).toBe('wrong');
    expect(gradeFor('correct')).toBe(Rating.Good);
    expect(gradeFor('almost')).toBe(Rating.Hard);
    expect(gradeFor('wrong')).toBe(Rating.Again);
  });
});

describe('drill generation', () => {
  it('derives drill kinds from the data', () => {
    expect(drillKinds(glas)).toEqual(['article', 'plural', 'declension', 'order']);
    expect(drillKinds(milch)).toEqual(['article']); // no plural, no example
    expect(drillKinds(mitnehmen)).toEqual(['present', 'perfekt']);
    expect(drillKinds(cloze)).toEqual(['exercise']);
    expect(drillKinds(grammar)).toEqual([]);
  });

  it('perfekt uses the right auxiliary', () => {
    expect(perfekt(mitnehmen)).toBe('hat mitgenommen');
    expect(perfekt(gehen)).toBe('ist gegangen');
  });

  it('asks a different person on the next review', () => {
    const entry: DrillEntry = { id: 'verb.mitnehmen::present', item: mitnehmen, kind: 'present' };
    const first = presentPerson(entry);
    const card = applyReview(undefined, entry.id, Rating.Good, T0, { retention: 0.9 });
    expect(presentPerson({ ...entry, card })).not.toEqual(first);
    expect(presentPerson(entry)).toEqual(first); // deterministic
  });

  it('declension never asks the nominative singular (that is the prompt)', () => {
    for (let reps = 0; reps < 12; reps++) {
      const card = { fsrs: { reps } } as StoredCard;
      const ask = declensionAsk({ id: 'noun.glas::declension', item: glas, kind: 'declension', card })!;
      expect(ask.kase === 'nom' && ask.number === 'sg').toBe(false);
      expect(glas.declension![ask.kase][ask.number]).toBe(ask.answer);
    }
  });

  it('word order: shuffled tiles, solution, final punctuation separate', () => {
    const t = orderTask({ id: 'noun.glas::order', item: glas, kind: 'order' })!;
    expect(t.solution).toEqual(['Ein', 'Glas', 'Wasser,', 'bitte']);
    expect(t.end).toBe('.');
    expect([...t.tiles].sort()).toEqual([...t.solution].sort());
    expect(t.tiles).not.toEqual(t.solution);
  });

  it('cloze parts keep text and gaps with alternatives', () => {
    expect(clozeParts(cloze)).toEqual([
      { text: 'Ich hätte gern ' }, { text: '', answers: ['eine'] }, { text: ' Waffel und ' },
      { text: '', answers: ['einen', 'nen'] }, { text: ' Kakao.' }
    ]);
  });
});

describe('drill queue', () => {
  it('interleaves kinds within a lesson and respects the daily limit', () => {
    const q = buildDrillQueue([[glas, mitnehmen, cloze, milch]], new Map(), T0, 5);
    expect(q.fresh.map((e) => e.id)).toEqual([
      'noun.glas::article', 'verb.mitnehmen::present', 'exercise.x-cloze-1::exercise', 'noun.glas::plural', 'noun.glas::order'
    ]);
  });

  it('due drills come before new ones; flashcards are not drills', () => {
    const cards = new Map<string, StoredCard>();
    const c = applyReview(undefined, 'noun.glas::article', Rating.Good, T0 - 10 * 86_400_000, { retention: 0.9 });
    cards.set(c.id, c);
    const flash = applyReview(undefined, 'noun.glas::recognize', Rating.Good, T0 - 10 * 86_400_000, { retention: 0.9 });
    cards.set(flash.id, flash);
    const q = buildDrillQueue([[glas]], cards, T0, 10);
    expect(q.due.map((e) => e.id)).toEqual(['noun.glas::article']);
    expect(nextDrill(q)?.id).toBe('noun.glas::article');
    expect(q.fresh.map((e) => e.kind)).toEqual(['plural', 'order', 'declension']);
  });

  it('an item in two lessons is drilled once', () => {
    const q = buildDrillQueue([[milch], [milch]], new Map(), T0, 10);
    expect(q.fresh.map((e) => e.id)).toEqual(['noun.milch::article']);
  });

  it('learning drills come back early only when nothing else is left', () => {
    const cards = new Map<string, StoredCard>();
    const c = applyReview(undefined, 'noun.milch::article', Rating.Again, T0, { retention: 0.9 });
    expect(c.state).toBe(State.Learning);
    cards.set(c.id, c);
    expect(nextDrill(buildDrillQueue([[milch]], cards, T0, 10))?.id).toBe('noun.milch::article');
    expect(buildDrillQueue([[milch, glas]], cards, T0, 10).due).toEqual([]);
  });
});
