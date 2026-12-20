// Records a pitch from the microphone, and turns any recording (a fresh take or an uploaded voice
// memo) into one small WAV that every phone can play: 16 kHz, mono, 16-bit, about 32 KB a second.
// Silence at the start and end is trimmed and the level is evened out.

export const MAX_PITCH_SECONDS = 55;
const RATE = 16000;

export interface PitchAudio {
  blob: Blob;
  seconds: number;
  url: string;
}

export class PitchRecorder {
  private rec: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private analyser: AnalyserNode | null = null;
  private ctx: AudioContext | null = null;
  private buf = new Float32Array(0);

  static supported(): boolean {
    return typeof window !== 'undefined' && 'MediaRecorder' in window && Boolean(navigator.mediaDevices?.getUserMedia);
  }

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.chunks = [];
    this.rec = new MediaRecorder(this.stream);
    this.rec.ondataavailable = (e) => {
      if (e.data.size) this.chunks.push(e.data);
    };
    this.rec.start(250);
    try {
      this.ctx = new AudioContext();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.buf = new Float32Array(this.analyser.fftSize);
      src.connect(this.analyser);
    } catch {
      // The level meter is a nicety; recording works without it.
    }
  }

  /** Microphone loudness now, 0 to 1, for a level meter. */
  level(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    return Math.min(1, Math.sqrt(sum / this.buf.length) * 6);
  }

  async stop(): Promise<Blob> {
    const rec = this.rec;
    if (!rec) throw new Error('Not recording');
    const done = new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
    });
    if (rec.state !== 'inactive') rec.stop();
    await done;
    const type = rec.mimeType || this.chunks[0]?.type || 'audio/webm';
    this.release();
    return new Blob(this.chunks, { type });
  }

  cancel() {
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    this.release();
  }

  private release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.rec = null;
  }
}

/** Decodes any audio the browser can play and returns the trimmed, levelled 16 kHz WAV. */
export async function toPitchWav(input: Blob): Promise<PitchAudio> {
  const data = await input.arrayBuffer();
  const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  let decoded: AudioBuffer;
  try {
    decoded = await new Promise<AudioBuffer>((resolve, reject) => {
      // The callback form also works in older Safari, where decodeAudioData returns no promise.
      const p = ctx.decodeAudioData(data, resolve, () => reject(new Error('That audio file could not be read. Try an MP3, M4A or WAV.')));
      p?.catch?.(() => undefined);
    });
  } finally {
    void ctx.close().catch(() => undefined);
  }
  if (decoded.duration < 1) throw new Error('That recording is too short.');

  // Resample to 16 kHz mono. The input is capped first so a long memo doesn't use lots of memory.
  const take = Math.min(decoded.duration, MAX_PITCH_SECONDS + 20);
  const off = new OfflineAudioContext(1, Math.ceil(take * RATE), RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start(0, 0, take);
  const mono = (await off.startRendering()).getChannelData(0);

  // Trim quiet lead-in and tail, keeping a short breath either side.
  const frame = RATE / 50;
  const frames = Math.floor(mono.length / frame);
  const rms = new Float32Array(frames);
  let peak = 0;
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let i = f * frame; i < (f + 1) * frame; i++) s += mono[i] * mono[i];
    rms[f] = Math.sqrt(s / frame);
    if (rms[f] > peak) peak = rms[f];
  }
  if (peak < 0.003) throw new Error('That recording is silent. Check your microphone and try again.');
  const gate = peak * 0.08;
  let first = 0;
  while (first < frames && rms[first] < gate) first++;
  let last = frames - 1;
  while (last > first && rms[last] < gate) last--;
  const start = Math.max(0, (first - 10) * frame);
  const end = Math.min(mono.length, (last + 15) * frame, start + MAX_PITCH_SECONDS * RATE);
  const clip = mono.subarray(start, end);

  // Even out the level: bring the loudest sample to 0.95, with at most 8× gain.
  let max = 0;
  for (let i = 0; i < clip.length; i++) max = Math.max(max, Math.abs(clip[i]));
  const gain = Math.min(8, 0.95 / (max || 1));

  const blob = encodeWav(clip, gain);
  return { blob, seconds: Math.round((clip.length / RATE) * 10) / 10, url: URL.createObjectURL(blob) };
}

function encodeWav(samples: Float32Array, gain: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] * gain));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
