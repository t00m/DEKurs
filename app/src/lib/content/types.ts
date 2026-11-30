/**
 * Types of the JSON produced by the content compiler (compiler/, docs/CONTENT_FORMAT.md).
 * Keep in sync with compiler/src/dekurs_compiler/models.py and build.py.
 */

export const SUPPORTED_SCHEMA = 1;

/** locale → text; `de` is always present (German is canonical). */
export type LocalizedText = { de: string } & Record<string, string>;
/** helper locale → text; never contains `de`. */
export type Translations = Record<string, string>;
export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface Example {
  de: string;
  [locale: string]: string;
}

interface ItemBase {
  id: string;
  level?: Level;
  tags: string[];
  notes?: string;
  headword: string;
}

export interface CaseForms { sg: string; pl?: string }

export interface Noun extends ItemBase {
  type: 'noun';
  lemma: string;
  gender: 'm' | 'f' | 'n';
  article: 'der' | 'die' | 'das';
  plural?: string;
  translations: Translations;
  audio?: string;
  image?: string;
  examples: Example[];
  declension?: Record<'nom' | 'akk' | 'dat' | 'gen', CaseForms>;
}

export type Person = 'ich' | 'du' | 'er' | 'wir' | 'ihr' | 'sie';

export interface Verb extends ItemBase {
  type: 'verb';
  infinitive: string;
  separable_prefix?: string;
  auxiliary: 'haben' | 'sein';
  partizip2: string;
  praeteritum: string;
  present: Record<Person, string>;
  reflexive: boolean;
  irregular: boolean;
  governs?: string;
  translations: Translations;
  audio?: string;
  examples: Example[];
}

export interface Word extends ItemBase {
  type: 'word';
  pos: string;
  lemma: string;
  translations: Translations;
  comparison?: { comparative: string; superlative: string };
  governs?: string;
  audio?: string;
  examples: Example[];
}

export interface Table {
  title?: LocalizedText;
  columns: string[];
  rows: string[][];
}

export interface Grammar extends ItemBase {
  type: 'grammar';
  title: LocalizedText;
  body: string;
  examples: Example[];
  tables: Table[];
  related: string[];
}

export interface Question { prompt: LocalizedText; answer: string }

export interface Text extends ItemBase {
  type: 'text';
  title: LocalizedText;
  body: string;
  glossary: string[];
  audio?: string;
  translations: Translations;
  questions: Question[];
}

export interface Segment { start: string; end?: string; note?: LocalizedText }

export interface Media extends ItemBase {
  type: 'media';
  provider: 'youtube' | 'audio' | 'web' | 'other';
  url: string;
  title: LocalizedText;
  segments: Segment[];
  meta: Record<string, string>;
}

export interface Exercise extends ItemBase {
  type: 'exercise';
  kind: 'cloze' | 'choice' | 'free_text';
  items: string[];
  translations: Translations;
  text?: string;
  prompt?: LocalizedText;
  options: string[];
  answer?: number;
  model_answer?: string;
}

export type Item = Noun | Verb | Word | Grammar | Text | Media | Exercise;
export type ItemType = Item['type'];

export interface Lesson { id: string; title: LocalizedText; items: string[] }
export interface Unit { id: string; title: LocalizedText; lessons: Lesson[] }

export interface UnitBundle {
  schema_version: number;
  level: Level;
  unit: Unit;
  items: Record<string, Item>;
}

export interface FileRef { file: string; sha256: string; size: number }

export interface UnitRef extends FileRef {
  id: string;
  level: Level;
  title: LocalizedText;
  items: number;
}

export interface MediaRef { path: string; sha256: string; size: number }

export interface Manifest {
  schema_version: number;
  content_version: string;
  course: {
    id: string;
    title: LocalizedText;
    source_locale: 'de';
    helper_locales: string[];
    levels: { id: Level; units: string[] }[];
  };
  index: FileRef;
  units: UnitRef[];
  media: MediaRef[];
}

/** One line of index.json: every item of the course, without the unit bundles (dictionary). */
export interface IndexEntry {
  id: string;
  type: ItemType;
  headword: string;
  level?: Level | null;
  units: string[];
  /** nouns */
  article?: 'der' | 'die' | 'das';
  plural?: string;
  /** words: adjective, adverb, … */
  pos?: string;
  /** nouns, verbs, words */
  translations?: Translations;
  /** grammar, texts, media */
  title?: LocalizedText;
}
