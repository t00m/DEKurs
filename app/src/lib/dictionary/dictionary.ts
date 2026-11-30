/**
 * The dictionary ("Words"): every noun, verb and other word of the course,
 * from index.json, browsable by part of speech and level, searchable in
 * German and in the helper language.
 */
import type { IndexEntry, Level, Manifest, Translations } from '#lib/content/types';

/** Part of speech: nouns and verbs, plus the `pos` of other words. */
export type Category =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'preposition'
  | 'conjunction'
  | 'particle'
  | 'numeral'
  | 'interjection'
  | 'phrase';

export const CATEGORIES: Category[] = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'particle',
  'numeral',
  'interjection',
  'phrase'
];

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export interface Entry {
  id: string;
  category: Category;
  level?: Level;
  /** article for nouns (der/die/das) */
  article?: string;
  /** headword without the article */
  lemma: string;
  plural?: string;
  translations: Translations;
  units: string[];
  /** first letter for A–Z groups (umlauts under their base letter) */
  letter: string;
  /** folded German and translation text for searching */
  de: string;
  tr: string;
}

export function isCategory(value: string | null | undefined): value is Category {
  return !!value && (CATEGORIES as string[]).includes(value);
}

export function isLevel(value: string | null | undefined): value is Level {
  return !!value && (LEVELS as string[]).includes(value);
}

/**
 * Fold text for searching: case, umlauts and their transcriptions, ß/ss,
 * accents and punctuation are ignored ("Strasse" finds "Straße",
 * "durfen" and "duerfen" find "dürfen").
 */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/([aou])e/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

function letterOf(lemma: string): string {
  const first = fold(lemma).charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : '#';
}

/** unit id → level, from the manifest */
export function unitLevels(manifest?: Manifest | null): Map<string, Level> {
  return new Map((manifest?.units ?? []).map((u) => [u.id, u.level]));
}

/** Level of an index entry: its own, or else the lowest level of the units using it. */
export function levelOf(e: IndexEntry, unitLevels: Map<string, Level>): Level | undefined {
  if (e.level) return e.level;
  const levels = e.units.map((u) => unitLevels.get(u)).filter((l): l is Level => !!l);
  return levels.sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b))[0];
}

/** Build the dictionary from the course index, sorted A–Z by headword (article ignored). */
export function buildEntries(index: IndexEntry[], manifest?: Manifest | null): Entry[] {
  const levels = unitLevels(manifest);
  const entries: Entry[] = [];
  for (const e of index) {
    if (e.type !== 'noun' && e.type !== 'verb' && e.type !== 'word') continue;
    const category = e.type === 'word' ? e.pos : e.type;
    if (!isCategory(category)) continue;
    const lemma = e.article && e.headword.startsWith(`${e.article} `) ? e.headword.slice(e.article.length + 1) : e.headword;
    const translations = e.translations ?? {};
    entries.push({
      id: e.id,
      category,
      level: levelOf(e, levels),
      article: e.article,
      lemma,
      plural: e.plural,
      translations,
      units: e.units,
      letter: letterOf(lemma),
      de: fold([lemma, e.plural ?? ''].join(' ')),
      tr: fold(Object.values(translations).join(' '))
    });
  }
  return entries.sort((a, b) => collator.compare(a.lemma, b.lemma) || collator.compare(a.article ?? '', b.article ?? ''));
}

export interface Filter {
  query?: string;
  category?: Category | null;
  level?: Level | null;
}

function startsWord(haystack: string, needle: string): boolean {
  return haystack.startsWith(needle) || haystack.includes(` ${needle}`);
}

/**
 * Entries matching the filter. With a query, German matches come first
 * (headword starting with the query, then a word of it starting with it,
 * then anywhere), then matches in the translation; A–Z inside each group.
 */
export function filterEntries(entries: Entry[], filter: Filter): Entry[] {
  const q = fold(filter.query ?? '');
  const selected = entries.filter(
    (e) => (!filter.category || e.category === filter.category) && (!filter.level || e.level === filter.level)
  );
  if (!q) return selected;
  const rank = (e: Entry): number => {
    if (e.de.startsWith(q)) return 0;
    if (startsWord(e.de, q)) return 1;
    if (e.de.includes(q)) return 2;
    if (startsWord(e.tr, q)) return 3;
    if (e.tr.includes(q)) return 4;
    return -1;
  };
  return selected
    .map((e, i) => ({ e, r: rank(e), i }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.e);
}

/** How many entries each category and each level has (for the filter chips). */
export function counts(entries: Entry[], filter: Filter = {}): { categories: Map<Category, number>; levels: Map<Level, number> } {
  const categories = new Map<Category, number>();
  const levels = new Map<Level, number>();
  for (const e of entries) {
    if (!filter.level || e.level === filter.level) categories.set(e.category, (categories.get(e.category) ?? 0) + 1);
    if (e.level && (!filter.category || e.category === filter.category)) levels.set(e.level, (levels.get(e.level) ?? 0) + 1);
  }
  return { categories, levels };
}

/** Group sorted entries by first letter (A–Z browsing). */
export function byLetter(entries: Entry[]): [string, Entry[]][] {
  const groups: [string, Entry[]][] = [];
  for (const e of entries) {
    const last = groups.at(-1);
    if (last && last[0] === e.letter) last[1].push(e);
    else groups.push([e.letter, [e]]);
  }
  return groups;
}
