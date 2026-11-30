import { describe, expect, it } from 'vitest';
import type { IndexEntry, Item, UnitBundle } from '#lib/content/types';
import { buildDocs, highlight, queryTerms, searchDocs } from './search';

const index: IndexEntry[] = [
  { id: 'grammar.dativ', type: 'grammar', headword: 'Der Dativ', units: ['u1'], title: { de: 'Der Dativ', en: 'The dative' } },
  { id: 'text.u1-cafe', type: 'text', headword: 'Im Café', units: ['u1'], title: { de: 'Im Café', en: 'At the café' } },
  { id: 'text.u2-markt', type: 'text', headword: 'Auf dem Markt', units: ['u2'], title: { de: 'Auf dem Markt', en: 'At the market' } },
  { id: 'noun.kaffee', type: 'noun', headword: 'der Kaffee', units: ['u1'], translations: { en: 'coffee' } }
];

const cafe = {
  id: 'text.u1-cafe', type: 'text', title: { de: 'Im Café', en: 'At the café' }, glossary: [], tags: [], headword: 'Im Café',
  body: '**Anna:** Ich hätte gern einen Kaffee.\n**Kellner:** Mit Milch und Zucker?',
  translations: { en: "**Anna:** I'd like a coffee.\n**Waiter:** With milk and sugar?" },
  questions: [{ prompt: { de: 'Was trinkt Anna?', en: 'What does Anna drink?' }, answer: 'Einen Kaffee.' }]
} as Item;
const dativ = {
  id: 'grammar.dativ', type: 'grammar', title: { de: 'Der Dativ', en: 'The dative' }, tags: [], headword: 'Der Dativ', related: [],
  body: 'After **mit** the noun takes the dative.', examples: [{ de: 'mit dem Bus', en: 'by bus' }],
  tables: [{ columns: ['m', 'f'], rows: [['dem', 'der']] }]
} as Item;
const bundle: UnitBundle = {
  schema_version: 1, level: 'A1', unit: { id: 'u1', title: { de: 'Eins' }, lessons: [] },
  items: { [cafe.id]: cafe, [dativ.id]: dativ }
};

describe('search: texts and grammar', () => {
  const docs = buildDocs(index, [bundle]);

  it('builds one document per text and grammar topic, full text only for units on the device', () => {
    expect(docs.map((d) => [d.id, d.full])).toEqual([
      ['grammar.dativ', true],
      ['text.u1-cafe', true],
      ['text.u2-markt', false]
    ]);
  });

  it('finds words in the German body, translations, questions and grammar explanations', () => {
    expect(searchDocs(docs, 'Zucker').map((h) => h.doc.id)).toEqual(['text.u1-cafe']);
    expect(searchDocs(docs, 'sugar').map((h) => h.doc.id)).toEqual(['text.u1-cafe']);
    expect(searchDocs(docs, 'trinkt').map((h) => h.doc.id)).toEqual(['text.u1-cafe']);
    expect(searchDocs(docs, 'mit').map((h) => h.doc.id)).toEqual(['grammar.dativ', 'text.u1-cafe']);
  });

  it('ignores case, umlauts and their transcriptions, and needs every word', () => {
    expect(searchDocs(docs, 'HAETTE gern').map((h) => h.doc.id)).toEqual(['text.u1-cafe']);
    expect(searchDocs(docs, 'hatte kaffee')[0].line?.text).toBe('Anna: Ich hätte gern einen Kaffee.');
    expect(searchDocs(docs, 'hätte Bus')).toEqual([]);
  });

  it('searches the titles of units that are not on the device, title matches first', () => {
    expect(searchDocs(docs, 'markt').map((h) => [h.doc.id, h.rank])).toEqual([['text.u2-markt', 0]]);
    const hits = searchDocs(docs, 'dativ');
    expect(hits[0]).toMatchObject({ rank: 0 });
    expect(hits[0].doc.id).toBe('grammar.dativ');
  });

  it('filters by type', () => {
    expect(searchDocs(docs, 'mit', 'grammar').map((h) => h.doc.id)).toEqual(['grammar.dativ']);
    expect(searchDocs(docs, '')).toEqual([]);
  });
});

describe('search: highlight', () => {
  it('marks the words that contain a term', () => {
    const pieces = highlight('Ich hätte gern einen Kaffee.', queryTerms('hatte'));
    expect(pieces.filter((p) => p.mark).map((p) => p.text)).toEqual(['hätte']);
    expect(pieces.map((p) => p.text).join('')).toBe('Ich hätte gern einen Kaffee.');
  });

  it('shortens long lines around the first match', () => {
    const long = `${'Wort '.repeat(60)}Ziel ${'Rest '.repeat(60)}`.trim();
    const text = highlight(long, ['ziel'], 80).map((p) => p.text).join('');
    expect(text.startsWith('… ')).toBe(true);
    expect(text.endsWith(' …')).toBe(true);
    expect(text).toContain('Ziel');
    expect(text.length).toBeLessThanOrEqual(86);
  });
});
