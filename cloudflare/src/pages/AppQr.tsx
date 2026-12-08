import { useCallback, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import LoginForm from '../components/LoginForm';
import QrPanel from '../components/QrPanel';
import { FullPageSpinner } from '../components/ui';
import { useMyCard } from '../lib/myCard';
import { isAuthError, useSession } from '../lib/session';

/** Full-screen "My QR" view for showing to someone across the table. */
export default function AppQr() {
  const { loading, role } = useSession();
  if (loading) return <FullPageSpinner />;
  if (!role) return <LoginForm title="Sign in" subtitle="Use your admin password or team PIN." pinMode />;
  return <QrScreen />;
}

function QrScreen() {
  const { logout } = useSession();
  const onAuthError = useCallback((err: unknown) => isAuthError(err) && logout(), [logout]);
  const { cards, card } = useMyCard(onAuthError);

  // Keep the screen awake while the QR code is showing (where the browser supports it).
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    const acquire = () => wl?.request('screen').then((l) => (lock = l)).catch(() => undefined);
    acquire();
    const onVisible = () => document.visibilityState === 'visible' && acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => undefined);
    };
  }, []);

  if (cards === null) return <FullPageSpinner />;
  if (!card) return <Navigate to="/app" replace />;

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-md px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-10">
        <div className="flex items-center gap-2 py-2">
          <Link to="/app" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Back">
            <ChevronLeft className="size-6" />
          </Link>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Scan to connect with</p>
            <h1 className="truncate text-xl font-bold">{card.name}</h1>
          </div>
        </div>
        <div className="mt-2">
          <QrPanel slug={card.slug} name={card.name} large />
        </div>
      </div>
    </div>
  );
}
