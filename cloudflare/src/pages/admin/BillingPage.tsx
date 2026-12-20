import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, CreditCard, Gift, Sparkles } from 'lucide-react';
import { FREE_FEATURES, PRO_FEATURES, PRO_PRICE_CENTS, TRIAL_DAYS, type AccountPlan } from '../../../shared/plans';
import { Alert, Button, Spinner, cx } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';

const STATUS_TEXT: Record<AccountPlan['status'], string> = {
  free: 'Free',
  trialing: 'Pro · free trial',
  active: 'Pro',
  past_due: 'Pro · payment problem',
  unpaid: 'Free · payment failed',
  canceled: 'Free · Pro canceled',
  incomplete: 'Free · checkout not finished',
};

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '';

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The company's plan: start the free trial, upgrade, or manage billing in Stripe. */
export default function BillingPage() {
  const { manager, refresh } = useSession();
  const [params, setParams] = useSearchParams();
  const [plan, setPlan] = useState<AccountPlan | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(params.get('checkout') === 'done');

  const load = useCallback(async () => {
    const d = await api<{ plan: AccountPlan }>('/api/billing');
    setPlan(d.plan);
    return d.plan;
  }, []);

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
  }, [load]);

  // Back from Stripe Checkout: Stripe tells us about the new subscription a moment later.
  useEffect(() => {
    if (!waiting) return;
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      const p = await load().catch(() => null);
      if (p?.pro || tries >= 15) {
        clearInterval(timer);
        setWaiting(false);
        setParams({}, { replace: true });
        void refresh();
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [waiting, load, refresh, setParams]);

  const go = async (path: string) => {
    setBusy(true);
    setError('');
    try {
      const { url } = await api<{ url: string }>(path, { method: 'POST' });
      window.location.href = url;
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  if (!plan) return error ? <Alert>{error}</Alert> : <Spinner />;

  const pro = plan.pro;
  // Their own price if the app owner set one.
  const each = money(plan.price_cents ?? PRO_PRICE_CENTS);
  const total = money((plan.price_cents ?? PRO_PRICE_CENTS) * plan.seats);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Plan & billing</h1>
        <p className="text-sm text-slate-500">
          Pro is {each} per person per month, billed for each active person on your team.
        </p>
      </div>
      {error && <Alert>{error}</Alert>}
      {waiting && (
        <Alert kind="info">
          <span className="flex items-center gap-2">
            <Spinner className="size-4" /> Thanks! Switching on Pro…
          </span>
        </Alert>
      )}

      <section className={cx('rounded-3xl p-6 ring-1', pro ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white ring-slate-200')}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={cx('text-xs font-semibold tracking-wider uppercase', pro ? 'text-amber-300' : 'text-slate-400')}>Your plan</p>
            <p className="mt-1 text-2xl font-bold">{plan.comped ? 'Pro · free from us' : STATUS_TEXT[plan.status]}</p>
            <div className={cx('mt-2 space-y-0.5 text-sm', pro ? 'text-slate-300' : 'text-slate-600')}>
              {plan.comped && <p>Your company has Pro at no charge. Enjoy!</p>}
              {!plan.comped && plan.status === 'trialing' && plan.trial_ends_at && (
                <p>
                  Free until <b>{day(plan.trial_ends_at)}</b>. After that {total} a month ({plan.seats} {plan.seats === 1 ? 'person' : 'people'}).
                  Cancel any time before then and you won’t pay a thing.
                </p>
              )}
              {!plan.comped && plan.status === 'active' && (
                <p>
                  {plan.seats} {plan.seats === 1 ? 'person' : 'people'} × {each} = <b>{total} a month</b>
                  {plan.renews_at && <> · renews {day(plan.renews_at)}</>}
                </p>
              )}
              {!plan.comped && plan.status === 'past_due' && (
                <p>Your last payment didn’t go through. Update your card so Pro stays on.</p>
              )}
              {!pro && <p>You have the free card. Pro adds the extras below.</p>}
            </div>
          </div>
          {manager && !plan.comped && (
            <div className="flex flex-col gap-2">
              {!pro && (
                <Button loading={busy} disabled={!plan.billing_enabled || waiting} onClick={() => go('/api/billing/checkout')} className="py-3">
                  <Sparkles className="size-4" /> {plan.trial_used ? 'Upgrade to Pro' : `Start ${TRIAL_DAYS}-day free trial`}
                </Button>
              )}
              {plan.has_billing && (
                <Button
                  variant={pro ? 'secondary' : 'ghost'}
                  loading={busy && pro}
                  disabled={!plan.billing_enabled}
                  onClick={() => go('/api/billing/portal')}
                >
                  <CreditCard className="size-4" /> Manage billing
                </Button>
              )}
            </div>
          )}
        </div>
        {!manager && !pro && (
          <p className="mt-4 text-sm text-slate-600">Ask your account owner or admin to turn on Pro for your team.</p>
        )}
        {manager && !plan.comped && !pro && !plan.billing_enabled && (
          <p className="mt-4 text-sm text-amber-700">Online payments aren’t switched on yet. Please check back soon.</p>
        )}
        {manager && !pro && !plan.trial_used && plan.billing_enabled && (
          <p className="mt-4 text-xs text-slate-500">
            You’ll add a card at checkout, but you won’t be charged until the {TRIAL_DAYS}-day trial ends. You can cancel any time.
          </p>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
          <p className="text-sm font-bold">Free</p>
          <p className="text-xs text-slate-500">Always free</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {FREE_FEATURES.map((t) => (
              <li key={t} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {t}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-3xl bg-amber-50 p-6 ring-1 ring-amber-200">
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <Sparkles className="size-4 text-amber-600" /> Pro
          </p>
          <p className="text-xs text-slate-600">{each} per person / month · {TRIAL_DAYS}-day free trial</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-800">
            <li className="flex gap-2 text-slate-500">
              <Check className="mt-0.5 size-4 shrink-0" /> Everything in Free
            </li>
            {PRO_FEATURES.map((t) => (
              <li key={t} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-amber-600" /> {t}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {plan.comped && (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <Gift className="size-3.5" /> Pro was given to your company by the app owner.
        </p>
      )}
    </div>
  );
}
