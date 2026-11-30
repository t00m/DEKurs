/** Human-readable intervals in the UI language ("10 min", "3 Tage"). */

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function unit(value: number, u: 'minute' | 'hour' | 'day' | 'month' | 'year', locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'unit', unit: u, unitDisplay: 'short', maximumFractionDigits: 1 }).format(value);
}

/** Length of an interval, rounded the way a learner thinks about it. */
export function formatInterval(ms: number, locale: string): string {
  if (ms < HOUR) return unit(Math.max(1, Math.round(ms / MIN)), 'minute', locale);
  if (ms < DAY) return unit(Math.round(ms / HOUR), 'hour', locale);
  if (ms < 30 * DAY) return unit(Math.round(ms / DAY), 'day', locale);
  if (ms < 365 * DAY) return unit(Math.round((ms / (30 * DAY)) * 10) / 10, 'month', locale);
  return unit(Math.round((ms / (365 * DAY)) * 10) / 10, 'year', locale);
}

/** "2 minutes ago", "yesterday" — for past times. */
export function formatAgo(at: number, now: number, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const ms = Math.max(0, now - at);
  if (ms < MIN) return rtf.format(0, 'second');
  if (ms < HOUR) return rtf.format(-Math.round(ms / MIN), 'minute');
  if (ms < DAY) return rtf.format(-Math.round(ms / HOUR), 'hour');
  return rtf.format(-Math.round(ms / DAY), 'day');
}

/** "in 3 hours", "tomorrow", "in 5 days". */
export function formatWhen(at: number, now: number, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const ms = at - now;
  if (ms < HOUR) return rtf.format(Math.max(1, Math.round(ms / MIN)), 'minute');
  if (ms < DAY) return rtf.format(Math.round(ms / HOUR), 'hour');
  return rtf.format(Math.round(ms / DAY), 'day');
}
