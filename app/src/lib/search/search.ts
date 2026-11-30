/**
 * Search across the course: texts and grammar topics (titles always, from
 * index.json; full text — German body, translations, questions, examples,
 * tables — for units on the device). Words are searched by the dictionary
 * (#lib/dictionary/dictionary.ts); this module covers everything else.
 *
 * Matching ignores case, umlauts and their transcriptions, ß/ss and
 * punctuation (the dictionary's `fold`). Every word of the query must occur
 * somewhere in the item (AND); a title match ranks above a body match.
 */
import { fold, levelOf, unitLevels } from '#lib/dictionary/dictionary';
import type { IndexEntry, Item, Level, LocalizedText, Manifest, UnitBundle } from '#lib/content/types';
import { plain } from '#lib/reading/lines';

export type DocType = 'text' | 'grammar';

/** One line of searchable text, with the language it is written in. */
export interface DocLine {
  text: string;
  lang: string;
}

export interface SearchDoc {
  id: string;
  type: DocType;
  title: LocalizedText;
  units: string[];
  level?: Level;
  /** false when only the title is known (unit not on the device) */
  full: boolean;
  lines: DocLine[];
  /** folded title (all languages) and folded full text */
  foldedTitle: string;
  foldedAll: string;
}

export interface Hit {
  doc: SearchDoc;
  /** 0 = title match, 1 = text match */
  rank: number;
  /** the line that matched best, for a snippet (absent for title matches) */
  line?: DocLine;
}

function linesOf(item: Item): DocLine[] {
  const out: DocLine[] = [];
  const add = (text: string | undefined, lang: string) => {
    for (const raw of (text ?? '').split('\n')) {
      const t = plain(raw);
      if (t) out.push({ text: t, lang });
    }
  };
  if (item.type === 'text') {
    add(item.body, 'de');
    for (const [lang, tr] of Object.entries(item.translations)) add(tr, lang);
    for (const q of item.questions) {
      for (const [lang, p] of Object.entries(q.prompt)) add(p, lang);
      add(q.answer, 'de');
    }
  } else if (item.type === 'grammar') {
    // grammar explanations are written in English (the default helper language)
    add(item.body, 'en');
    for (const ex of item.examples) for (const [lang, t] of Object.entries(ex)) add(t, lang);
    for (const table of item.tables) for (const row of table.rows) add(row.join(' · '), 'de');
  }
  return out;
}

function titleText(title: LocalizedText): string {
  return Object.values(title).join(' ');
}

/**
 * Searchable texts and grammar topics: every one in the index (title only),
 * with the full text of those in a downloaded unit.
 */
export function buildDocs(index: IndexEntry[], bundles: UnitBundle[], manifest?: Manifest | null): SearchDoc[] {
  const levels = unitLevels(manifest);
  const items = new Map<string, Item>();
  for (const b of bundles) for (const [id, item] of Object.entries(b.items)) if (!items.has(id)) items.set(id, item);
  const docs: SearchDoc[] = [];
  for (const e of index) {
    if (e.type !== 'text' && e.type !== 'grammar') continue;
    const item = items.get(e.id);
    const title = (item && 'title' in item ? item.title : e.title) ?? { de: e.headword };
    const lines = item ? linesOf(item) : [];
    docs.push({
      id: e.id,
      type: e.type,
      title,
      units: e.units,
      level: levelOf(e, levels),
      full: !!item,
      lines,
      foldedTitle: fold(titleText(title)),
      foldedAll: fold([titleText(title), ...lines.map((l) => l.text)].join(' '))
    });
  }
  return docs;
}

export function queryTerms(query: string): string[] {
  return fold(query).split(' ').filter(Boolean);
}

/** Texts and grammar topics containing every term of the query; title matches first. */
export function searchDocs(docs: SearchDoc[], query: string, type?: DocType | null): Hit[] {
  const terms = queryTerms(query);
  if (!terms.length) return [];
  const hits: Hit[] = [];
  for (const doc of docs) {
    if (type && doc.type !== type) continue;
    if (!terms.every((t) => doc.foldedAll.includes(t))) continue;
    const inTitle = terms.every((t) => doc.foldedTitle.includes(t));
    hits.push({ doc, rank: inTitle ? 0 : 1, line: inTitle ? undefined : bestLine(doc, terms) });
  }
  // stable: same rank keeps the index order (by id, i.e. by unit)
  return hits.map((h, i) => ({ h, i })).sort((a, b) => a.h.rank - b.h.rank || a.i - b.i).map((x) => x.h);
}

/** The line containing the most query terms (the first one on a tie). */
export function bestLine(doc: SearchDoc, terms: string[]): DocLine | undefined {
  let best: DocLine | undefined;
  let bestCount = 0;
  for (const line of doc.lines) {
    const f = fold(line.text);
    const n = terms.filter((t) => f.includes(t)).length;
    if (n > bestCount) {
      best = line;
      bestCount = n;
    }
  }
  return best;
}

export interface Piece {
  text: string;
  mark: boolean;
}

const WORD = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

/**
 * Split a line into pieces, marking the words that contain a query term,
 * and shorten long lines to a window around the first marked word.
 */
export function highlight(text: string, terms: string[], max = 160): Piece[] {
  let start = 0;
  let end = text.length;
  const marks: [number, number][] = [];
  for (const m of text.matchAll(WORD)) {
    const f = fold(m[0]);
    if (terms.some((t) => f.includes(t))) marks.push([m.index!, m.index! + m[0].length]);
  }
  if (text.length > max) {
    const first = marks[0]?.[0] ?? 0;
    start = Math.max(0, Math.min(first - Math.floor(max / 3), text.length - max));
    end = Math.min(text.length, start + max);
    // whole words at the edges
    if (start > 0) start = text.indexOf(' ', start) + 1 || start;
    if (end < text.length) end = text.lastIndexOf(' ', end) > start ? text.lastIndexOf(' ', end) : end;
  }
  const pieces: Piece[] = [];
  if (start > 0) pieces.push({ text: '… ', mark: false });
  let pos = start;
  for (const [a, b] of marks) {
    if (b <= start || a >= end) continue;
    if (a > pos) pieces.push({ text: text.slice(pos, a), mark: false });
    pieces.push({ text: text.slice(Math.max(a, pos), Math.min(b, end)), mark: true });
    pos = Math.min(b, end);
  }
  if (pos < end) pieces.push({ text: text.slice(pos, end), mark: false });
  if (end < text.length) pieces.push({ text: ' …', mark: false });
  return pieces;
}
