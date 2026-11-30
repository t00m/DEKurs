import { describe, expect, it } from 'vitest';
import type { Noun } from '#lib/content/types';
import { drillKinds } from '#lib/drills/drills';
import { compareWords, suggestedRating, suggestGrade } from './compare';

const model = 'Ich hätte gern einen Tee und ein Stück Kuchen, bitte.';

describe('compareWords', () => {
  it('everything right (case, punctuation and ae/ue transcriptions ignored)', () => {
    const c = compareWords('ich haette gern einen Tee und ein Stueck Kuchen bitte', model);
    expect(c.coverage).toBe(1);
    expect(c.precision).toBe(1);
    expect(suggestGrade(c)).toBe('good');
    expect(suggestedRating(c)).toBe(3);
  });

  it('marks missing and extra words in order', () => {
    const c = compareWords('Ich hätte gern Tee und ein großes Stück Kuchen', model);
    expect(c.model.filter((t) => t.mark === 'missing').map((t) => t.text)).toEqual(['einen', 'bitte']);
    expect(c.answer.filter((t) => t.mark === 'extra').map((t) => t.text)).toEqual(['großes']);
    expect(suggestGrade(c)).toBe('hard');
  });

  it('a missing umlaut is a different word', () => {
    const c = compareWords('Ich hatte gern einen Tee', 'Ich hätte gern einen Tee');
    expect(c.model.find((t) => t.mark === 'missing')?.text).toBe('hätte');
  });

  it('little in common → again; empty answer handled', () => {
    expect(suggestGrade(compareWords('Hallo', model))).toBe('again');
    const empty = compareWords('', model);
    expect(empty.coverage).toBe(0);
    expect(empty.answer).toEqual([]);
  });
});

describe('speak drill', () => {
  const noun: Noun = {
    id: 'noun.tee', type: 'noun', lemma: 'Tee', gender: 'm', article: 'der', plural: 'Tees',
    translations: { en: 'tea' }, tags: [], headword: 'der Tee', examples: [{ de: 'Ich nehme einen Tee.', en: "I'll have a tea." }]
  };
  it('is offered only with a microphone', () => {
    expect(drillKinds(noun)).not.toContain('speak');
    expect(drillKinds(noun, { microphone: true })).toContain('speak');
  });
});
