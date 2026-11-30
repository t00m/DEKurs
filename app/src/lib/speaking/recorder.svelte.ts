/**
 * Microphone recording for speaking practice (MediaRecorder).
 *
 * Recordings stay in memory only: they are never stored, synced or uploaded,
 * and their object URLs are revoked when the page is left. Needs a secure
 * context (HTTPS or localhost); the Tauri Android build would additionally
 * need the RECORD_AUDIO permission.
 */

export const MAX_SECONDS = 20;

export function recordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof window.MediaRecorder !== 'undefined'
  );
}

export type RecorderState = 'idle' | 'recording' | 'denied' | 'error';

export interface Recording {
  url: string;
  blob: Blob;
  seconds: number;
}

export class Recorder {
  state = $state<RecorderState>('idle');
  seconds = $state(0);
  private media?: MediaRecorder;
  private stream?: MediaStream;
  private chunks: Blob[] = [];
  private started = 0;
  private tick?: ReturnType<typeof setInterval>;
  private done?: (r: Recording | null) => void;
  private urls: string[] = [];

  /** Start recording; resolves when recording has started (or failed). */
  async start(): Promise<boolean> {
    if (this.state === 'recording') return true;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      this.state = (err as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'error';
      return false;
    }
    this.chunks = [];
    this.media = new MediaRecorder(this.stream);
    this.media.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.media.onstop = () => {
      this.stream?.getTracks().forEach((t) => t.stop());
      clearInterval(this.tick);
      const blob = new Blob(this.chunks, { type: this.media?.mimeType || 'audio/webm' });
      const url = URL.createObjectURL(blob);
      this.urls.push(url);
      const rec = { url, blob, seconds: (Date.now() - this.started) / 1000 };
      this.state = 'idle';
      this.done?.(rec);
      this.done = undefined;
    };
    this.started = Date.now();
    this.seconds = 0;
    this.media.start();
    this.state = 'recording';
    this.tick = setInterval(() => {
      this.seconds = Math.floor((Date.now() - this.started) / 1000);
      if (this.seconds >= MAX_SECONDS) void this.stop();
    }, 250);
    return true;
  }

  /** Stop and return the recording (null if nothing was recording). */
  stop(): Promise<Recording | null> {
    if (this.state !== 'recording' || !this.media) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.done = resolve;
      this.media!.stop();
    });
  }

  /** Stop without keeping anything and free all recordings of this recorder. */
  dispose(): void {
    if (this.state === 'recording') {
      this.done = undefined;
      this.media?.stop();
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    clearInterval(this.tick);
    for (const u of this.urls) URL.revokeObjectURL(u);
    this.urls = [];
  }
}

/** Play an audio URL; resolves when playback ends (or fails). */
export function playUrl(url: string): Promise<void> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });
}
