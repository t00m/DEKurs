import { describe, expect, it } from 'vitest';
import type { IndexEntry, Manifest } from '#lib/content/types';
import { buildEntries, byLetter, counts, filterEntries, fold } from './dictionary';

const index: IndexEntry[] = [
  { id: 'noun.strasse', type: 'noun', headword: 'die Straße', level: 'A1', units: ['u1'], article: 'die', plural: 'Straßen', translations: { en: 'street' } },
  { id: 'noun.apfel', type: 'noun', headword: 'der Apfel', level: 'A1', units: ['u1'], article: 'der', plural: 'Äpfel', translations: { en: 'apple' } },
  { id: 'verb.duerfen', type: 'verb', headword: 'dürfen', level: 'A2', units: ['u2'], translations: { en: 'to be allowed to' } },
  { id: 'word.schnell', type: 'word', headword: 'schnell', units: ['u2'], pos: 'adjective', translations: { en: 'fast, quick' } },
  { id: 'word.aber', type: 'word', headword: 'aber', level: 'A1', units: ['u1'], pos: 'conjunction', translations: { en: 'but' } },
  { id: 'word.aerger', type: 'word', headword: 'ärgerlich', level: 'A1', units: ['u1'], pos: 'adjective', translations: { en: 'annoying' } },
  { id: 'grammar.x', type: 'grammar', headword: 'Dativ', level: 'A1', units: ['u1'], title: { de: 'Dativ' } },
  { id: 'exercise.u1-1', type: 'exercise', headword: 'Ich …', level: 'A1', units: ['u1'] }
];
const manifest = { units: [{ id: 'u1', level: 'A1' }, { id: 'u2', level: 'A2' }] } as unknown as Manifest;
const entries = buildEntries(index, manifest);
const ids = (list: { id: string }[]) => list.map((e) => e.id);

describe('fold', () => {
  it('ignores case, umlauts, their transcriptions and ß', () => {
    expect(fold('Dürfen')).toBe(fold('duerfen'));
    expect(fold('Dürfen')).toBe(fold('durfen'));
    expect(fold('Straße')).toBe(fold('STRASSE'));
    expect(fold('Ab wann …?')).toBe('ab wann');
  });
});

describe('buildEntries', () => {
  it('keeps nouns, verbs and words, sorted A–Z without the article', () => {
    expect(ids(entries)).toEqual(['word.aber', 'noun.apfel', 'word.aerger', 'verb.duerfen', 'word.schnell', 'noun.strasse']);
    expect(entries.find((e) => e.id === 'noun.apfel')).toMatchObject({ article: 'der', lemma: 'Apfel', category: 'noun', letter: 'A' });
  });

  it('takes the level of the units when the item has none', () => {
    expect(entries.find((e) => e.id === 'word.schnell')?.level).toBe('A2');
  });
});

describe('filterEntries', () => {
  it('filters by part of speech and level', () => {
    expect(ids(filterEntries(entries, { category: 'adjective' }))).toEqual(['word.aerger', 'word.schnell']);
    expect(ids(filterEntries(entries, { category: 'adjective', level: 'A1' }))).toEqual(['word.aerger']);
  });

  it('finds German headwords and plurals, with or without umlauts', () => {
    expect(ids(filterEntries(entries, { query: 'durfen' }))).toEqual(['verb.duerfen']);
    expect(ids(filterEntries(entries, { query: 'Strasse' }))).toEqual(['noun.strasse']);
    expect(ids(filterEntries(entries, { query: 'äpfel' }))).toEqual(['noun.apfel']);
  });

  it('finds translations, German matches first', () => {
    expect(ids(filterEntries(entries, { query: 'quick' }))).toEqual(['word.schnell']);
    expect(ids(filterEntries(entries, { query: 'a' }))[0]).toBe('word.aber');
  });
});

describe('counts and letters', () => {
  it('counts categories within the selected level', () => {
    const c = counts(entries, { level: 'A1' });
    expect(c.categories.get('adjective')).toBe(1);
    expect(c.levels.get('A2')).toBe(2);
  });

  it('groups by first letter, umlauts under their base letter', () => {
    expect(byLetter(entries).map(([l, list]) => `${l}${list.length}`)).toEqual(['A3', 'D1', 'S2']);
  });
});
