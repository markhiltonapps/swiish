import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CalendarDays, ExternalLink, LayoutDashboard, LogOut, QrCode, ScanLine, Share2, Smartphone, X } from 'lucide-react';
import { TRIAL_DAYS } from '../../shared/plans';
import AuthGate from '../components/AuthGate';
import { ProBadge } from '../components/Pro';
import { Avatar, Button, Spinner, inputClass } from '../components/ui';
import { isIos, isStandalone, useInstallPrompt } from '../lib/install';
import { useMyCard } from '../lib/myCard';
import { isAuthError, useSession } from '../lib/session';
import { api } from '../lib/api';
import type { AccountSummary } from '../../shared/types';

/** The installed app's home screen: My QR, Scan a card, Admin. */
export default function AppHome() {
  return (
    <AuthGate subtitle="Sign in with your email and password.">
      <Hub />
    </AuthGate>
  );
}

function Hub() {
  const { user, account, manager, appName, logout } = useSession();
  const pro = Boolean(account?.pro);
  const onAuthError = useCallback((err: unknown) => isAuthError(err) && logout(), [logout]);
  const { cards, card, setSlug } = useMyCard(onAuthError);

  const share = async () => {
    if (!card) return;
    try {
      await navigator.share({ title: card.name, url: `${window.location.origin}/c/${card.slug}` });
    } catch {
      /* cancelled */
    }
  };

  const tile =
    'flex items-center gap-4 rounded-3xl bg-white p-5 text-left shadow-sm ring-1 ring-slate-200 transition active:scale-[0.98]';

  return (
    <div className="mx-auto min-h-screen max-w-md px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10">
      <header className="flex items-center justify-between py-2">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{account?.name || appName}</h1>
          <p className="truncate text-xs text-slate-500">Signed in as {user?.name}</p>
        </div>
        <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-white" aria-label="Sign out">
          <LogOut className="size-5" />
        </button>
      </header>

      <InstallHint />

      <section className="mt-4 rounded-3xl bg-slate-900 p-5 text-white shadow-lg">
        {cards === null ? (
          <Spinner className="text-slate-500" />
        ) : cards.length === 0 ? (
          <p className="text-sm text-slate-300">
            No cards yet.{' '}
            <Link to="/admin/cards/new" className="font-semibold text-white underline">
              Create your card
            </Link>
          </p>
        ) : (
          <>
            {card ? (
              <div className="flex items-center gap-3">
                <Avatar name={card.name} photoUrl={card.photo_url || undefined} className="size-12 rounded-full bg-slate-700 text-slate-200" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">My card</p>
                  <p className="truncate font-semibold">{card.name}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-300">Which card is yours? Pick it once and this phone will remember.</p>
            )}
            {cards.length > 1 && (
              <select
                className={inputClass + ' mt-3 bg-slate-800 text-white ring-slate-700'}
                value={card?.slug ?? ''}
                onChange={(e) => setSlug(e.target.value)}
                aria-label="My card"
              >
                <option value="">— Choose your card —</option>
                {cards.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            {card && (
              <>
                <Link
                  to="/app/qr"
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-4 text-base font-semibold text-slate-900 transition active:scale-[0.98]"
                >
                  <QrCode className="size-5" /> Show my QR code
                </Link>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <a
                    href={`/c/${card.slug}?from=app`}
                    className="flex items-center justify-center gap-2 rounded-2xl bg-white/10 px-3 py-3 text-sm font-semibold"
                  >
                    <ExternalLink className="size-4" /> View card
                  </a>
                  <button
                    onClick={share}
                    disabled={!('share' in navigator)}
                    className="flex items-center justify-center gap-2 rounded-2xl bg-white/10 px-3 py-3 text-sm font-semibold disabled:opacity-40"
                  >
                    <Share2 className="size-4" /> Share link
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </section>

      <div className="mt-4 space-y-3">
        {user?.is_platform_admin && <CustomersTile tile={tile} />}
        {card && card.has_booking === false && <BookingNudge cardId={card.id} slug={card.slug} tile={tile} pro={pro} />}
        <Link to="/scan" className={tile}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
            <ScanLine className="size-6" />
          </span>
          <span>
            <span className="flex items-center gap-2 font-semibold">
              Scan a business card {!pro && <ProBadge />}
            </span>
            <span className="block text-sm text-slate-500">Photo → contact or CRM lead</span>
          </span>
        </Link>
        <Link to="/admin" className={tile}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
            <LayoutDashboard className="size-6" />
          </span>
          <span>
            <span className="block font-semibold">Dashboard</span>
            <span className="block text-sm text-slate-500">
              {manager ? 'Team cards, leads, analytics and people' : 'My cards, leads and analytics'}
            </span>
          </span>
        </Link>
      </div>
    </div>
  );
}

/** The app owner's way in to every customer: sign-ups, payments and support tools. */
function CustomersTile({ tile }: { tile: string }) {
  const [counts, setCounts] = useState<{ fresh: number; problems: number } | null>(null);
  useEffect(() => {
    api<{ accounts: AccountSummary[] }>('/api/platform/accounts')
      .then(({ accounts }) => {
        const weekAgo = Date.now() - 7 * 86_400_000;
        const at = (s: string) => new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z').getTime();
        setCounts({
          fresh: accounts.filter((a) => a.signup_source === 'self' && at(a.created_at) >= weekAgo).length,
          problems: accounts.filter(
            (a) => !a.comped && (a.payment_failed_at || a.plan_status === 'past_due' || a.plan_status === 'unpaid'),
          ).length,
        });
      })
      .catch(() => setCounts(null));
  }, []);
  return (
    <Link to="/admin/accounts" className={tile + ' ring-2 ring-amber-300'}>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
        <Building2 className="size-6" />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">Customers &amp; billing</span>
        <span className="block text-sm text-slate-500">
          {counts
            ? [`${counts.fresh} new sign-up${counts.fresh === 1 ? '' : 's'} this week`, counts.problems ? `${counts.problems} payment problem${counts.problems === 1 ? '' : 's'}` : '']
                .filter(Boolean)
                .join(' · ')
            : 'Sign-ups, payments and support'}
        </span>
        {counts && counts.problems > 0 && <span className="mt-1 block text-xs font-semibold text-red-600">Needs your attention</span>}
      </span>
    </Link>
  );
}

/** Until the card has a booking link: a one-tap way into the 2-minute setup. */
function BookingNudge({ cardId, slug, tile, pro }: { cardId: number; slug: string; tile: string; pro: boolean }) {
  const key = `app:booking-nudge:${slug}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(key) === 'hidden');
  if (hidden) return null;
  return (
    <div className="relative">
      <Link to={`/admin/cards/${cardId}#booking`} className={tile + ' pr-12'}>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <CalendarDays className="size-6" />
        </span>
        <span>
          <span className="block font-semibold">Let people book a meeting</span>
          <span className="block text-sm text-slate-500">
            {pro ? 'Free, about 2 minutes. Works with Gmail and Outlook.' : `A Pro feature. Try it free for ${TRIAL_DAYS} days.`}
          </span>
        </span>
      </Link>
      <button
        onClick={() => {
          localStorage.setItem(key, 'hidden');
          setHidden(true);
        }}
        className="absolute top-3 right-3 rounded p-1 text-slate-400 hover:bg-slate-100"
        aria-label="Not now"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

function InstallHint() {
  const install = useInstallPrompt();
  const [hidden, setHidden] = useState(() => isStandalone() || localStorage.getItem('app:install-hint') === 'hidden');
  if (hidden) return null;
  const ios = isIos();
  if (!install && !ios) return null; // nothing useful to offer on this browser
  const dismiss = () => {
    localStorage.setItem('app:install-hint', 'hidden');
    setHidden(true);
  };
  return (
    <div className="mt-2 flex items-start gap-3 rounded-2xl bg-sky-50 p-4 text-sm text-sky-900 ring-1 ring-sky-200">
      <Smartphone className="mt-0.5 size-5 shrink-0" />
      <div className="flex-1">
        <p className="font-semibold">Install this app on your phone</p>
        {install ? (
          <Button className="mt-2 px-3 py-1.5" onClick={install}>
            Install
          </Button>
        ) : (
          <p className="mt-0.5 text-sky-800">
            In Safari, tap the <strong>Share</strong> button, then <strong>Add to Home Screen</strong>.
          </p>
        )}
      </div>
      <button onClick={dismiss} className="rounded p-1 text-sky-700 hover:bg-sky-100" aria-label="Dismiss">
        <X className="size-4" />
      </button>
    </div>
  );
}
