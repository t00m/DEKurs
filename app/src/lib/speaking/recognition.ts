/**
 * Optional speech recognition (Web Speech API) to check pronunciation.
 *
 * Off by default (Settings): in Chrome the audio is sent to Google's servers
 * for recognition, and it needs a network connection. Not available in every
 * browser (e.g. Firefox, most Linux Chromium builds).
 */

type Ctor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function ctor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function recognitionSupported(): boolean {
  return !!ctor();
}

export class RecognitionError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Listen once in German; resolves with what was understood (may be empty). */
export function recognize(timeoutMs = 15_000): { result: Promise<string>; stop: () => void } {
  const C = ctor();
  if (!C) return { result: Promise.reject(new RecognitionError('unsupported')), stop: () => {} };
  const r = new C();
  r.lang = 'de-DE';
  r.interimResults = false;
  r.maxAlternatives = 1;
  r.continuous = false;
  let text = '';
  const result = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => r.stop(), timeoutMs);
    r.onresult = (e) => {
      text = Array.from(e.results)
        .map((alts) => alts[0]?.transcript ?? '')
        .join(' ')
        .trim();
    };
    r.onerror = (e) => {
      clearTimeout(timer);
      if (e.error === 'no-speech' || e.error === 'aborted') resolve('');
      else reject(new RecognitionError(e.error));
    };
    r.onend = () => {
      clearTimeout(timer);
      resolve(text);
    };
    r.start();
  });
  return { result, stop: () => r.stop() };
}
