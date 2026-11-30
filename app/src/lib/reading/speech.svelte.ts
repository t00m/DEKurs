/**
 * German text-to-speech with the device's speech engine (Web Speech API).
 *
 * Used for listening until units bring recorded audio (recorded files always
 * take precedence). On Android, Chrome uses the system's German voice, which
 * also works offline. If the device has no German voice, `speech.available`
 * stays false and the UI hides every speech control.
 */
import { app } from '#lib/state.svelte';

export const RATES = [0.7, 0.85, 1] as const;

function synth(): SpeechSynthesis | undefined {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined;
}

class Speech {
  voices = $state<SpeechSynthesisVoice[]>([]);
  /** true while something is being spoken */
  speaking = $state(false);
  private started = false;
  private token = 0;

  get available(): boolean {
    return this.voices.length > 0;
  }

  /** Load the German voices (they arrive asynchronously on most browsers). */
  init(): void {
    const s = synth();
    if (!s || this.started) return;
    this.started = true;
    const load = () => {
      this.voices = s.getVoices().filter((v) => v.lang.toLowerCase().startsWith('de'));
    };
    load();
    s.addEventListener?.('voiceschanged', load);
  }

  /** The chosen voice, else the first de-DE voice, else any German voice. */
  voice(speakerIndex = 0): SpeechSynthesisVoice | undefined {
    const chosen = this.voices.find((v) => v.voiceURI === app.settings.ttsVoice);
    if (chosen && speakerIndex === 0) return chosen;
    const ordered = [
      ...(chosen ? [chosen] : []),
      ...this.voices.filter((v) => v !== chosen && v.lang === 'de-DE'),
      ...this.voices.filter((v) => v !== chosen && v.lang !== 'de-DE')
    ];
    return ordered[speakerIndex % Math.max(1, ordered.length)];
  }

  private utter(text: string, speakerIndex: number, rate: number): Promise<boolean> {
    const s = synth();
    if (!s) return Promise.resolve(false);
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = rate;
      const v = this.voice(speakerIndex);
      if (v) u.voice = v;
      u.onend = () => resolve(true);
      u.onerror = () => resolve(false);
      s.speak(u);
    });
  }

  /** Speak one text; stops anything that is being spoken. */
  async say(text: string, rate = app.settings.ttsRate): Promise<void> {
    await this.sequence([{ text }], undefined, rate);
  }

  /**
   * Speak lines one after another. Different speakers get different voices
   * when the device has more than one German voice.
   * @returns false if it was stopped before the end
   */
  async sequence(
    lines: { text: string; speaker?: string }[],
    onLine?: (index: number) => void,
    rate = app.settings.ttsRate
  ): Promise<boolean> {
    this.stop();
    const token = ++this.token;
    const speakers: string[] = [];
    this.speaking = true;
    try {
      for (let i = 0; i < lines.length; i++) {
        if (token !== this.token) return false;
        const { text, speaker } = lines[i];
        if (!text.trim()) continue;
        if (speaker && !speakers.includes(speaker)) speakers.push(speaker);
        onLine?.(i);
        const ok = await this.utter(text, speaker ? speakers.indexOf(speaker) : 0, rate);
        if (!ok && token !== this.token) return false;
      }
      return token === this.token;
    } finally {
      if (token === this.token) this.speaking = false;
    }
  }

  /** Speak one line with the voice of speaker number `speakerIndex` (for role play). */
  async sayAs(text: string, speakerIndex: number, rate = app.settings.ttsRate): Promise<boolean> {
    this.stop();
    const token = ++this.token;
    this.speaking = true;
    try {
      const ok = await this.utter(text, speakerIndex, rate);
      return ok && token === this.token;
    } finally {
      if (token === this.token) this.speaking = false;
    }
  }

  stop(): void {
    this.token++;
    synth()?.cancel();
    this.speaking = false;
  }
}

export const speech = new Speech();
