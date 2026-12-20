import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronDown, Globe, Mail, MapPin, Phone, Play, QrCode, Send, Square, UserPlus, CalendarDays } from 'lucide-react';
import { BRAND } from '../../shared/brand';
import type { PublicCard } from '../../shared/types';
import { socialLabel } from '../../shared/social';
import { displayUrl, telHref } from '../../shared/util';
import { Hologram, SILHOUETTE_SVG, framePortrait, glowColor, loadImage, samplePortrait } from '../lib/hologram';
import { PitchPlayer, saveWordIndexes, type PitchState } from '../lib/pitch';
import AtomMark from './AtomMark';
import { Bio, Row } from './CardView';
import SocialIcon from './SocialIcon';
import { cx } from './ui';

interface Props {
  card: PublicCard;
  /** In the editor preview, links are inert and nothing is counted. */
  preview?: boolean;
  /** Count pitch plays (off when the owner opens their own card from the app). */
  track?: boolean;
  onShareInfo?: () => void;
  onShowQr?: () => void;
  /** Opens the booking page in a sheet; without it the link opens in a new tab. */
  onBook?: () => void;
}

interface FloatLink {
  type: string;
  label: string;
  url: string;
}

const CAPTION_WORDS = 7;

/** The glow colour: the card's own choice or its theme colour, lightened if it's too dark to glow. */
export function holoColor(card: Pick<PublicCard, 'holo_color' | 'theme_color'>): string {
  return glowColor(card.holo_color || card.theme_color || '#7cf5c8');
}

/** The particle portrait on its projector disc. Spins when dragged sideways. */
export function HologramStage({
  card,
  level,
  className,
}: {
  card: Pick<PublicCard, 'name' | 'holo_photo_url' | 'photo_url' | 'holo_color' | 'theme_color'>;
  level?: () => number;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const holo = useRef<Hologram | null>(null);
  const levelRef = useRef(level);
  levelRef.current = level;
  const color = holoColor(card);
  const src = card.holo_photo_url || card.photo_url || '';

  useEffect(() => {
    if (!canvas.current) return;
    holo.current = new Hologram(canvas.current, { color, level: () => levelRef.current?.() ?? 0 });
    return () => holo.current?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    holo.current?.setColor(color);
  }, [color]);

  useEffect(() => {
    let cancelled = false;
    const cutout = Boolean(card.holo_photo_url);
    const outline = async () => {
      const img = await loadImage(SILHOUETTE_SVG);
      if (!cancelled) holo.current?.setPoints(samplePortrait(img, false));
    };
    if (!src) void outline().catch(() => undefined);
    else
      loadImage(src)
        .then((img) => {
          if (!cancelled) holo.current?.setPhoto(framePortrait(img, cutout));
        })
        // A photo that can't be loaded: show the plain glowing outline instead.
        .catch(() => (cancelled ? undefined : outline()))
        .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [src, card.holo_photo_url]);

  return (
    <canvas
      ref={canvas}
      tabIndex={0}
      role="img"
      aria-label={`Hologram of ${card.name || 'the card owner'}. Drag sideways, or use the left and right arrow keys, to spin it.`}
      className={cx('block h-full w-full cursor-grab touch-pan-y active:cursor-grabbing', className)}
    />
  );
}

export default function HologramCard({ card, preview, track = true, onShareInfo, onShowQr, onBook }: Props) {
  const color = holoColor(card);
  const style = { '--brand': color, '--holo': color } as CSSProperties;
  const subtitle = [card.title, card.company].filter(Boolean).join(' · ');
  const inert = preview ? (e: React.MouseEvent) => e.preventDefault() : undefined;
  const hasPitch = Boolean(card.pitch_audio_url);
  const [state, setState] = useState<PitchState>('idle');
  const [word, setWord] = useState(-1);
  const [notice, setNotice] = useState('');
  const details = useRef<HTMLDivElement>(null);

  const player = useMemo(() => {
    if (!card.pitch_audio_url) return null;
    return new PitchPlayer(card.pitch_audio_url, card.pitch_text, card.pitch_seconds, {
      onState: setState,
      onWord: setWord,
      onError: setNotice,
      onComplete: () => {
        if (track && !preview) sendEvent(card.slug, 'pitch_done');
      },
    });
  }, [card.pitch_audio_url, card.pitch_text, card.pitch_seconds, card.slug, track, preview]);

  useEffect(() => {
    if (!player) return;
    // Fetch the recording once the hologram has had its moment, so the first tap plays at once.
    const t = window.setTimeout(() => void player.prefetch(), preview ? 0 : 1200);
    return () => {
      window.clearTimeout(t);
      player.destroy();
      setState('idle');
      setWord(-1);
    };
  }, [player, preview]);

  useEffect(() => {
    if (state === 'idle') {
      const t = window.setTimeout(() => setWord(-1), 1400);
      return () => window.clearTimeout(t);
    }
  }, [state]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const words = player?.words ?? [];
  const saveAt = useMemo(() => saveWordIndexes(words), [words]);
  const glow = state === 'playing' && saveAt.some((k) => word >= k - 1 && word <= k + 4);

  const togglePitch = () => {
    if (!player) return;
    if (state === 'idle') {
      player.play();
      if (track && !preview) sendEvent(card.slug, 'pitch');
    } else player.stop();
  };

  // Floating buttons beside the hologram: up to six, keeping the website. Booking has its own button.
  const extras: FloatLink[] = [];
  if (card.website) extras.push({ type: 'website', label: 'Website', url: card.website });
  const book = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!preview) onBook?.();
  };
  const bookClick = preview ? inert : onBook ? book : undefined;
  const floats: FloatLink[] = [
    ...card.socials.slice(0, Math.max(0, 6 - extras.length)).map((s) => ({ type: s.type, label: socialLabel(s), url: s.url })),
    ...extras,
  ];
  const left = floats.filter((_, i) => i % 2 === 0);
  const right = floats.filter((_, i) => i % 2 === 1);
  const mapsUrl = card.address ? `https://maps.google.com/?q=${encodeURIComponent(card.address)}` : '';
  const hasDetails = Boolean(card.phone || card.email || card.website || card.address || card.bio || card.socials.length || card.booking_url);
  const capStart = word < 0 ? 0 : Math.floor(word / CAPTION_WORDS) * CAPTION_WORDS;
  const surface = 'bg-white/[0.04] ring-white/10';

  return (
    <div style={style} className="min-h-full bg-[#05070a] text-white">
      <div className="mx-auto max-w-md">
        <section
          className={cx(
            'relative flex flex-col overflow-hidden',
            preview ? 'h-[720px]' : 'h-[100svh] max-h-[920px] min-h-[600px]',
          )}
          style={{ background: `radial-gradient(120% 60% at 50% 100%, color-mix(in srgb, ${color} 14%, #05070a), #05070a 62%)` }}
        >
          <header className="px-5 pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
            <h1 className="text-[28px] leading-tight font-bold tracking-tight" style={{ textShadow: `0 0 18px color-mix(in srgb, ${color} 45%, transparent)` }}>
              {card.name || 'Your name'}
            </h1>
            {subtitle && <p className="mt-1 text-sm font-semibold text-[var(--holo)]">{subtitle}</p>}
          </header>

          <div className="relative min-h-0 flex-1">
            <HologramStage card={card} level={() => player?.level() ?? 0} className="absolute inset-0" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-50"
              style={{ background: 'repeating-linear-gradient(to bottom, transparent 0 2px, rgba(0,0,0,.3) 2px 3px)' }}
            />
            {[left, right].map((side, si) => (
              <ul key={si} className={cx('absolute top-[24%] z-10 flex flex-col gap-4', si ? 'right-3' : 'left-3')}>
                {side.map((l, i) => (
                  <li key={l.url + i} className="holo-bob" style={{ animationDelay: `${-(i + si) * 1.1}s` }}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={inert}
                      aria-label={l.label}
                      title={l.label}
                      className="holo-rise flex size-11 items-center justify-center rounded-full border bg-[rgba(5,9,13,.75)] text-[var(--holo)]"
                      style={{
                        animationDelay: `${0.5 + (i * 2 + si) * 0.15}s`,
                        borderColor: `color-mix(in srgb, ${color} 60%, transparent)`,
                        boxShadow: `0 0 16px color-mix(in srgb, ${color} 35%, transparent)`,
                      }}
                    >
                      <SocialIcon type={l.type} />
                    </a>
                  </li>
                ))}
              </ul>
            ))}
            <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-[rgba(5,9,13,.7)] px-3 py-0.5 text-[13px] whitespace-nowrap text-slate-300">
              Drag me to spin
            </p>
          </div>

          <p className="min-h-14 px-5 pt-1.5 text-center text-[17px] leading-snug text-slate-200" aria-live="polite">
            {word >= 0 &&
              words.slice(capStart, capStart + CAPTION_WORDS).map((w, j) => {
                const k = capStart + j;
                return (
                  <span
                    key={k}
                    className={k < word ? 'opacity-85' : k === word ? 'text-white' : 'opacity-40'}
                    style={k === word ? { textShadow: `0 0 10px color-mix(in srgb, ${color} 70%, transparent)` } : undefined}
                  >
                    {w}{' '}
                  </span>
                );
              })}
          </p>

          <div className="space-y-2.5 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className={cx('grid gap-2.5', hasPitch ? 'grid-cols-2' : 'grid-cols-1')}>
              <a
                href={preview ? undefined : `/api/vcard/${card.slug}`}
                onClick={inert}
                className={cx(
                  'flex min-h-[52px] items-center justify-center gap-1.5 rounded-full bg-[#ffd166] px-2 text-[15px] font-semibold whitespace-nowrap text-[#1d1503] transition active:scale-[0.98]',
                  glow && 'shadow-[0_0_0_4px_rgba(255,209,102,.35),0_0_30px_rgba(255,209,102,.85)]',
                )}
              >
                <UserPlus className="size-5" /> Save contact
              </a>
              {hasPitch && (
                <button
                  type="button"
                  onClick={togglePitch}
                  aria-pressed={state !== 'idle'}
                  className={cx(
                    'flex min-h-[52px] items-center justify-center gap-1.5 rounded-full border px-2 text-[15px] font-semibold whitespace-nowrap transition active:scale-[0.98]',
                    state !== 'idle' ? 'border-[var(--holo)] text-[var(--holo)]' : 'border-white/30 bg-white/[0.07] text-white',
                  )}
                >
                  {state === 'idle' ? <Play className="size-5" /> : <Square className="size-4" />}
                  {state === 'idle' ? 'Hear my pitch' : state === 'loading' ? 'Loading…' : 'Stop'}
                </button>
              )}
            </div>
            {card.booking_url ? (
              <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <a
                  href={preview ? undefined : card.booking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={bookClick}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[var(--holo)] px-2 text-[13px] font-semibold whitespace-nowrap text-[var(--holo)] transition active:scale-[0.98]"
                >
                  <CalendarDays className="size-4 shrink-0" /> Book a meeting
                </a>
                <button
                  type="button"
                  onClick={preview ? undefined : onShareInfo}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-white/15 px-2 text-[13px] font-semibold whitespace-nowrap text-slate-200 transition active:scale-[0.98]"
                >
                  <Send className="size-4 shrink-0" /> Share your info
                </button>
                <button
                  type="button"
                  onClick={preview ? undefined : onShowQr}
                  aria-label="Share my QR"
                  title="Share my QR"
                  className="flex size-11 items-center justify-center rounded-full border border-white/15 text-slate-200 transition active:scale-[0.98]"
                >
                  <QrCode className="size-5" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={preview ? undefined : onShareInfo}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-3 text-sm font-semibold text-slate-200 transition active:scale-[0.98]"
                >
                  <Send className="size-4" /> Share your info
                </button>
                <button
                  type="button"
                  onClick={preview ? undefined : onShowQr}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-3 text-sm font-semibold text-slate-200 transition active:scale-[0.98]"
                >
                  <QrCode className="size-4" /> Share my QR
                </button>
              </div>
            )}
            {hasDetails && (
              <button
                type="button"
                onClick={() => details.current?.scrollIntoView({ behavior: 'smooth' })}
                className="mx-auto flex min-h-9 items-center gap-1 text-[13px] text-slate-400"
              >
                More about {card.name.split(' ')[0] || 'me'} <ChevronDown className="size-4" />
              </button>
            )}
          </div>
          {notice && (
            <p role="status" className="absolute inset-x-6 bottom-28 z-20 rounded-2xl bg-white px-4 py-2.5 text-center text-sm text-slate-900 shadow-xl">
              {notice}
            </p>
          )}
        </section>

        <div ref={details} className="space-y-4 px-5 pt-6 pb-10">
          {(card.phone || card.email || card.website || card.address) && (
            <ul className={cx('divide-y divide-white/10 overflow-hidden rounded-2xl ring-1', surface)}>
              {card.phone && <Row href={telHref(card.phone)} icon={<Phone />} label="Mobile" value={card.phone} muted="text-slate-400" onClick={inert} />}
              {card.email && <Row href={`mailto:${card.email}`} icon={<Mail />} label="Email" value={card.email} muted="text-slate-400" onClick={inert} />}
              {card.website && (
                <Row href={card.website} icon={<Globe />} label="Website" value={displayUrl(card.website)} muted="text-slate-400" external onClick={inert} />
              )}
              {card.address && <Row href={mapsUrl} icon={<MapPin />} label="Address" value={card.address} muted="text-slate-400" external onClick={inert} />}
            </ul>
          )}
          {card.booking_url && (
            <a
              href={preview ? undefined : card.booking_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={bookClick}
              className={cx('flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold ring-1 transition active:scale-[0.98]', surface)}
            >
              <CalendarDays className="size-4 text-[var(--holo)]" /> Book a meeting
            </a>
          )}
          {card.bio && (
            <section className={cx('rounded-2xl p-5 ring-1', surface)}>
              <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">About</h2>
              <Bio text={card.bio} />
            </section>
          )}
          {card.socials.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              {card.socials.map((s, i) => (
                <a
                  key={i}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={inert}
                  className={cx('inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 transition active:scale-[0.97]', surface)}
                >
                  <span className="text-[var(--holo)]">
                    <SocialIcon type={s.type} className="size-4" />
                  </span>
                  {socialLabel(s)}
                </a>
              ))}
            </div>
          )}
          <a
            href={`${BRAND.url}?ref=card`}
            target="_blank"
            rel="noopener"
            onClick={inert}
            className="flex items-center justify-center gap-1.5 pt-6 text-xs text-slate-400 transition hover:opacity-80"
          >
            <AtomMark className="size-4" />
            Powered by{' '}
            <span className="font-semibold">
              Neato<span className="text-[#f75a33]">_</span>Bizcard
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}

function sendEvent(slug: string, event: 'pitch' | 'pitch_done') {
  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, event }),
    keepalive: true,
  }).catch(() => undefined);
}
