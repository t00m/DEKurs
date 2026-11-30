/**
 * German-aware checking of typed answers.
 *
 * Strict about grammar, lenient only about spelling conventions:
 * - correct: identical after normalising spaces, quotes and final punctuation
 * - almost:  only capitalisation differs, or umlauts/ß are written in the
 *            standard transcription (ae for ä, oe for ö, ue for ü, ss for ß)
 *            — shown to the learner, graded Hard
 *            A *missing* umlaut (a for ä) is wrong: the umlaut is often the
 *            grammar itself (Mutter/Mütter, hatte/hätte, wurde/würde).
 * - wrong:   anything else. There is deliberately no typo tolerance: in
 *            German grammar one letter is often the mistake
 *            (einen/eine, nimmst/nimmt, dem/den).
 */
import { Rating, type Grade } from '$lib/review/scheduler';

export type Verdict = 'correct' | 'almost' | 'wrong';
export type AlmostReason = 'case' | 'umlaut' | 'eszett';

export interface CheckResult {
  verdict: Verdict;
  reason?: AlmostReason;
  /** the accepted answer closest to what was typed (to show the learner) */
  expected: string;
}

export function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();
}

/** ä→ae, ö→oe, ü→ue, ß→ss (how German is written without special letters). */
function foldTranscribed(text: string): string {
  return text.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

function checkOne(given: string, expected: string): CheckResult {
  const g = normalize(given);
  const e = normalize(expected);
  if (g === e) return { verdict: 'correct', expected };
  const gl = g.toLowerCase();
  const el = e.toLowerCase();
  if (gl === el) return { verdict: 'almost', reason: 'case', expected };
  if (foldTranscribed(gl) === foldTranscribed(el)) {
    const reason: AlmostReason = /[äöü]/.test(el) || /[äöü]/.test(gl) ? 'umlaut' : 'eszett';
    return { verdict: 'almost', reason, expected };
  }
  return { verdict: 'wrong', expected };
}

const RANK: Record<Verdict, number> = { correct: 0, almost: 1, wrong: 2 };

/** Check a typed answer against all accepted answers; the best match wins. */
export function check(given: string, accepted: string[]): CheckResult {
  let best: CheckResult | undefined;
  for (const answer of accepted) {
    const r = checkOne(given, answer);
    if (!best || RANK[r.verdict] < RANK[best.verdict]) best = r;
    if (best.verdict === 'correct') break;
  }
  return best ?? { verdict: 'wrong', expected: '' };
}

/** Worst verdict of several parts (e.g. the gaps of one cloze sentence). */
export function combine(results: CheckResult[]): Verdict {
  return results.reduce<Verdict>((worst, r) => (RANK[r.verdict] > RANK[worst] ? r.verdict : worst), 'correct');
}

export function gradeFor(verdict: Verdict): Grade {
  return verdict === 'correct' ? Rating.Good : verdict === 'almost' ? Rating.Hard : Rating.Again;
}

/** Accepted answers of a cloze gap: {{einen|ein}} → ["einen", "ein"]. */
export function gapAnswers(gap: string): string[] {
  return gap.split('|').map((a) => a.trim()).filter(Boolean);
}
