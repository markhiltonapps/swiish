// Playback of a recorded elevator pitch: captions timed to the voice, and a loudness level
// for the hologram's pulse. Recordings are 16-bit WAV (the editor makes them), so the page
// reads the samples itself. That keeps playback on a plain <audio> element, which still plays
// when an iPhone's silent switch is on (Web Audio would be muted).

const FRAME = 0.02; // seconds per loudness frame

export interface PitchTiming {
  /** Loudness per 20 ms, 0..1. */
  env: Float32Array;
  /** When each word starts, in seconds. */
  starts: number[];
  duration: number;
}

/** Reads mono or stereo 16-bit PCM WAV into loudness frames. Returns null for anything else. */
export function wavEnvelope(buf: ArrayBuffer): { env: Float32Array; duration: number } | null {
  const dv = new DataView(buf);
  const tag = (o: number) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  if (buf.byteLength < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let o = 12;
  let rate = 0;
  let channels = 0;
  let bits = 0;
  let dataAt = 0;
  let dataLen = 0;
  while (o + 8 <= buf.byteLength) {
    const id = tag(o);
    const len = dv.getUint32(o + 4, true);
    if (id === 'fmt ') {
      if (dv.getUint16(o + 8, true) !== 1) return null;
      channels = dv.getUint16(o + 10, true);
      rate = dv.getUint32(o + 12, true);
      bits = dv.getUint16(o + 22, true);
    } else if (id === 'data') {
      dataAt = o + 8;
      dataLen = Math.min(len, buf.byteLength - dataAt);
      break;
    }
    o += 8 + len + (len % 2);
  }
  if (!rate || bits !== 16 || !channels || !dataAt) return null;
  const samples = Math.floor(dataLen / 2 / channels);
  const per = Math.max(1, Math.round(rate * FRAME));
  const env = new Float32Array(Math.ceil(samples / per));
  for (let f = 0; f < env.length; f++) {
    let sum = 0;
    const end = Math.min(samples, (f + 1) * per);
    for (let i = f * per; i < end; i++) {
      const v = dv.getInt16(dataAt + i * 2 * channels, true) / 32768;
      sum += v * v;
    }
    env[f] = Math.sqrt(sum / Math.max(1, end - f * per));
  }
  // Normalise against a loud-but-not-peak level so quiet recordings still pulse.
  const sorted = Array.from(env).sort((a, b) => a - b);
  const ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  for (let f = 0; f < env.length; f++) env[f] = Math.min(1, env[f] / ref);
  return { env, duration: samples / rate };
}

/**
 * Spreads the words over the moments someone is actually speaking, skipping pauses,
 * so captions stay close to the voice without a transcript.
 */
export function wordStarts(words: string[], duration: number, env?: Float32Array): number[] {
  const weights = words.map((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1.5);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const frames = env?.length ?? 0;
  let voicedAt: number[] = [];
  if (env && frames) {
    // Speech frames, with gaps shorter than 160 ms filled in (they're between syllables).
    const on = Array.from(env, (v) => v > 0.12);
    let gap = 0;
    for (let i = 0; i < frames; i++) {
      if (on[i]) {
        if (gap && gap < 8) for (let j = i - gap; j < i; j++) on[j] = true;
        gap = 0;
      } else gap++;
    }
    voicedAt = on.flatMap((v, i) => (v ? [i * FRAME] : []));
  }
  const starts: number[] = [];
  let acc = 0;
  for (const w of weights) {
    const frac = acc / total;
    if (voicedAt.length > 10) starts.push(voicedAt[Math.min(voicedAt.length - 1, Math.floor(frac * voicedAt.length))]);
    else starts.push(frac * duration);
    acc += w;
  }
  return starts;
}

export type PitchState = 'idle' | 'loading' | 'playing';

export interface PitchCallbacks {
  onState?: (s: PitchState) => void;
  onWord?: (index: number) => void;
  onError?: (message: string) => void;
  /** Fired once per play when at least 90% has been heard. */
  onComplete?: () => void;
}

export class PitchPlayer {
  readonly words: string[];
  private audio: HTMLAudioElement | null = null;
  private timing: PitchTiming | null = null;
  private loading: Promise<void> | null = null;
  private raf = 0;
  private word = -1;
  private completed = false;
  private blobUrl = '';
  state: PitchState = 'idle';

  constructor(private url: string, text: string, private seconds: number, private cb: PitchCallbacks = {}) {
    this.words = text.trim() ? text.trim().split(/\s+/) : [];
  }

  /** Fetch and read the recording ahead of time, so the first tap starts at once. */
  prefetch(): Promise<void> {
    if (!this.loading) this.loading = this.load();
    return this.loading;
  }

  private async load() {
    let env: Float32Array | undefined;
    let duration = this.seconds;
    let src = '';
    try {
      const res = await fetch(this.url);
      if (!res.ok) throw new Error(String(res.status));
      const buf = await res.arrayBuffer();
      const parsed = wavEnvelope(buf);
      if (parsed) {
        env = parsed.env;
        duration = parsed.duration;
      }
      this.blobUrl = URL.createObjectURL(new Blob([buf], { type: res.headers.get('Content-Type') || 'audio/wav' }));
      src = this.blobUrl;
    } catch {
      // Fall back to streaming the file; captions then follow the stored length.
    }
    // If a tap already started streaming the file, keep that element and only improve the timing.
    this.timing = { env: env ?? new Float32Array(0), starts: wordStarts(this.words, duration || 20, env), duration: duration || 20 };
    if (!this.audio) this.makeAudio(src || this.url);
  }

  private makeAudio(src: string) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = src;
    audio.addEventListener('ended', () => this.finish());
    audio.addEventListener('error', () => {
      if (this.state !== 'idle') {
        this.cb.onError?.("The recording couldn't be played on this phone.");
        this.finish();
      }
    });
    this.audio = audio;
  }

  /** Call straight from the tap: phones only allow sound that starts inside one. */
  play() {
    if (this.state !== 'idle') return;
    if (!this.audio) {
      // Not prefetched yet: stream it now; captions follow the stored length.
      this.makeAudio(this.url);
      this.timing ??= { env: new Float32Array(0), starts: wordStarts(this.words, this.seconds || 20), duration: this.seconds || 20 };
    }
    const audio = this.audio!;
    this.completed = false;
    this.setState('loading');
    try {
      audio.currentTime = 0;
    } catch {
      /* not seekable yet */
    }
    audio.play().then(
      () => {
        this.setState('playing');
        this.tick();
      },
      () => {
        this.cb.onError?.('Tap again to hear the pitch.');
        this.setState('idle');
      },
    );
  }

  stop() {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    this.finish();
  }

  /** Loudness right now, 0..1 (0 when not playing). */
  level(): number {
    if (this.state !== 'playing' || !this.audio || !this.timing) return 0;
    const { env } = this.timing;
    const t = this.audio.currentTime;
    if (!env.length) return 0.35 + 0.65 * Math.abs(Math.sin(t * 9.1) * Math.sin(t * 2.3 + 1));
    return env[Math.min(env.length - 1, Math.floor(t / FRAME))] ?? 0;
  }

  destroy() {
    this.stop();
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
  }

  private tick = () => {
    if (this.state !== 'playing' || !this.audio || !this.timing) return;
    const t = this.audio.currentTime;
    const { starts, duration } = this.timing;
    let i = this.word < 0 ? 0 : this.word;
    while (i + 1 < starts.length && starts[i + 1] <= t) i++;
    while (i > 0 && starts[i] > t) i--;
    if (i !== this.word && this.words.length) {
      this.word = i;
      this.cb.onWord?.(i);
    }
    const length = this.audio.duration && Number.isFinite(this.audio.duration) ? this.audio.duration : duration;
    if (!this.completed && length && t >= length * 0.9) {
      this.completed = true;
      this.cb.onComplete?.();
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private finish() {
    cancelAnimationFrame(this.raf);
    if (this.state === 'playing' && !this.completed && this.audio && this.audio.ended) {
      this.completed = true;
      this.cb.onComplete?.();
    }
    this.word = -1;
    this.setState('idle');
  }

  private setState(s: PitchState) {
    this.state = s;
    this.cb.onState?.(s);
  }
}

/** Which word indexes say "save", so the Save button can glow as the owner points at it. */
export function saveWordIndexes(words: string[]): number[] {
  return words.flatMap((w, i) => (/^save\b/i.test(w.replace(/^[^\p{L}]+/u, '')) ? [i] : []));
}
