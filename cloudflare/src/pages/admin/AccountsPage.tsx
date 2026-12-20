import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Gift, Plus } from 'lucide-react';
import { PRO_PRICE, PRO_PRICE_CENTS, type PlanStatus } from '../../../shared/plans';
import type { AccountSummary } from '../../../shared/types';
import { Alert, Button, Modal, Spinner, TextInput, cx, inputClass } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';

const STATUS: Record<PlanStatus, { label: string; tone: string }> = {
  free: { label: 'Free', tone: 'bg-slate-100 text-slate-600' },
  trialing: { label: 'Trial', tone: 'bg-sky-100 text-sky-800' },
  active: { label: 'Paying', tone: 'bg-emerald-100 text-emerald-800' },
  past_due: { label: 'Past due', tone: 'bg-red-100 text-red-800' },
  unpaid: { label: 'Unpaid', tone: 'bg-red-100 text-red-800' },
  canceled: { label: 'Canceled', tone: 'bg-slate-100 text-slate-600' },
  incomplete: { label: 'Checkout unfinished', tone: 'bg-amber-100 text-amber-800' },
};

const parseDate = (s: string) => new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
const shortDate = (s: string | null) => (s ? parseDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const usd = (cents: number) => `$${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Filter = 'all' | 'paying' | 'trial' | 'attention' | 'comped' | 'free';

const FILTERS: { key: Filter; label: string; test: (a: AccountSummary) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'paying', label: 'Paying', test: (a) => !a.comped && a.plan_status === 'active' },
  { key: 'trial', label: 'Trials', test: (a) => !a.comped && a.plan_status === 'trialing' },
  { key: 'attention', label: 'Needs attention', test: (a) => !a.comped && ['past_due', 'unpaid', 'incomplete'].includes(a.plan_status) },
  { key: 'comped', label: 'Free Pro', test: (a) => a.comped },
  { key: 'free', label: 'Free plan', test: (a) => !a.comped && !['active', 'trialing', 'past_due'].includes(a.plan_status) },
];

/** App-owner view: every company, its plan and revenue. Counts only; contacts stay private to each company. */
export default function AccountsPage() {
  const { account: mine } = useSession();
  const [accounts, setAccounts] = useState<AccountSummary[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(() => {
    api<{ accounts: AccountSummary[] }>('/api/platform/accounts')
      .then((d) => setAccounts(d.accounts))
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const stats = useMemo(() => {
    const list = accounts ?? [];
    const billed = list.filter((a) => !a.comped && (a.plan_status === 'active' || a.plan_status === 'past_due'));
    const monthAgo = Date.now() - 30 * 86_400_000;
    return {
      mrr: billed.reduce((sum, a) => sum + a.seats * PRO_PRICE_CENTS, 0),
      paying: list.filter((a) => !a.comped && a.plan_status === 'active').length,
      seats: billed.reduce((sum, a) => sum + a.seats, 0),
      trials: list.filter((a) => !a.comped && a.plan_status === 'trialing').length,
      attention: list.filter(FILTERS[3].test).length,
      comped: list.filter((a) => a.comped).length,
      free: list.filter(FILTERS[5].test).length,
      signups: list.filter((a) => a.signup_source === 'self' && parseDate(a.created_at).getTime() >= monthAgo).length,
    };
  }, [accounts]);

  const shown = useMemo(() => {
    const test = FILTERS.find((f) => f.key === filter)!.test;
    const q = query.trim().toLowerCase();
    return (accounts ?? []).filter(
      (a) => test(a) && (!q || `${a.name} ${a.owner_name ?? ''} ${a.owner_email ?? ''}`.toLowerCase().includes(q)),
    );
  }, [accounts, filter, query]);

  const setComped = async (a: AccountSummary, comped: boolean) => {
    if (!comped && !confirm(`Stop giving ${a.name} Pro for free? They keep Pro only if they have a paid subscription.`)) return;
    setBusyId(a.id);
    setError('');
    try {
      const d = await api<{ account: AccountSummary }>(`/api/platform/accounts/${a.id}`, { method: 'PUT', body: { comped } });
      setAccounts((list) => list?.map((x) => (x.id === a.id ? d.account : x)) ?? null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Accounts</h1>
          <p className="text-sm text-slate-500">Every company using this app, its plan and what it pays. You see totals only, not their contacts.</p>
        </div>
        <Button className="shrink-0" onClick={() => setAdding(true)}>
          <Plus className="size-4" /> New account
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}
      {!accounts ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Monthly revenue" value={usd(stats.mrr)} sub={`${stats.seats} paid ${stats.seats === 1 ? 'seat' : 'seats'} × ${PRO_PRICE}`} strong />
            <Stat label="Paying companies" value={stats.paying} sub={stats.attention ? `${stats.attention} need attention` : 'All payments OK'} warn={stats.attention > 0} />
            <Stat label="On free trial" value={stats.trials} sub={`${stats.free} on Free · ${stats.comped} free Pro`} />
            <Stat label="Sign-ups, last 30 days" value={stats.signups} sub={`${accounts.length} companies in all`} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={cx(
                  'rounded-full px-3 py-1.5 text-sm font-medium ring-1',
                  filter === f.key ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50',
                )}
              >
                {f.label}
              </button>
            ))}
            <input
              className={cx(inputClass, 'ml-auto w-full sm:w-56')}
              placeholder="Search companies"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="p-4 font-semibold">Company</th>
                  <th className="p-4 font-semibold">Plan</th>
                  <th className="p-4 text-right font-semibold">Per month</th>
                  <th className="p-4 text-right font-semibold">People</th>
                  <th className="p-4 text-right font-semibold">Cards</th>
                  <th className="p-4 text-right font-semibold">Leads</th>
                  <th className="p-4 font-semibold">Joined</th>
                  <th className="p-4 font-semibold">Free Pro</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => {
                  const st = STATUS[a.plan_status] ?? STATUS.free;
                  const billed = !a.comped && (a.plan_status === 'active' || a.plan_status === 'past_due' || a.plan_status === 'trialing');
                  return (
                    <tr key={a.id} className="border-b border-slate-100 align-top last:border-0">
                      <td className="p-4">
                        <span className="font-semibold">{a.name}</span>
                        <span className="block text-xs text-slate-500">
                          {a.owner_name} · {a.owner_email}
                        </span>
                      </td>
                      <td className="p-4">
                        {a.comped ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                            <Gift className="size-3" /> Free Pro
                          </span>
                        ) : (
                          <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', st.tone)}>{st.label}</span>
                        )}
                        <span className="mt-1 block text-xs whitespace-nowrap text-slate-500">
                          {!a.comped && a.plan_status === 'trialing' && a.trial_ends_at && <>Trial ends {shortDate(a.trial_ends_at)}</>}
                          {!a.comped && (a.plan_status === 'active' || a.plan_status === 'past_due') && a.current_period_end && (
                            <>Renews {shortDate(a.current_period_end)}</>
                          )}
                        </span>
                        {a.stripe_customer_id && (
                          <a
                            href={`https://dashboard.stripe.com/customers/${a.stripe_customer_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                          >
                            Stripe <ExternalLink className="size-3" />
                          </a>
                        )}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap tabular-nums">
                        {billed ? (
                          <>
                            {usd(a.seats * PRO_PRICE_CENTS)}
                            <span className="block text-xs text-slate-500">
                              {a.seats} × {PRO_PRICE}
                              {a.plan_status === 'trialing' && ' after trial'}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-4 text-right tabular-nums">
                        {a.active_user_count}
                        {a.user_count > a.active_user_count && <span className="block text-xs text-slate-400">{a.user_count - a.active_user_count} off</span>}
                      </td>
                      <td className="p-4 text-right tabular-nums">{a.card_count}</td>
                      <td className="p-4 text-right tabular-nums">{a.lead_count}</td>
                      <td className="p-4 whitespace-nowrap text-slate-500">
                        {shortDate(a.created_at)}
                        <span className="block text-xs">{a.signup_source === 'self' ? 'Signed up' : 'Added by you'}</span>
                      </td>
                      <td className="p-4">
                        <input
                          type="checkbox"
                          className="size-5 accent-amber-500"
                          aria-label={`Give ${a.name} Pro for free`}
                          checked={a.comped}
                          disabled={busyId === a.id || (a.comped && a.id === mine?.id)}
                          onChange={(e) => setComped(a, e.target.checked)}
                        />
                      </td>
                    </tr>
                  );
                })}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-500">
                      No companies match.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Monthly revenue counts paying and past-due companies at {PRO_PRICE} per active person, before Stripe fees, discounts and tax. Tick
            “Free Pro” to give a company every Pro feature at no charge.
          </p>
        </>
      )}
      <NewAccountModal
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(msg) => {
          setAdding(false);
          setNotice(msg);
          load();
        }}
      />
    </div>
  );
}

function Stat({ label, value, sub, strong, warn }: { label: string; value: string | number; sub: string; strong?: boolean; warn?: boolean }) {
  return (
    <div className={cx('rounded-3xl p-4 ring-1', strong ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white ring-slate-200')}>
      <p className={cx('text-xs font-semibold tracking-wide uppercase', strong ? 'text-amber-300' : 'text-slate-400')}>{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      <p className={cx('mt-0.5 text-xs', warn ? 'font-semibold text-red-600' : strong ? 'text-slate-300' : 'text-slate-500')}>{sub}</p>
    </div>
  );
}

function NewAccountModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (msg: string) => void }) {
  const blank = { account_name: '', name: '', email: '', password: '', comped: false };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: 'account_name' | 'name' | 'email' | 'password') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (open) {
      setF(blank);
      setError('');
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/platform/accounts', { body: f });
      onCreated(
        `${f.account_name} is ready. Send ${f.name} these sign-in details: ${window.location.origin}/app · ${f.email.trim().toLowerCase()} · temporary password ${f.password}.`,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New account">
      <form onSubmit={submit} className="space-y-4">
        <TextInput label="Company name" required autoFocus value={f.account_name} onChange={set('account_name')} />
        <TextInput label="Owner’s name" required value={f.name} onChange={set('name')} />
        <TextInput label="Owner’s email (their login)" type="email" required value={f.email} onChange={set('email')} />
        <TextInput
          label="Temporary password"
          required
          minLength={8}
          value={f.password}
          onChange={set('password')}
          hint="They must change it the first time they sign in."
        />
        <label className="flex items-start gap-3 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
          <input type="checkbox" className="mt-0.5 size-5 accent-amber-500" checked={f.comped} onChange={(e) => setF({ ...f, comped: e.target.checked })} />
          <span className="text-sm">
            <span className="font-semibold">Give them Pro for free</span>
            <span className="block text-slate-600">Every Pro feature, no card needed. Leave off and they start on Free and can try Pro themselves.</span>
          </span>
        </label>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full">
          Create account
        </Button>
      </form>
    </Modal>
  );
}
