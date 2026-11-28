import { describe, expect, it } from 'vitest';
import { helperLang, helperText } from './i18n';

describe('helperText', () => {
  it('uses the chosen helper language', () => {
    expect(helperText({ en: 'table', es: 'mesa' }, 'es')).toBe('mesa');
  });

  it('falls back to English', () => {
    expect(helperText({ en: 'table' }, 'es')).toBe('table');
    expect(helperLang({ en: 'table' }, 'es')).toBe('en');
  });

  it('never returns German, even if asked for it', () => {
    expect(helperText({ de: 'Im Café', en: 'At the café' }, 'de')).toBe('At the café');
    expect(helperText({ de: 'Im Café' }, 'en')).toBeUndefined();
  });

  it('handles missing translations', () => {
    expect(helperText(undefined, 'en')).toBeUndefined();
    expect(helperText({}, 'en')).toBeUndefined();
  });
});
