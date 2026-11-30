/**
 * Lines of a text, for reading line by line (with the aligned translation)
 * and for listening (what to speak, without Markdown and speaker labels).
 */

export interface TextLine {
  /** the line as written (Markdown) */
  raw: string;
  /** speaker of a dialogue line ("**Anna:** …"), if any */
  speaker?: string;
  /** plain text to speak (no Markdown, no speaker label) */
  spoken: string;
  /** Markdown to display: without speaker label, heading marks and list bullet */
  md: string;
  heading: boolean;
  bullet: boolean;
}

const SPEAKER = /^\*\*([^*:]{1,40}):\*\*\s*/;

export function plain(markdown: string): string {
  return markdown
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function textLines(body: string): TextLine[] {
  return body
    .split('\n')
    .map((raw) => raw.trimEnd())
    .filter((raw) => raw.trim() !== '')
    .map((raw) => {
      const m = raw.match(SPEAKER);
      const rest = m ? raw.slice(m[0].length) : raw;
      const heading = /^#{1,6}\s/.test(rest);
      const bullet = /^\s*(?:[-*+]|\d+\.)\s+/.test(rest);
      return {
        raw,
        speaker: m?.[1].trim(),
        spoken: plain(rest),
        md: rest.replace(/^#{1,6}\s+/, '').replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').trim(),
        heading,
        bullet
      };
    });
}

/** Pair German lines with translation lines when both have the same number of lines. */
export function alignLines(body: string, translation: string | undefined): [TextLine, TextLine][] | null {
  if (!translation) return null;
  const de = textLines(body);
  const tr = textLines(translation);
  if (de.length !== tr.length || de.length === 0) return null;
  return de.map((l, i) => [l, tr[i]]);
}
