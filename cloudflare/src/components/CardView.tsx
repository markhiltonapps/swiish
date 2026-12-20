import type { CSSProperties, ReactNode } from 'react';
import { CalendarDays, Globe, Link as LinkIcon, Mail, MapPin, MessageCircle, Phone, QrCode, Send, UserPlus } from 'lucide-react';
import { BRAND } from '../../shared/brand';
import AtomMark from './AtomMark';
import type { PublicCard } from '../../shared/types';
import { socialLabel } from '../../shared/social';
import { bioInline, parseBio } from '../../shared/bio';
import { displayUrl, readableTextColor, telHref } from '../../shared/util';
import { Avatar, cx } from './ui';

interface Props {
  card: PublicCard;
  /** In the admin preview, buttons are inert. */
  preview?: boolean;
  onShareInfo?: () => void;
  onShowQr?: () => void;
  /** Opens the booking page in a sheet; without it the link opens in a new tab. */
  onBook?: () => void;
}

export default function CardView({ card, preview, onShareInfo, onShowQr, onBook }: Props) {
  const dark = card.theme_mode === 'dark';
  const onBrand = readableTextColor(card.theme_color);
  const style = { '--brand': card.theme_color, '--on-brand': onBrand } as CSSProperties;
  const subtitle = [card.title, card.company].filter(Boolean).join(' · ');
  const banner = card.banner_color || card.theme_color;
  const mapsUrl = card.address ? `https://maps.google.com/?q=${encodeURIComponent(card.address)}` : '';

  const surface = dark ? 'bg-slate-900 ring-white/10' : 'bg-white ring-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const inert = preview ? (e: React.MouseEvent) => e.preventDefault() : undefined;

  return (
    <div style={style} className={cx('min-h-full', dark ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-900')}>
      <div className="mx-auto max-w-md pb-10">
        <div
          className="h-36 bg-cover bg-center sm:rounded-b-3xl"
          style={
            card.cover_url
              ? { backgroundImage: `url("${card.cover_url}")` }
              : { background: `linear-gradient(135deg, ${banner} 0%, color-mix(in srgb, ${banner} 70%, #000) 100%)` }
          }
        />
        <div className="-mt-16 px-5 text-center">
          <Avatar
            name={card.name}
            photoUrl={card.photo_url}
            className={cx('mx-auto size-32 rounded-full text-3xl shadow-lg ring-4', dark ? 'ring-slate-950' : 'ring-white')}
          />
          <h1 className="mt-4 text-2xl font-bold tracking-tight">{card.name || 'Your name'}</h1>
          {subtitle && <p className={cx('mt-1 text-base', muted)}>{subtitle}</p>}
        </div>

        <div className="mt-6 space-y-3 px-5">
          <a
            href={preview ? undefined : `/api/vcard/${card.slug}`}
            onClick={inert}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand)] px-5 py-4 text-base font-semibold text-[var(--on-brand)] shadow-lg shadow-black/10 transition active:scale-[0.98]"
          >
            <UserPlus className="size-5" /> Save to Contacts
          </a>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={preview ? undefined : onShareInfo}
              className={cx('flex items-center justify-center gap-2 rounded-2xl px-3 py-3.5 text-sm font-semibold ring-1 transition active:scale-[0.98]', surface)}
            >
              <Send className="size-4" /> Share Your Info
            </button>
            <button
              type="button"
              onClick={preview ? undefined : onShowQr}
              className={cx('flex items-center justify-center gap-2 rounded-2xl px-3 py-3.5 text-sm font-semibold ring-1 transition active:scale-[0.98]', surface)}
            >
              <QrCode className="size-4" /> Share My QR
            </button>
          </div>
        </div>

        {(card.phone || card.email || card.website || card.address) && (
          <ul className={cx('mx-5 mt-6 divide-y overflow-hidden rounded-2xl ring-1', surface, dark ? 'divide-white/10' : 'divide-slate-100')}>
            {card.phone && (
              <Row href={telHref(card.phone)} icon={<Phone />} label="Mobile" value={card.phone} muted={muted} onClick={inert} />
            )}
            {card.email && (
              <Row href={`mailto:${card.email}`} icon={<Mail />} label="Email" value={card.email} muted={muted} onClick={inert} />
            )}
            {card.website && (
              <Row href={card.website} icon={<Globe />} label="Website" value={displayUrl(card.website)} muted={muted} external onClick={inert} />
            )}
            {card.address && (
              <Row href={mapsUrl} icon={<MapPin />} label="Address" value={card.address} muted={muted} external onClick={inert} />
            )}
          </ul>
        )}

        {card.booking_url && (
          <div className="mt-4 px-5">
            <a
              href={card.booking_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={
                preview
                  ? inert
                  : onBook &&
                    ((e) => {
                      e.preventDefault();
                      onBook();
                    })
              }
              className={cx('flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold ring-1 transition active:scale-[0.98]', surface)}
            >
              <CalendarDays className="size-4 text-[var(--brand)]" /> Book a meeting
            </a>
          </div>
        )}

        {card.bio && (
          <section className={cx('mx-5 mt-4 rounded-2xl p-5 ring-1', surface)}>
            <h2 className={cx('mb-2 text-xs font-semibold tracking-wider uppercase', muted)}>About</h2>
            <Bio text={card.bio} />
          </section>
        )}

        {card.socials.length > 0 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2 px-5">
            {card.socials.map((s, i) => (
              <a
                key={i}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={inert}
                className={cx('inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 transition active:scale-[0.97]', surface)}
              >
                {s.type === 'whatsapp' || s.type === 'telegram' ? (
                  <MessageCircle className="size-4 text-[var(--brand)]" />
                ) : (
                  <LinkIcon className="size-4 text-[var(--brand)]" />
                )}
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
          className={cx('mt-10 flex items-center justify-center gap-1.5 text-xs transition hover:opacity-80', muted)}
        >
          <AtomMark className="size-4" />
          Powered by{' '}
          <span className="font-semibold">
            Neato<span className="text-[#f75a33]">_</span>Bizcard
          </span>
        </a>
      </div>
    </div>
  );
}

export function Row({
  href,
  icon,
  label,
  value,
  muted,
  external,
  onClick,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  value: string;
  muted: string;
  external?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}) {
  return (
    <li>
      <a
        href={href}
        onClick={onClick}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="flex items-center gap-4 px-4 py-3.5 transition active:opacity-70"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand)] [&>svg]:size-5">
          {icon}
        </span>
        <span className="min-w-0 text-left">
          <span className={cx('block text-xs', muted)}>{label}</span>
          <span className="block truncate text-[15px] font-medium whitespace-pre-line">{value}</span>
        </span>
      </a>
    </li>
  );
}

function Inline({ text }: { text: string }) {
  return (
    <>
      {bioInline(text).map((part, i) =>
        part.bold ? (
          <strong key={i} className="font-semibold">
            {part.text}
          </strong>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/** The About text, with bullets, bold terms and paragraphs (see shared/bio.ts). */
export function Bio({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-[15px] leading-relaxed">
      {parseBio(text).map((block, i) =>
        block.type === 'p' ? (
          <p key={i}>
            {block.lines.map((line, j) => (
              <span key={j}>
                {j > 0 && <br />}
                <Inline text={line} />
              </span>
            ))}
          </p>
        ) : (
          <ul key={i} className="space-y-2.5">
            {block.items.map((item, j) => (
              <li key={j} className="flex gap-3">
                <span aria-hidden="true" className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
                <span>
                  {item.term && (
                    <>
                      <strong className="font-semibold">
                        <Inline text={item.term} />:
                      </strong>{' '}
                    </>
                  )}
                  <Inline text={item.text} />
                </span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
