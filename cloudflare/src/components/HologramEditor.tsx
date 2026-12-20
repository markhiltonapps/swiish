import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Mic, Sparkles, Square, Trash2, Upload, Wand2, X } from 'lucide-react';
import type { CardInput } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { NoPersonError, cutOutPerson } from '../lib/cutout';
import { MAX_PITCH_SECONDS, PitchRecorder, toPitchWav, type PitchAudio } from '../lib/recorder';
import { Alert, Button, cx } from './ui';

const GLOW_COLORS = ['#5ee7ff', '#7cf5c8', '#b18cff', '#ffd166', '#ff7ac8', '#ff8a5c'];
const LENGTHS = [15, 30, 45] as const;
const WORDS_PER_SECOND = 2.6;

interface Props {
  form: CardInput;
  set: <K extends keyof CardInput>(key: K, value: CardInput[K]) => void;
  /** The recording people will hear: a saved one, a new take, or '' for none. */
  audioUrl: string;
  audioSeconds: number;
  onAudio: (audio: PitchAudio) => void;
  onRemoveAudio: () => void;
  stats?: { plays: number; completes: number };
}

export default function HologramEditor({ form, set, audioUrl, audioSeconds, onAudio, onRemoveAudio, stats }: Props) {
  const hologram = form.card_style === 'hologram';
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Card style">
        {(
          [
            { id: 'classic', label: 'Classic', hint: 'Photo, banner and buttons' },
            { id: 'hologram', label: 'Hologram', hint: 'Your 3D light portrait, with a voice pitch' },
          ] as const
        ).map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={form.card_style === o.id}
            onClick={() => set('card_style', o.id)}
            className={cx(
              'rounded-2xl px-4 py-3 text-left ring-offset-2 transition',
              form.card_style === o.id ? 'bg-slate-900 text-white ring-2 ring-slate-900' : 'bg-white ring-1 ring-slate-300 hover:ring-slate-400',
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {o.id === 'hologram' && <Sparkles className="size-4" />}
              {o.label}
            </span>
            <span className={cx('mt-0.5 block text-xs', form.card_style === o.id ? 'text-slate-300' : 'text-slate-500')}>{o.hint}</span>
          </button>
        ))}
      </div>
      {hologram && (
        <>
          <PortraitPicker form={form} set={set} />
          <GlowPicker form={form} set={set} />
          <PitchWriter form={form} set={set} />
          <VoicePanel
            text={form.pitch_text}
            audioUrl={audioUrl}
            audioSeconds={audioSeconds}
            onAudio={onAudio}
            onRemove={onRemoveAudio}
            stats={stats}
          />
        </>
      )}
    </div>
  );
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold text-slate-800">{children}</h3>;
}

function PortraitPicker({ form, set }: Pick<Props, 'form' | 'set'>) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  // Remember which photo the saved cutout came from, so a new profile photo gets a fresh cutout.
  const tried = useRef(form.holo_photo ? form.photo : '');

  const run = async (src: string | Blob) => {
    setBusy(true);
    setMessage('');
    try {
      set('holo_photo', await cutOutPerson(src));
    } catch (err) {
      set('holo_photo', '');
      setMessage(
        err instanceof NoPersonError
          ? 'We couldn’t find a person in that photo, so your hologram uses the photo with soft edges. A clear head-and-shoulders photo works best.'
          : 'The background cutout didn’t work on this device, so your hologram uses the photo with soft edges.',
      );
    } finally {
      setBusy(false);
    }
  };

  // When someone picks the hologram style, or changes their profile photo, cut it out for them.
  useEffect(() => {
    if (form.photo && tried.current !== form.photo) {
      tried.current = form.photo;
      void run(form.photo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.photo]);

  const shown = form.holo_photo || form.photo;
  return (
    <div className="space-y-3">
      <SubHeading>Hologram photo</SubHeading>
      <div className="flex items-center gap-4">
        <div
          className="relative flex size-24 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-[#05070a] ring-1 ring-black/10"
          aria-hidden="true"
        >
          {shown ? (
            <img
              src={shown}
              alt=""
              className="max-h-full max-w-full object-contain"
              style={form.holo_photo ? undefined : { maskImage: 'radial-gradient(closest-side, #000 60%, transparent)', WebkitMaskImage: 'radial-gradient(closest-side, #000 60%, transparent)' }}
            />
          ) : (
            <span className="self-center px-2 text-center text-[11px] text-slate-400">Outline only</span>
          )}
          {busy && <span className="absolute inset-0 animate-pulse bg-white/10" />}
        </div>
        <div className="space-y-2 text-sm">
          <p className="text-slate-600" aria-live="polite">
            {busy
              ? 'Cutting out the background… (the first time takes a few seconds)'
              : form.holo_photo
                ? 'Background removed. Only you will glow.'
                : form.photo
                  ? 'Using your profile photo with soft edges.'
                  : 'No photo yet: visitors see a glowing outline. Add a profile photo above, or upload one here.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {form.photo && !form.holo_photo && (
              <Button type="button" variant="secondary" loading={busy} onClick={() => run(form.photo)}>
                <Wand2 className="size-4" /> Remove background
              </Button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void run(f);
              }}
            />
            <Button type="button" variant="secondary" disabled={busy} onClick={() => fileInput.current?.click()}>
              <ImagePlus className="size-4" /> Use another photo
            </Button>
            {form.holo_photo && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => set('holo_photo', '')}>
                <X className="size-4" /> Undo cutout
              </Button>
            )}
          </div>
        </div>
      </div>
      {message && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{message}</p>}
    </div>
  );
}

function GlowPicker({ form, set }: Pick<Props, 'form' | 'set'>) {
  return (
    <div className="space-y-2">
      <SubHeading>Glow colour</SubHeading>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => set('holo_color', '')}
          aria-pressed={!form.holo_color}
          className={cx(
            'rounded-full px-3 py-2 text-xs font-semibold ring-offset-2',
            !form.holo_color ? 'bg-slate-900 text-white ring-2 ring-slate-900' : 'bg-white ring-1 ring-slate-300',
          )}
        >
          Match theme
        </button>
        {GLOW_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => set('holo_color', c)}
            aria-pressed={form.holo_color === c}
            className={cx('size-9 rounded-full ring-offset-2 transition', form.holo_color === c ? 'ring-2 ring-slate-900' : 'ring-1 ring-black/10')}
            style={{ background: c, boxShadow: `0 0 12px ${c}` }}
            aria-label={`Glow colour ${c}`}
          />
        ))}
        <label className="ml-1 flex items-center gap-2 text-sm text-slate-600">
          <input
            type="color"
            value={form.holo_color || form.theme_color}
            onChange={(e) => set('holo_color', e.target.value)}
            className="size-9 cursor-pointer rounded"
          />
          Custom
        </label>
      </div>
    </div>
  );
}

interface Version {
  label: string;
  text: string;
}

function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function PitchWriter({ form, set }: Pick<Props, 'form' | 'set'>) {
  const [length, setLength] = useState<(typeof LENGTHS)[number]>(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [versions, setVersions] = useState<Version[]>([]);
  const words = wordCount(form.pitch_text);

  const polish = async () => {
    setBusy(true);
    setError('');
    try {
      const { versions } = await api<{ versions: Version[] }>('/api/admin/pitch/polish', {
        body: {
          draft: form.pitch_text,
          seconds: length,
          name: form.name,
          role: [form.title, form.company].filter(Boolean).join(' at '),
        },
      });
      setVersions(versions);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <SubHeading>Your elevator pitch</SubHeading>
      <p className="text-sm text-slate-500">
        Jot down who you help and how, in your own words. “Polish with AI” turns it into three short spoken versions. What you record should match
        these words: they appear as captions while your pitch plays.
      </p>
      <textarea
        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base shadow-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
        rows={5}
        maxLength={1500}
        value={form.pitch_text}
        onChange={(e) => set('pitch_text', e.target.value)}
        placeholder="I help first-time buyers in Austin find a home without the stress. Twelve years, 400 families. Save my contact and let’s talk."
        aria-label="Elevator pitch"
      />
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs text-slate-500">
          {words} words · about {Math.round(words / WORDS_PER_SECOND)} seconds spoken
        </span>
        <div className="flex rounded-full bg-slate-100 p-1" role="radiogroup" aria-label="Pitch length">
          {LENGTHS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={length === s}
              onClick={() => setLength(s)}
              className={cx('rounded-full px-3 py-1 text-xs font-semibold', length === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}
            >
              {s}s
            </button>
          ))}
        </div>
        <Button type="button" variant="secondary" loading={busy} disabled={wordCount(form.pitch_text) < 3} onClick={polish}>
          <Sparkles className="size-4" /> Polish with AI
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}
      {versions.length > 0 && (
        <ul className="grid gap-2">
          {versions.map((v, i) => (
            <li key={i} className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  {v.label} · {Math.round(wordCount(v.text) / WORDS_PER_SECOND)}s
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  className="px-2 py-1 text-xs"
                  onClick={() => {
                    set('pitch_text', v.text);
                    setVersions([]);
                  }}
                >
                  <Check className="size-3.5" /> Use this
                </Button>
              </div>
              <p className="text-sm text-slate-800">{v.text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VoicePanel({
  text,
  audioUrl,
  audioSeconds,
  onAudio,
  onRemove,
  stats,
}: {
  text: string;
  audioUrl: string;
  audioSeconds: number;
  onAudio: (a: PitchAudio) => void;
  onRemove: () => void;
  stats?: { plays: number; completes: number };
}) {
  const [prompter, setPrompter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const accept = async (blob: Blob) => {
    setBusy(true);
    setError('');
    try {
      onAudio(await toPitchWav(blob));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <SubHeading>Your voice</SubHeading>
      <p className="text-sm text-slate-500">
        Visitors tap “Hear my pitch” to play it. Record with the teleprompter, or upload a voice memo (up to {MAX_PITCH_SECONDS} seconds).
      </p>
      {audioUrl ? (
        <div className="space-y-2 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <audio controls src={audioUrl} className="w-full" preload="metadata" />
          <p className="text-xs text-slate-500">
            {audioSeconds ? `${Math.round(audioSeconds)} seconds` : ''}
            {stats && stats.plays > 0 ? ` · played ${stats.plays} times, ${stats.completes} to the end` : ''}
          </p>
        </div>
      ) : (
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500 ring-1 ring-slate-200">
          No recording yet. Without one, the card shows your hologram without the pitch button.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {PitchRecorder.supported() && (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setPrompter(true)}>
            <Mic className="size-4" /> {audioUrl ? 'Record again' : 'Record with teleprompter'}
          </Button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 40 * 1024 * 1024) setError('That file is too large. Keep voice memos under a minute.');
            else void accept(f);
          }}
        />
        <Button type="button" variant="secondary" loading={busy} onClick={() => fileInput.current?.click()}>
          <Upload className="size-4" /> Upload a voice memo
        </Button>
        {audioUrl && (
          <Button type="button" variant="ghost" disabled={busy} onClick={onRemove}>
            <Trash2 className="size-4" /> Remove
          </Button>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      {prompter && (
        <Teleprompter
          text={text}
          onClose={() => setPrompter(false)}
          onDone={(blob) => {
            setPrompter(false);
            void accept(blob);
          }}
        />
      )}
    </div>
  );
}

function Teleprompter({ text, onClose, onDone }: { text: string; onClose: () => void; onDone: (b: Blob) => void }) {
  const [phase, setPhase] = useState<'ready' | 'count' | 'rec'>('ready');
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const rec = useRef<PitchRecorder | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const words = wordCount(text);
  const estimate = Math.max(8, words / WORDS_PER_SECOND);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      rec.current?.cancel();
    };
  }, [onClose]);

  const begin = async () => {
    setError('');
    const r = new PitchRecorder();
    try {
      await r.start();
    } catch {
      setError('We couldn’t use your microphone. Allow microphone access for this site in your browser settings, then try again.');
      return;
    }
    rec.current = r;
    // The microphone is already running during the count-in, so the first word is never clipped.
    setPhase('count');
    setCount(3);
  };

  useEffect(() => {
    if (phase !== 'count') return;
    if (count === 0) {
      setPhase('rec');
      return;
    }
    const t = window.setTimeout(() => setCount((c) => c - 1), 800);
    return () => window.clearTimeout(t);
  }, [phase, count]);

  const finish = async () => {
    const r = rec.current;
    rec.current = null;
    if (!r) return;
    try {
      onDone(await r.stop());
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  useEffect(() => {
    if (phase !== 'rec') return;
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const s = (performance.now() - t0) / 1000;
      setElapsed(s);
      const el = scroller.current;
      if (el) el.scrollTop = (el.scrollHeight - el.clientHeight) * Math.min(1, Math.max(0, (s - 1.5) / estimate));
      if (meter.current) meter.current.style.transform = `scaleX(${rec.current?.level() ?? 0})`;
      if (s >= MAX_PITCH_SECONDS) void finish();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#05070a] text-white" role="dialog" aria-modal="true" aria-label="Record your pitch">
      <div className="flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
        <span className="text-sm text-slate-400">
          {phase === 'rec' ? (
            <span className="flex items-center gap-2">
              <span className="size-2.5 animate-pulse rounded-full bg-red-500" /> Recording · {Math.floor(elapsed)}s of up to {MAX_PITCH_SECONDS}s
            </span>
          ) : (
            'Teleprompter'
          )}
        </span>
        <button type="button" onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-white/10" aria-label="Close without saving">
          <X className="size-5" />
        </button>
      </div>
      <div ref={scroller} className="relative flex-1 overflow-y-auto px-6 py-[30vh]">
        <p className="mx-auto max-w-2xl text-[26px] leading-relaxed font-medium sm:text-[32px]">
          {text.trim() || 'Introduce yourself: your name, who you help and how, and finish by asking them to tap Save contact.'}
        </p>
        {phase === 'count' && (
          <div className="fixed inset-0 flex items-center justify-center bg-black/60 text-8xl font-bold" aria-live="assertive">
            {count || ''}
          </div>
        )}
      </div>
      <div className="space-y-3 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto h-1.5 max-w-md overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div ref={meter} className="h-full origin-left scale-x-0 bg-emerald-400 transition-transform duration-75" />
        </div>
        {error && <p className="mx-auto max-w-md rounded-xl bg-red-500/15 px-3 py-2 text-center text-sm text-red-200">{error}</p>}
        <div className="flex justify-center">
          {phase === 'ready' && (
            <button type="button" onClick={begin} className="flex items-center gap-2 rounded-full bg-red-500 px-7 py-3.5 text-base font-semibold">
              <Mic className="size-5" /> Start recording
            </button>
          )}
          {phase === 'rec' && (
            <button
              type="button"
              onClick={finish}
              disabled={elapsed < 1}
              className="flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-semibold text-slate-900"
            >
              <Square className="size-4" /> Stop
            </button>
          )}
        </div>
        <p className="text-center text-xs text-slate-500">Hold your phone at chin height, in a quiet room. The words scroll as you go.</p>
      </div>
    </div>
  );
}
