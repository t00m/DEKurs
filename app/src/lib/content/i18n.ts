/**
 * Content translations (the *helper language*), independent of the UI language.
 * German text is never translated away: these helpers only pick the helper-language
 * text that is shown next to it.
 */
import type { LocalizedText, Translations } from './types';

export const DEFAULT_HELPER = 'en';

/** Display names of helper languages, written in that language. */
export const HELPER_NAMES: Record<string, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  pt: 'Português'
};

/**
 * Pick the helper-language text: the chosen locale, then English, then nothing.
 * Never returns German (that is the item itself).
 */
export function helperText(
  texts: Translations | LocalizedText | undefined,
  helper: string
): string | undefined {
  if (!texts) return undefined;
  for (const locale of [helper, DEFAULT_HELPER]) {
    if (locale !== 'de' && texts[locale]) return texts[locale];
  }
  return undefined;
}

/** Locale code actually used by helperText, for the `lang` attribute. */
export function helperLang(texts: Translations | LocalizedText | undefined, helper: string): string | undefined {
  if (!texts) return undefined;
  return [helper, DEFAULT_HELPER].find((l) => l !== 'de' && texts[l]);
}
