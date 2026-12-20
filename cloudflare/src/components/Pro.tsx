import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { PRO_PRICE, TRIAL_DAYS } from '../../shared/plans';
import { useSession } from '../lib/session';
import { cx } from './ui';

/** True when the signed-in person's company has Pro (paid, trialing, or given free). */
export function usePro(): boolean {
  const { account } = useSession();
  return Boolean(account?.pro);
}

export function ProBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-800 uppercase ring-1 ring-amber-300',
        className,
      )}
    >
      <Sparkles className="size-2.5" /> Pro
    </span>
  );
}

/** Shown in place of a Pro feature on the Free plan. */
export function UpgradeCard({ title, children, compact }: { title: string; children?: ReactNode; compact?: boolean }) {
  const { manager } = useSession();
  return (
    <div className={cx('rounded-2xl bg-amber-50 ring-1 ring-amber-200', compact ? 'p-4' : 'p-6')}>
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-900">
          <Sparkles className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {title} {!compact && <ProBadge />}
          </p>
          {children && <div className="mt-1 text-sm text-slate-700">{children}</div>}
          {manager ? (
            <Link
              to="/admin/billing"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Try Pro free for {TRIAL_DAYS} days
            </Link>
          ) : (
            <p className="mt-2 text-xs text-slate-600">Ask your account owner or admin to turn on Pro.</p>
          )}
          <p className="mt-2 text-xs text-slate-500">Then {PRO_PRICE} per person per month. Cancel any time.</p>
        </div>
      </div>
    </div>
  );
}
