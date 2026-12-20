import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, ChevronRight, Copy, CreditCard, ExternalLink, Gift, Lock, Plus, RefreshCw, ShieldBan } from 'lucide-react';
import { PRO_PRICE, PRO_PRICE_CENTS, formatUsd as usd, type PlanStatus } from '../../../shared/plans';
import type { AccountDetail, AccountSummary, TeamMember } from '../../../shared/types';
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
const DAY = 86_400_000;
const priceOf = (a: AccountSummary) => a.price_cents ?? PRO_PRICE_CENTS;
const isNew = (a: AccountSummary) => a.signup_source === 'self' && Date.now() - parseDate(a.created_at).getTime() < 14 * DAY;

/** The card on file: expired, or expiring within 45 days. */
function cardState(a: AccountSummary): 'expired' | 'expiring' | null {
  if (!a.card_exp_month || !a.card_exp_year) return null;
  const end = new Date(a.card_exp_year, a.card_exp_month, 1).getTime(); // first day after the expiry month
  if (Date.now() >= end) return 'expired';
  return end - Date.now() < 45 * DAY ? 'expiring' : null;
}

/** Everything about a company that needs the app owner's eye, most urgent first. */
function problems(a: AccountSummary): { label: string; tone: string }[] {
  const out: { label: string; tone: string }[] = [];
  const red = 'bg-red-100 text-red-800';
  if (a.suspended) out.push({ label: 'Blocked', tone: 'bg-slate-900 text-white' });
  if (a.comped) return out;
  if (a.payment_failed_at) out.push({ label: 'Payment failed', tone: red });
  else if (a.plan_status === 'past_due' || a.plan_status === 'unpaid') out.push({ label: STATUS[a.plan_status].label, tone: red });
  if (a.plan_status === 'incomplete') out.push({ label: 'Checkout unfinished', tone: 'bg-amber-100 text-amber-800' });
  const card = a.has_subscription ? cardState(a) : null;
  if (card === 'expired') out.push({ label: 'Card expired', tone: red });
  if (card === 'expiring') out.push({ label: 'Card expires soon', tone: 'bg-amber-100 text-amber-800' });
  return out;
}

const needsAttention = (a: AccountSummary) => problems(a).some((p) => p.label !== 'Blocked');

type Filter = 'all' | 'new' | 'paying' | 'trial' | 'attention' | 'comped' | 'free' | 'blocked';

const FILTERS: { key: Filter; label: string; test: (a: AccountSummary) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'new', label: 'New sign-ups', test: isNew },
  { key: 'attention', label: 'Payment problems', test: needsAttention },
  { key: 'paying', label: 'Paying', test: (a) => !a.comped && a.plan_status === 'active' },
  { key: 'trial', label: 'Trials', test: (a) => !a.comped && a.plan_status === 'trialing' },
  { key: 'comped', label: 'Free Pro', test: (a) => a.comped },
  { key: 'free', label: 'Free plan', test: (a) => !a.comped && !['active', 'trialing', 'past_due'].includes(a.plan_status) },
  { key: 'blocked', label: 'Blocked', test: (a) => a.suspended },
];

/** App-owner view: every company, its plan, payments and support tools. Counts only; contacts stay private to each company. */
export default function AccountsPage() {
  const [accounts, setAccounts] = useState<AccountSummary[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(() => {
    api<{ accounts: AccountSummary[] }>('/api/platform/accounts')
      .then((d) => setAccounts(d.accounts))
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const stats = useMemo(() => {
    const list = accounts ?? [];
    const billed = list.filter((a) => !a.comped && (a.plan_status === 'active' || a.plan_status === 'past_due'));
    const monthAgo = Date.now() - 30 * DAY;
    return {
      mrr: billed.reduce((sum, a) => sum + a.seats * priceOf(a), 0),
      paying: list.filter((a) => !a.comped && a.plan_status === 'active').length,
      seats: billed.reduce((sum, a) => sum + a.seats, 0),
      trials: list.filter((a) => !a.comped && a.plan_status === 'trialing').length,
      attention: list.filter(needsAttention).length,
      comped: list.filter((a) => a.comped).length,
      free: list.filter(FILTERS.find((f) => f.key === 'free')!.test).length,
      fresh: list.filter(isNew).length,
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

  const updated = useCallback((a: AccountSummary) => setAccounts((list) => list?.map((x) => (x.id === a.id ? a : x)) ?? null), []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Customers</h1>
          <p className="text-sm text-slate-500">
            Everyone who signed up, what they pay and any payment problems. Click a company to help them: reset a password, block access or
            change their price.
          </p>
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
            <Stat label="Monthly revenue" value={usd(stats.mrr)} sub={`${stats.seats} paid ${stats.seats === 1 ? 'seat' : 'seats'}`} strong />
            <Stat
              label="Paying companies"
              value={stats.paying}
              sub={stats.attention ? `${stats.attention} with payment problems` : 'No payment problems'}
              warn={stats.attention > 0}
              onClick={stats.attention ? () => setFilter('attention') : undefined}
            />
            <Stat label="On free trial" value={stats.trials} sub={`${stats.free} on Free · ${stats.comped} free Pro`} />
            <Stat
              label="Sign-ups, last 30 days"
              value={stats.signups}
              sub={stats.fresh ? `${stats.fresh} new in the last 2 weeks` : `${accounts.length} companies in all`}
              onClick={stats.fresh ? () => setFilter('new') : undefined}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => {
              const n = f.key === 'all' ? 0 : accounts.filter(f.test).length;
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className={cx(
                    'rounded-full px-3 py-1.5 text-sm font-medium ring-1',
                    filter === f.key ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50',
                    f.key === 'attention' && n > 0 && filter !== f.key && 'text-red-700 ring-red-200',
                  )}
                >
                  {f.label}
                  {n > 0 && <span className="ml-1 opacity-60">{n}</span>}
                </button>
              );
            })}
            <input
              className={cx(inputClass, 'ml-auto w-full sm:w-56')}
              placeholder="Search name or email"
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
                  <th className="p-4 font-semibold">Joined</th>
                  <th className="p-4" />
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => {
                  const st = STATUS[a.plan_status] ?? STATUS.free;
                  const billed = !a.comped && (a.plan_status === 'active' || a.plan_status === 'past_due' || a.plan_status === 'trialing');
                  const issues = problems(a);
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setOpenId(a.id)}
                      className={cx('cursor-pointer border-b border-slate-100 align-top last:border-0 hover:bg-slate-50', a.suspended && 'bg-slate-50 text-slate-500')}
                    >
                      <td className="p-4">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">{a.name}</span>
                          {isNew(a) && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">New</span>}
                          {issues.map((p) => (
                            <span key={p.label} className={cx('rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', p.tone)}>
                              {p.label}
                            </span>
                          ))}
                        </span>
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
                      </td>
                      <td className="p-4 text-right whitespace-nowrap tabular-nums">
                        {billed ? (
                          <>
                            {usd(a.seats * priceOf(a))}
                            <span className="block text-xs text-slate-500">
                              {a.seats} × {usd(priceOf(a))}
                              {a.price_cents !== null && ' (custom)'}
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
                      <td className="p-4 whitespace-nowrap text-slate-500">
                        {shortDate(a.created_at)}
                        <span className="block text-xs">{a.signup_source === 'self' ? 'Signed up' : 'Added by you'}</span>
                      </td>
                      <td className="p-4 text-right">
                        <span className="inline-flex items-center gap-0.5 text-xs font-semibold whitespace-nowrap text-indigo-700">
                          Manage <ChevronRight className="size-4" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      No companies match.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Monthly revenue counts paying and past-due companies at their price per active person (standard {PRO_PRICE}), before Stripe fees,
            discounts and tax. Payment problems and cards appear once Stripe reports them.
          </p>
        </>
      )}
      <CustomerModal id={openId} onClose={() => setOpenId(null)} onChange={updated} />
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

/** A temporary password that's easy to read out over the phone. */
function tempPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const s = [...bytes].map((b) => chars[b % chars.length]).join('');
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** One company's support panel: payments, price, access, people and notes. */
function CustomerModal({ id, onClose, onChange }: { id: number | null; onClose: () => void; onChange: (a: AccountSummary) => void }) {
  const { account: mine, user: me } = useSession();
  const [data, setData] = useState<AccountDetail | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    setData(null);
    setError('');
    setNotice('');
    if (id === null) return;
    api<AccountDetail>(`/api/platform/accounts/${id}`)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [id]);

  const run = async (key: string, work: () => Promise<AccountDetail | void>, done?: string) => {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      const d = await work();
      if (d) {
        setData(d);
        onChange(d.account);
      }
      if (done) setNotice(done);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };
  const put = (key: string, body: Record<string, unknown>, done?: string) =>
    run(key, () => api<AccountDetail>(`/api/platform/accounts/${id}`, { method: 'PUT', body }), done);

  const a = data?.account;
  const own = a?.id === mine?.id;

  return (
    <Modal open={id !== null} onClose={onClose} title={a?.name ?? 'Customer'} wide>
      {!data ? (
        error ? <Alert>{error}</Alert> : <Spinner />
      ) : (
        <div className="space-y-4">
          <p className="-mt-3 text-sm text-slate-500">
            {a!.owner_name} · {a!.owner_email}
            <br />
            Joined {shortDate(a!.created_at)} ({a!.signup_source === 'self' ? 'signed up on the website' : 'added by you'}) · last sign-in{' '}
            {a!.last_login_at ? shortDate(a!.last_login_at) : 'never'}
          </p>
          {error && <Alert>{error}</Alert>}
          {notice && <Alert kind="success">{notice}</Alert>}
          <Payments a={a!} busy={busy} onRefresh={() => run('refresh', () => api<AccountDetail>(`/api/platform/accounts/${id}`, { body: { action: 'refresh' } }), 'Up to date with Stripe.')} />
          <PriceEditor a={a!} busy={busy === 'price'} onSave={(cents, done) => put('price', { price_cents: cents }, done)} />

          <Panel title="Access">
            <Toggle
              icon={<Gift className="size-4 text-amber-600" />}
              title="Free Pro"
              text="Every Pro feature at no charge. Doesn’t cancel a Stripe subscription; do that in Stripe if they were paying."
              checked={a!.comped}
              disabled={busy === 'comped' || (a!.comped && own)}
              onChange={(v) => put('comped', { comped: v }, v ? `${a!.name} now has Pro for free.` : `${a!.name} no longer has free Pro.`)}
            />
            <Toggle
              icon={<ShieldBan className="size-4 text-red-600" />}
              title="Block this company"
              text="Nobody at the company can sign in and their cards stop showing. Billing in Stripe carries on until you cancel it there."
              checked={a!.suspended}
              danger
              disabled={busy === 'suspended' || own}
              onChange={(v) => {
                if (v && !confirm(`Block ${a!.name}? Everyone is signed out and their cards stop showing until you unblock them.`)) return;
                put('suspended', { suspended: v }, v ? `${a!.name} is blocked.` : `${a!.name} is unblocked.`);
              }}
            />
          </Panel>

          <Panel title={`People (${data.members.length})`}>
            <ul className="divide-y divide-slate-100">
              {data.members.map((m) => (
                <Person
                  key={m.id}
                  m={m}
                  self={m.id === me?.id}
                  companyBlocked={a!.suspended}
                  onChanged={(member, msg) => {
                    setData((d) => d && { ...d, members: d.members.map((x) => (x.id === member.id ? member : x)) });
                    setError('');
                    setNotice(msg);
                  }}
                  onError={setError}
                />
              ))}
            </ul>
          </Panel>

          <Notes initial={a!.support_note} busy={busy === 'note'} onSave={(note) => put('note', { support_note: note }, 'Notes saved.')} />
        </div>
      )}
    </Modal>
  );
}

function Panel({ title, children, tone }: { title: string; children: ReactNode; tone?: 'red' }) {
  return (
    <section className={cx('rounded-2xl p-4 ring-1', tone === 'red' ? 'bg-red-50 ring-red-200' : 'bg-slate-50 ring-slate-200')}>
      <h3 className={cx('mb-2 text-xs font-bold tracking-wider uppercase', tone === 'red' ? 'text-red-700' : 'text-slate-500')}>{title}</h3>
      {children}
    </section>
  );
}

function Payments({ a, busy, onRefresh }: { a: AccountSummary; busy: string; onRefresh: () => void }) {
  const [copied, setCopied] = useState(false);
  const st = STATUS[a.plan_status] ?? STATUS.free;
  const card = cardState(a);
  const failed = !a.comped && a.payment_failed_at;
  const brand = a.card_brand ? a.card_brand[0].toUpperCase() + a.card_brand.slice(1) : 'Card';
  return (
    <>
      {(failed || (!a.comped && a.has_subscription && card === 'expired') || (!a.comped && ['past_due', 'unpaid'].includes(a.plan_status))) && (
        <Panel title="Payment problem" tone="red">
          <div className="flex gap-2 text-sm text-red-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              {failed ? (
                <p>
                  A payment{a.amount_due_cents !== null && <> of <b>{usd(a.amount_due_cents)}</b></>} failed on {shortDate(a.payment_failed_at)}
                  {a.payment_attempts > 1 && <> (attempt {a.payment_attempts})</>}.{' '}
                  {a.next_payment_attempt ? <>Stripe tries the card again on {shortDate(a.next_payment_attempt)}.</> : <>Stripe has stopped retrying.</>}
                </p>
              ) : (
                ['past_due', 'unpaid'].includes(a.plan_status) && <p>Their last payment didn’t go through (Stripe status: {st.label.toLowerCase()}).</p>
              )}
              {card === 'expired' && <p>The card on file has expired, so their next payment will fail unless they update it.</p>}
              <p className="text-red-800/80">
                Ask them to update their card under Dashboard → Plan &amp; billing → Manage billing
                {a.invoice_url ? ', or send them the payment link.' : '.'}
              </p>
              {a.invoice_url && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="secondary" className="py-1.5" onClick={async () => setCopied(await copy(a.invoice_url!))}>
                    <Copy className="size-4" /> {copied ? 'Copied' : 'Copy payment link'}
                  </Button>
                  <a href={a.invoice_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-2 text-sm font-semibold text-red-800 hover:underline">
                    Open invoice <ExternalLink className="size-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </Panel>
      )}
      <Panel title="Billing">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">Plan</p>
            <p className="font-semibold">
              {a.comped ? 'Free Pro (given by you)' : st.label}
              {!a.comped && a.plan_status === 'trialing' && a.trial_ends_at && <span className="font-normal"> · ends {shortDate(a.trial_ends_at)}</span>}
              {!a.comped && ['active', 'past_due'].includes(a.plan_status) && a.current_period_end && (
                <span className="font-normal"> · renews {shortDate(a.current_period_end)}</span>
              )}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Card on file</p>
            <p className={cx('flex items-center gap-1.5 font-semibold', card === 'expired' && 'text-red-700', card === 'expiring' && 'text-amber-700')}>
              <CreditCard className="size-4" />
              {a.card_last4 ? (
                <>
                  {brand} •••• {a.card_last4}
                  <span className="font-normal">
                    {' '}
                    · {card === 'expired' ? 'expired' : 'expires'} {String(a.card_exp_month).padStart(2, '0')}/{String(a.card_exp_year).slice(-2)}
                  </span>
                </>
              ) : (
                <span className="font-normal text-slate-500">{a.stripe_customer_id ? 'Not known yet' : 'None'}</span>
              )}
            </p>
          </div>
        </div>
        {a.stripe_customer_id && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="secondary" className="py-1.5" loading={busy === 'refresh'} onClick={onRefresh}>
              <RefreshCw className="size-4" /> Refresh from Stripe
            </Button>
            <a
              href={`https://dashboard.stripe.com/customers/${a.stripe_customer_id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline"
            >
              Open in Stripe <ExternalLink className="size-3.5" />
            </a>
          </div>
        )}
      </Panel>
    </>
  );
}

function PriceEditor({ a, busy, onSave }: { a: AccountSummary; busy: boolean; onSave: (cents: number | null, done: string) => void }) {
  const [value, setValue] = useState('');
  useEffect(() => setValue((priceOf(a) / 100).toFixed(2)), [a]);
  const cents = Math.round(Number(value.replace(/[$,\s]/g, '')) * 100);
  const valid = Number.isFinite(cents) && cents >= 50 && cents <= 99_900;
  const changed = valid && cents !== priceOf(a);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!changed) return;
    const subscribed = a.has_subscription;
    onSave(cents, `${a.name} now pays ${usd(cents)} per person per month${subscribed ? ' from their next bill' : ''}.`);
  };
  return (
    <Panel title="Monthly price">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="mb-1 block text-xs text-slate-500">Per person per month</span>
          <span className="flex items-center gap-1">
            <span className="text-slate-500">$</span>
            <input className={cx(inputClass, 'max-w-28')} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Price per person" />
          </span>
        </label>
        <Button type="submit" className="py-2" loading={busy} disabled={!changed}>
          Save price
        </Button>
        {a.price_cents !== null && (
          <Button type="button" variant="ghost" className="py-2" disabled={busy} onClick={() => onSave(null, `${a.name} is back on the standard ${PRO_PRICE}.`)}>
            Back to standard {PRO_PRICE}
          </Button>
        )}
      </form>
      <p className="mt-2 text-xs text-slate-500">
        {a.price_cents !== null ? <b className="text-slate-700">Custom price. </b> : <>Standard price. </>}
        {a.has_subscription
          ? 'A change applies from their next bill, with no extra charge or credit now.'
          : 'Used when they start Pro. To charge nothing, use Free Pro below.'}
        {value && !valid && <span className="block text-red-600">Enter an amount from $0.50 to $999.</span>}
      </p>
    </Panel>
  );
}

function Toggle({
  icon,
  title,
  text,
  checked,
  disabled,
  danger,
  onChange,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  checked: boolean;
  disabled?: boolean;
  danger?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className={cx('flex items-start gap-3 py-2', disabled ? 'opacity-60' : 'cursor-pointer')}>
      <input
        type="checkbox"
        className={cx('mt-0.5 size-5 shrink-0', danger ? 'accent-red-600' : 'accent-amber-500')}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="text-sm">
        <span className="flex items-center gap-1.5 font-semibold">
          {icon} {title}
        </span>
        <span className="block text-slate-600">{text}</span>
      </span>
    </label>
  );
}

function Person({
  m,
  self,
  companyBlocked,
  onChanged,
  onError,
}: {
  m: TeamMember;
  self: boolean;
  companyBlocked: boolean;
  onChanged: (m: TeamMember, msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [resetting, setResetting] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState('');
  const [copied, setCopied] = useState(false);

  const save = async (body: Record<string, unknown>, msg: string) => {
    setBusy(true);
    try {
      const d = await api<{ member: TeamMember }>(`/api/platform/users/${m.id}`, { method: 'PUT', body });
      onChanged(d.member, msg);
      return true;
    } catch (err) {
      onError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e: FormEvent) => {
    e.preventDefault();
    if (await save({ password }, `${m.name} has a new temporary password.`)) {
      setSent(`Sign in at ${window.location.origin}/app\nEmail: ${m.email}\nTemporary password: ${password}\n(You’ll choose your own password after signing in.)`);
      setResetting(false);
    }
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
            {m.name}
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 capitalize">{m.role}</span>
            {!m.is_active && <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-medium text-white">Blocked</span>}
            {m.must_change_password && m.is_active && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Temporary password</span>
            )}
          </p>
          <p className="truncate text-xs text-slate-500">
            {m.email} · last sign-in {m.last_login_at ? shortDate(m.last_login_at) : 'never'}
          </p>
        </div>
        {self ? (
          <span className="text-xs text-slate-400">You</span>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="px-3 py-1.5"
              disabled={busy}
              onClick={() => {
                setPassword(tempPassword());
                setSent('');
                setResetting((r) => !r);
              }}
            >
              <Lock className="size-4" /> Reset password
            </Button>
            <Button
              variant={m.is_active ? 'ghost' : 'secondary'}
              className={cx('px-3 py-1.5', m.is_active && 'text-red-700 hover:bg-red-50')}
              disabled={busy}
              onClick={() => {
                if (m.is_active && !confirm(`Block ${m.name}? They’re signed out and can’t sign in until you unblock them.`)) return;
                save({ is_active: !m.is_active }, m.is_active ? `${m.name} is blocked.` : `${m.name} can sign in again.`);
              }}
            >
              {m.is_active ? 'Block' : 'Unblock'}
            </Button>
          </div>
        )}
      </div>
      {resetting && (
        <form onSubmit={reset} className="mt-2 flex flex-wrap items-end gap-2 rounded-xl bg-white p-3 ring-1 ring-slate-200">
          <label className="min-w-0 flex-1 text-sm">
            <span className="mb-1 block text-xs text-slate-500">Temporary password (they choose their own after signing in)</span>
            <input className={cx(inputClass, 'font-mono')} value={password} minLength={8} required onChange={(e) => setPassword(e.target.value)} />
          </label>
          <Button type="submit" className="py-2" loading={busy}>
            Set password
          </Button>
        </form>
      )}
      {sent && (
        <div className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm ring-1 ring-emerald-200">
          <p className="font-semibold text-emerald-900">Send them this:</p>
          <pre className="mt-1 font-sans text-xs whitespace-pre-wrap text-emerald-900">{sent}</pre>
          <Button variant="secondary" className="mt-2 py-1.5" onClick={async () => setCopied(await copy(sent))}>
            <Copy className="size-4" /> {copied ? 'Copied' : 'Copy message'}
          </Button>
          {companyBlocked && <p className="mt-2 text-xs text-red-700">The company is blocked, so they can’t sign in until you unblock it.</p>}
        </div>
      )}
    </li>
  );
}

function Notes({ initial, busy, onSave }: { initial: string; busy: boolean; onSave: (note: string) => void }) {
  const [note, setNote] = useState(initial);
  useEffect(() => setNote(initial), [initial]);
  return (
    <Panel title="Support notes (only you see these)">
      <textarea
        className={cx(inputClass, 'min-h-20')}
        value={note}
        maxLength={4000}
        placeholder="e.g. Called 3 Mar about their card; gave 2 months at $2.99."
        onChange={(e) => setNote(e.target.value)}
      />
      <Button variant="secondary" className="mt-2 py-1.5" loading={busy} disabled={note === initial} onClick={() => onSave(note)}>
        Save notes
      </Button>
    </Panel>
  );
}

function Stat({
  label,
  value,
  sub,
  strong,
  warn,
  onClick,
}: {
  label: string;
  value: string | number;
  sub: string;
  strong?: boolean;
  warn?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={cx(
        'rounded-3xl p-4 text-left ring-1',
        strong ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white ring-slate-200',
        onClick && 'transition hover:ring-slate-400',
      )}
    >
      <p className={cx('text-xs font-semibold tracking-wide uppercase', strong ? 'text-amber-300' : 'text-slate-400')}>{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      <p className={cx('mt-0.5 text-xs', warn ? 'font-semibold text-red-600' : strong ? 'text-slate-300' : 'text-slate-500')}>{sub}</p>
    </Tag>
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
