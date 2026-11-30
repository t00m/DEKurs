/**
 * Word-by-word comparison of a learner's sentence with a model sentence
 * (free-text answers, and what speech recognition understood).
 *
 * Words are compared case-insensitively and with the usual transcriptions
 * (ae/oe/ue for ä/ö/ü, ss for ß) treated as equal; punctuation is ignored.
 * A *missing* umlaut is a different word (Mutter/Mütter), as in check.ts.
 * The result is a longest-common-subsequence alignment.
 */

export type Mark = 'match' | 'missing' | 'extra';

export interface Token {
  text: string;
  mark: Mark;
}

export interface Comparison {
  /** model words: match or missing */
  model: Token[];
  /** learner words: match or extra */
  answer: Token[];
  /** share of model words the learner wrote, 0–1 */
  coverage: number;
  /** share of learner words that are in the model, 0–1 */
  precision: number;
}

const WORD = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

export function tokens(text: string): string[] {
  return text.normalize('NFC').match(WORD) ?? [];
}

export function key(word: string): string {
  return word.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

export function compareWords(answer: string, model: string): Comparison {
  const a = tokens(answer);
  const m = tokens(model);
  const ak = a.map(key);
  const mk = m.map(key);
  // LCS table
  const L: number[][] = Array.from({ length: a.length + 1 }, () => new Array(m.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = m.length - 1; j >= 0; j--)
      L[i][j] = ak[i] === mk[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const answerMarks: Mark[] = a.map(() => 'extra');
  const modelMarks: Mark[] = m.map(() => 'missing');
  let i = 0;
  let j = 0;
  while (i < a.length && j < m.length) {
    if (ak[i] === mk[j]) {
      answerMarks[i++] = 'match';
      modelMarks[j++] = 'match';
    } else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  const matched = L[0][0];
  return {
    model: m.map((text, k) => ({ text, mark: modelMarks[k] })),
    answer: a.map((text, k) => ({ text, mark: answerMarks[k] })),
    coverage: m.length ? matched / m.length : 0,
    precision: a.length ? matched / a.length : 0
  };
}

/** Rating values (ts-fsrs): Again 1, Hard 2, Good 3 — the suggestion as a grade. */
export function suggestedRating(c: Comparison): 1 | 2 | 3 {
  return ({ again: 1, hard: 2, good: 3 } as const)[suggestGrade(c)];
}

/**
 * A suggestion for self-grading (the learner decides):
 * everything right → Good; small differences → Hard; otherwise Again.
 */
export function suggestGrade(c: Comparison): 'again' | 'hard' | 'good' {
  const score = Math.min(c.coverage, c.precision);
  if (score >= 0.999) return 'good';
  if (score >= 0.75) return 'hard';
  return 'again';
}
