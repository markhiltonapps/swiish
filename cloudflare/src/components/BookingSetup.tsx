import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { CalendarCheck, Check, ClipboardPaste, Copy, ExternalLink, Eye, Link2, UserPlus } from 'lucide-react';
import { bookingTarget, extractUrl } from '../lib/booking';
import { Button, cx, inputClass } from './ui';

const BookingSheet = lazy(() => import('./BookingSheet'));

const CAL_SIGNUP = 'https://cal.com/signup';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** The link as last saved, to tell "saved" from "paste it, then save". */
  saved: string;
  saving: boolean;
  name: string;
}

/**
 * Card editor → Meetings. People without a booking page are walked through getting a free one
 * (Cal.com connects their Gmail or Outlook for them), then paste it back with one tap.
 */
export default function BookingSetup({ value, onChange, saved, saving, name }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false); // opened Cal.com's sign-up in another tab
  const [back, setBack] = useState(false); // ...and came back
  const [pasteNote, setPasteNote] = useState('');
  const [trying, setTrying] = useState(false);

  const link = value.trim();
  const target = link ? bookingTarget(link) : null;
  const valid = Boolean(extractUrl(link));
  const unsaved = link !== saved.trim();

  // Back from Cal.com: point at the paste button.
  useEffect(() => {
    if (!away) return;
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      setBack(true);
      box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    return () => {
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
    };
  }, [away]);

  const take = (text: string) => {
    const url = extractUrl(text);
    if (!url) return false;
    onChange(url);
    setBack(false);
    setAway(false);
    setPasteNote('');
    return true;
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!take(text)) setPasteNote('There’s no link on your clipboard yet. Copy your booking link, then tap Paste again.');
    } catch {
      setPasteNote('Your browser didn’t allow pasting. Press and hold the box, then choose Paste.');
      input.current?.focus();
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Adds a <strong>Book a meeting</strong> button. Visitors pick a time on your calendar without leaving your card.
      </p>

      <div ref={box} className={cx('rounded-2xl p-3 transition', back && !link ? 'bg-amber-50 ring-2 ring-amber-300' : 'bg-slate-50 ring-1 ring-slate-200')}>
        {back && !link && <p className="mb-2 text-sm font-semibold text-amber-900">Welcome back! Copy your link in Cal.com, then tap Paste.</p>}
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
          Your booking link
        </label>
        <div className="flex gap-2">
          <input
            id={id}
            ref={input}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onPaste={(e) => {
              if (take(e.clipboardData.getData('text'))) e.preventDefault();
            }}
            placeholder="cal.com/you/30min"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className={cx(inputClass, 'min-w-0 flex-1')}
          />
          {'clipboard' in navigator && 'readText' in navigator.clipboard && (
            <Button type="button" variant="secondary" onClick={paste} className="shrink-0">
              <ClipboardPaste className="size-4" /> Paste
            </Button>
          )}
        </div>
        {pasteNote && <p className="mt-1.5 text-xs text-amber-800">{pasteNote}</p>}
        {link && target && (
          <p className={cx('mt-1.5 text-xs', valid ? (target.embedUrl ? 'text-emerald-700' : 'text-slate-500') : 'text-red-600')}>
            {!valid ? (
              'That doesn’t look like a web address. Copy the link from your booking page and paste it here.'
            ) : target.embedUrl ? (
              <>
                <Check className="mr-1 inline size-3.5 align-[-2px]" />
                {target.provider} · opens right on your card
              </>
            ) : (
              <>{target.provider ? `${target.provider} · ` : ''}opens in a new tab</>
            )}
          </p>
        )}
        {link && valid && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {target?.embedUrl && (
              <Button type="button" variant="secondary" onClick={() => setTrying(true)}>
                <Eye className="size-4" /> See what visitors see
              </Button>
            )}
            {unsaved ? (
              <Button type="submit" loading={saving} data-keep-scroll="1">
                Save card
              </Button>
            ) : (
              <span className="flex items-center gap-1 text-sm font-medium text-emerald-700">
                <CalendarCheck className="size-4" /> Saved. Your card has a Book a meeting button.
              </span>
            )}
          </div>
        )}
      </div>

      {!link && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl p-4 ring-1 ring-slate-200">
            <p className="font-semibold">No booking link yet?</p>
            <p className="mt-0.5 text-sm text-slate-500">Get one free in about 2 minutes.</p>
            <ol className="mt-3 space-y-2.5 text-sm text-slate-700">
              <Step n={1} icon={<UserPlus className="size-4" />}>
                Sign up at Cal.com (free)
              </Step>
              <Step n={2} icon={<CalendarCheck className="size-4" />}>
                When it asks, connect your <strong>Google</strong> or <strong>Outlook</strong> calendar
              </Step>
              <Step n={3} icon={<Copy className="size-4" />}>
                Copy your meeting link and come back here
              </Step>
              <Step n={4} icon={<ClipboardPaste className="size-4" />}>
                Tap <strong>Paste</strong>, then <strong>Save card</strong>
              </Step>
            </ol>
            <a
              href={CAL_SIGNUP}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                setAway(true);
                setBack(false);
              }}
              className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98]"
            >
              Get my free booking link <ExternalLink className="size-4" />
            </a>
            <p className="mt-2 text-xs text-slate-500">Cal.com blocks out times you’re busy and sends the invites. This page stays open.</p>
          </div>
          <div className="rounded-2xl p-4 ring-1 ring-slate-200">
            <p className="font-semibold">Already have one?</p>
            <p className="mt-0.5 text-sm text-slate-500">Paste it above. These open right on your card:</p>
            <ul className="mt-3 space-y-1 text-sm text-slate-700">
              {['Neato Ventures booking calendars', 'Cal.com', 'Calendly', 'Google Calendar appointment schedules', 'TidyCal, SavvyCal, Zcal, HubSpot'].map(
                (s) => (
                  <li key={s} className="flex items-start gap-2">
                    <Link2 className="mt-0.5 size-3.5 shrink-0 text-slate-400" /> {s}
                  </li>
                ),
              )}
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              Microsoft Bookings and other links work too; they open in a new tab. Neato Ventures customers: open your bookable, connect
              Google or Microsoft 365, and copy its share link.
            </p>
          </div>
        </div>
      )}

      {trying && target?.embedUrl && (
        <Suspense fallback={null}>
          <BookingSheet url={target.embedUrl} pageUrl={extractUrl(link) ?? link} name={name || 'you'} onClose={() => setTrying(false)} />
        </Suspense>
      )}
    </div>
  );
}

function Step({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
        {icon}
        <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">{n}</span>
      </span>
      <span className="pt-1">{children}</span>
    </li>
  );
}
