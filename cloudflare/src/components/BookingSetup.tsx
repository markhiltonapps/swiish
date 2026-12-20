import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CalendarCheck, Check, ClipboardPaste, Copy, ExternalLink, Eye, Link2, UserPlus } from 'lucide-react';
import { bookingTarget, extractUrl } from '../lib/booking';
import { Button, cx, inputClass } from './ui';

const BookingSheet = lazy(() => import('./BookingSheet'));

const CAL_SIGNUP = 'https://cal.com/signup';
// Where Cal.com users connect (or check) their Google or Outlook calendar after sign-up.
const CAL_CALENDARS = 'https://app.cal.com/settings/my-account/calendars';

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
        {back && !link && (
          <div className="mb-3 text-sm text-amber-900">
            <p className="font-semibold">Welcome back! Two quick checks:</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5">
              <li>
                Did you <strong>connect your Google or Outlook calendar</strong>? If you skipped it,{' '}
                <a href={CAL_CALENDARS} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                  connect it now
                </a>
                .
              </li>
              <li>
                Copy your meeting link in Cal.com, then tap <strong>Paste</strong>.
              </li>
            </ol>
          </div>
        )}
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
        {link && valid && unsaved && <CalendarCheckReminder provider={target?.provider ?? ''} />}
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
              <li className="-mx-2 rounded-xl bg-amber-50 p-2 ring-2 ring-amber-300">
                <div className="flex items-start gap-3">
                  <StepBadge n={2} icon={<CalendarCheck className="size-4" />} tone="amber" />
                  <div className="pt-1 text-amber-950">
                    <p className="flex items-center gap-1 text-xs font-bold tracking-wide text-amber-800 uppercase">
                      <AlertTriangle className="size-3.5" /> Don’t skip this one
                    </p>
                    <p className="mt-0.5">
                      When Cal.com asks, choose <strong>Google</strong> or <strong>Outlook</strong> and tap <strong>Allow</strong>.
                    </p>
                    <p className="mt-1 text-xs text-amber-900">
                      This is how it knows when you’re already busy. Skip it and people can book you on top of other meetings.
                    </p>
                  </div>
                </div>
              </li>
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
      <StepBadge n={n} icon={icon} />
      <span className="pt-1">{children}</span>
    </li>
  );
}

function StepBadge({ n, icon, tone }: { n: number; icon: React.ReactNode; tone?: 'amber' }) {
  return (
    <span
      className={cx(
        'relative flex size-7 shrink-0 items-center justify-center rounded-full',
        tone === 'amber' ? 'bg-amber-200 text-amber-900' : 'bg-slate-100 text-slate-600',
      )}
    >
      {icon}
      <span
        className={cx(
          'absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full text-[10px] font-bold text-white',
          tone === 'amber' ? 'bg-amber-600' : 'bg-slate-900',
        )}
      >
        {n}
      </span>
    </span>
  );
}

/** Before a new link is saved: one last nudge to make sure busy times are blocked out. */
function CalendarCheckReminder({ provider }: { provider: string }) {
  const cal = provider === 'Cal.com';
  return (
    <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-300">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
      <div>
        <p className="font-semibold">Last check: is your calendar connected?</p>
        <p className="mt-0.5 text-amber-900">
          Make sure your Google or Outlook calendar is connected in {provider || 'your booking page'}, so people can only pick times
          you’re free.
        </p>
        {cal && (
          <a
            href={CAL_CALENDARS}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex items-center gap-1 font-semibold text-amber-900 underline"
          >
            Check in Cal.com <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
