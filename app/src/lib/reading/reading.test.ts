import { describe, expect, it } from 'vitest';
import type { Item, Noun, Verb, Word } from '#lib/content/types';
import { buildDrillQueue, dictationText, drillKinds } from '#lib/drills/drills';
import { applyReview, Rating, type StoredCard } from '#lib/review/scheduler';
import { buildFormIndex, findMatches, formsOf, segment, words } from './gloss';
import { alignLines, plain, textLines } from './lines';

const glas: Noun = {
  id: 'noun.glas', type: 'noun', lemma: 'Glas', gender: 'n', article: 'das', plural: 'Gläser',
  translations: { en: 'glass' }, tags: [], headword: 'das Glas', examples: [{ de: 'Ein Glas Wasser, bitte.', en: 'A glass of water, please.' }],
  declension: {
    nom: { sg: 'das Glas', pl: 'die Gläser' }, akk: { sg: 'das Glas', pl: 'die Gläser' },
    dat: { sg: 'dem Glas', pl: 'den Gläsern' }, gen: { sg: 'des Glases', pl: 'der Gläser' }
  }
};
const essenNoun: Noun = { ...glas, id: 'noun.essen', lemma: 'Essen', plural: undefined, declension: undefined, headword: 'das Essen', examples: [] };
const mitnehmen: Verb = {
  id: 'verb.mitnehmen', type: 'verb', infinitive: 'mitnehmen', separable_prefix: 'mit', auxiliary: 'haben',
  partizip2: 'mitgenommen', praeteritum: 'nahm mit', reflexive: false, irregular: true,
  present: { ich: 'nehme mit', du: 'nimmst mit', er: 'nimmt mit', wir: 'nehmen mit', ihr: 'nehmt mit', sie: 'nehmen mit' },
  translations: { en: 'to take away' }, examples: [], tags: [], headword: 'mitnehmen'
};
const nehmen: Verb = { ...mitnehmen, id: 'verb.nehmen', infinitive: 'nehmen', separable_prefix: undefined, partizip2: 'genommen', praeteritum: 'nahm',
  present: { ich: 'nehme', du: 'nimmst', er: 'nimmt', wir: 'nehmen', ihr: 'nehmt', sie: 'nehmen' }, headword: 'nehmen' };
const essenVerb: Verb = { ...nehmen, id: 'verb.essen', infinitive: 'essen', partizip2: 'gegessen', praeteritum: 'aß',
  present: { ich: 'esse', du: 'isst', er: 'isst', wir: 'essen', ihr: 'esst', sie: 'essen' }, headword: 'essen' };
const phrase: Word = { id: 'word.was-darf-es-sein', type: 'word', pos: 'phrase', lemma: 'Was darf es sein?', translations: { en: 'What can I get you?' }, examples: [], tags: [], headword: 'Was darf es sein?' };
const haetteGern: Word = { ...phrase, id: 'word.ich-haette-gern', lemma: 'Ich hätte gern …', headword: 'Ich hätte gern …' };
const grammar = { id: 'grammar.g', type: 'grammar', title: { de: 'G' }, body: '', examples: [], tables: [], related: [], tags: [], headword: 'G' } as Item;

describe('gloss: forms and matching', () => {
  it('collects inflected forms from the data', () => {
    expect(formsOf(glas)).toEqual(expect.arrayContaining(['Glas', 'Gläser', 'Gläsern', 'Glases']));
    expect(formsOf(mitnehmen)).toEqual(expect.arrayContaining(['mitnehmen', 'mitgenommen', 'nimmst', 'nimmt', 'nahm']));
    expect(formsOf(haetteGern)[0].trim()).toBe('Ich hätte gern');
    expect(formsOf(grammar)).toEqual([]);
  });

  it('finds words in inflected forms, including umlauts', () => {
    const idx = buildFormIndex([glas, nehmen]);
    const ids = (t: string) => segment(t, idx).filter((s) => s.itemId).map((s) => `${s.text}=${s.itemId}`);
    expect(ids('Zwei Gläser Wasser, bitte. Du nimmst den Tee.')).toEqual(['Gläser=noun.glas', 'nimmst=verb.nehmen']);
    expect(ids('Mit den Gläsern.')).toEqual(['Gläsern=noun.glas']);
  });

  it('prefers the longest phrase', () => {
    const idx = buildFormIndex([phrase, haetteGern, nehmen]);
    const segs = segment('Kellnerin: Was darf es sein? Anna: Ich hätte gern einen Tee.', idx).filter((s) => s.itemId);
    expect(segs.map((s) => s.text)).toEqual(['Was darf es sein', 'Ich hätte gern']);
  });

  it('finds phrases with a gap by their start, and article phrases without the article', () => {
    const dasMacht: Word = { ...phrase, id: 'word.das-macht', lemma: 'Das macht … Euro.', headword: 'Das macht … Euro.' };
    const kosten: Word = { ...phrase, id: 'word.die-kosten', lemma: 'die Kosten', headword: 'die Kosten' };
    const idx = buildFormIndex([dasMacht, kosten]);
    const segs = segment('Das macht zusammen zehn Euro. Die Kosten sind hoch. Kosten: zehn Euro.', idx).filter((s) => s.itemId);
    expect(segs.map((s) => `${s.text}=${s.itemId}`)).toEqual([
      'Das macht=word.das-macht', 'Die Kosten=word.die-kosten', 'Kosten=word.die-kosten'
    ]);
  });

  it('uses capitalisation to tell das Essen from essen, falls back to lower case', () => {
    const idx = buildFormIndex([essenVerb, essenNoun]);
    expect(findMatches(['Essen'], idx)[0].itemId).toBe('noun.essen');
    expect(findMatches(['essen'], idx)[0].itemId).toBe('verb.essen');
    expect(findMatches(['ESSEN'], idx)[0].itemId).toBeDefined();
  });

  it("the text's glossary wins ties between items with the same form", () => {
    expect(findMatches(['nimmst'], buildFormIndex([nehmen, mitnehmen]))[0].itemId).toBe('verb.nehmen');
    expect(findMatches(['nimmst'], buildFormIndex([nehmen, mitnehmen], ['verb.mitnehmen']))[0].itemId).toBe('verb.mitnehmen');
  });

  it('keeps every character of the text when segmenting', () => {
    const text = '„Ein Glas?“ – fragt Tom.';
    expect(segment(text, buildFormIndex([glas])).map((s) => s.text).join('')).toBe(text);
    expect(words('Kinder-Turnier, geht’s?')).toEqual(['Kinder-Turnier', 'geht’s']);
  });
});

describe('lines', () => {
  const body = '### Begrüßen\n**Anna:** Ich hätte gern einen *Kaffee*.\n\n- Sonst noch etwas?\nDas ist alles.';
  it('parses speakers, headings and bullets', () => {
    const lines = textLines(body);
    expect(lines.map((l) => [l.speaker, l.spoken, l.heading, l.bullet])).toEqual([
      [undefined, 'Begrüßen', true, false],
      ['Anna', 'Ich hätte gern einen Kaffee.', false, false],
      [undefined, 'Sonst noch etwas?', false, true],
      [undefined, 'Das ist alles.', false, false]
    ]);
    expect(lines[1].md).toBe('Ich hätte gern einen *Kaffee*.');
    expect(plain('[DW](https://dw.com) **fett**')).toBe('DW fett');
  });

  it('aligns translation lines only when the line counts match', () => {
    const tr = '### Greeting\n**Anna:** I would like a coffee.\n- Anything else?\nThat is all.';
    expect(alignLines(body, tr)?.map(([, t]) => t.spoken)).toEqual(['Greeting', 'I would like a coffee.', 'Anything else?', 'That is all.']);
    expect(alignLines(body, 'only one line')).toBeNull();
    expect(alignLines(body, undefined)).toBeNull();
  });
});

describe('dictation drill', () => {
  it('is offered only when the device can speak German', () => {
    expect(drillKinds(glas)).not.toContain('dictation');
    expect(drillKinds(glas, { speech: true })).toContain('dictation');
  });

  it('existing dictation cards are not due on a device without speech', () => {
    const t0 = Date.now() - 30 * 86_400_000;
    const c = applyReview(undefined, 'noun.glas::dictation', Rating.Good, t0, { retention: 0.9 });
    const cards = new Map<string, StoredCard>([[c.id, c]]);
    expect(buildDrillQueue([[glas]], cards, Date.now(), 0, { speech: true }).due.map((e) => e.kind)).toEqual(['dictation']);
    expect(buildDrillQueue([[glas]], cards, Date.now(), 0, { speech: false }).due).toEqual([]);
  });

  it('compares without punctuation and quotes', () => {
    expect(dictationText('„Ein Glas Wasser, bitte!“')).toBe('Ein Glas Wasser bitte');
  });
});
