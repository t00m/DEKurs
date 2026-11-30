import { m } from '#lib/paraglide/messages.js';
import type { Category } from './dictionary';

/** Plural labels of the parts of speech (filter chips, level page). */
export const categoryLabel: Record<Category, () => string> = {
  noun: m.cat_noun,
  verb: m.cat_verb,
  adjective: m.cat_adjective,
  adverb: m.cat_adverb,
  pronoun: m.cat_pronoun,
  preposition: m.cat_preposition,
  conjunction: m.cat_conjunction,
  particle: m.cat_particle,
  numeral: m.cat_numeral,
  interjection: m.cat_interjection,
  phrase: m.cat_phrase
};

/** Singular labels (shown on a row when no part of speech is selected). */
export const categoryTypeLabel: Record<Category, () => string> = {
  noun: m.type_noun,
  verb: m.type_verb,
  adjective: m.pos_adjective,
  adverb: m.pos_adverb,
  pronoun: m.pos_pronoun,
  preposition: m.pos_preposition,
  conjunction: m.pos_conjunction,
  particle: m.pos_particle,
  numeral: m.pos_numeral,
  interjection: m.pos_interjection,
  phrase: m.pos_phrase
};
