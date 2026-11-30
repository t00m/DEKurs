/**
 * Tap-to-gloss: find the vocabulary items of a unit in a German text, also in
 * inflected forms (Gläser, nimmst, getrunken), so a tap shows the word.
 *
 * Forms come only from the data (no stemming — German is too irregular):
 *   noun  lemma, plural, declension forms (without article)
 *   verb  infinitive, present forms, Präteritum, Partizip II
 *         (separable verbs: the conjugated part, e.g. "nimmt" of "nimmt mit")
 *   word  lemma; multi-word phrases match as a whole ("Was darf es sein?");
 *         article + noun phrases also without the article ("die Kosten"),
 *         phrases with a gap also by their start ("Das macht … Euro." → "Das macht")
 * Matching prefers the longest phrase, then an exact-case match (das Essen /
 * essen), then items from the text's glossary.
 */
import type { Item } from '#lib/content/types';

const ARTICLES = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines']);
const MAX_PHRASE = 6;
// letters incl. umlauts/ß, digits, inner hyphens and apostrophes
const WORD = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

export interface FormIndex {
  /** exact-case form → item ids (first is preferred) */
  exact: Map<string, string[]>;
  /** lower-case form → item ids */
  lower: Map<string, string[]>;
  longest: number;
}

export function words(text: string): string[] {
  return text.match(WORD) ?? [];
}

function add(index: FormIndex, form: string, id: string) {
  const toks = words(form);
  if (!toks.length) return;
  const key = toks.join(' ');
  for (const [map, k] of [
    [index.exact, key],
    [index.lower, key.toLowerCase()]
  ] as const) {
    const ids = map.get(k) ?? [];
    if (!ids.includes(id)) map.set(k, [...ids, id]);
  }
  index.longest = Math.max(index.longest, Math.min(toks.length, MAX_PHRASE));
}

function stripArticle(form: string): string {
  const toks = form.trim().split(/\s+/);
  return toks.length > 1 && ARTICLES.has(toks[0].toLowerCase()) ? toks.slice(1).join(' ') : form;
}

export function formsOf(item: Item): string[] {
  const out: string[] = [];
  if (item.type === 'noun') {
    out.push(item.lemma);
    if (item.plural) out.push(item.plural);
    if (item.declension)
      for (const c of Object.values(item.declension)) for (const f of [c.sg, c.pl]) if (f) out.push(stripArticle(f));
  } else if (item.type === 'verb') {
    const first = (f: string) => (item.separable_prefix ? f.split(/\s+/)[0] : f);
    out.push(item.infinitive, item.partizip2, first(item.praeteritum));
    for (const f of Object.values(item.present)) out.push(first(f));
  } else if (item.type === 'word') {
    const parts = item.lemma.split(/…|\.\.\./).filter((p) => words(p).length);
    out.push(parts.join(' '));
    const toks = words(parts[0] ?? '');
    // "Das macht … Euro." is also found as "Das macht"
    if (parts.length > 1 && toks.length >= 2) out.push(parts[0]);
    // "die Kosten" is also found as "Kosten"
    if (parts.length === 1 && toks.length === 2 && ARTICLES.has(toks[0].toLowerCase())) out.push(toks[1]);
  }
  return out;
}

const TYPE_RANK: Record<string, number> = { word: 0, noun: 1, verb: 2 };

/** Build the form index of the vocabulary in `items`; `preferred` (a text's glossary) wins ties. */
export function buildFormIndex(items: Iterable<Item>, preferred: string[] = []): FormIndex {
  const index: FormIndex = { exact: new Map(), lower: new Map(), longest: 1 };
  const pref = new Set(preferred);
  const sorted = [...items]
    .filter((i) => i.type === 'noun' || i.type === 'verb' || i.type === 'word')
    .sort((a, b) => Number(pref.has(b.id)) - Number(pref.has(a.id)) || TYPE_RANK[a.type] - TYPE_RANK[b.type]);
  for (const item of sorted) for (const f of formsOf(item)) add(index, f, item.id);
  return index;
}

export interface Match {
  /** index of the first and one-past-last token */
  start: number;
  end: number;
  itemId: string;
}

/** Longest-first matching over a token list. */
export function findMatches(tokens: string[], index: FormIndex): Match[] {
  const out: Match[] = [];
  let i = 0;
  while (i < tokens.length) {
    let found: Match | undefined;
    for (let n = Math.min(index.longest, tokens.length - i); n >= 1 && !found; n--) {
      const key = tokens.slice(i, i + n).join(' ');
      const id = index.exact.get(key)?.[0] ?? index.lower.get(key.toLowerCase())?.[0];
      if (id) found = { start: i, end: i + n, itemId: id };
    }
    if (found) {
      out.push(found);
      i = found.end;
    } else i++;
  }
  return out;
}

export interface Segment {
  text: string;
  itemId?: string;
}

/**
 * Split plain text into segments, marking glossed words/phrases. Separators
 * between the tokens of a phrase stay inside the marked segment.
 */
export function segment(text: string, index: FormIndex): Segment[] {
  const spans = [...text.matchAll(WORD)].map((m) => ({ from: m.index!, to: m.index! + m[0].length, tok: m[0] }));
  const matches = findMatches(
    spans.map((s) => s.tok),
    index
  );
  const out: Segment[] = [];
  let pos = 0;
  for (const m of matches) {
    const from = spans[m.start].from;
    const to = spans[m.end - 1].to;
    if (from > pos) out.push({ text: text.slice(pos, from) });
    out.push({ text: text.slice(from, to), itemId: m.itemId });
    pos = to;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}
