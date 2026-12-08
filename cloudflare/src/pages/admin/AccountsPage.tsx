import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { AccountSummary } from '../../../shared/types';
import { Alert, Button, Modal, Spinner, TextInput } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';

/** App-owner view: every company using this app. Counts only; contacts stay private to each company. */
export default function AccountsPage() {
  const [accounts, setAccounts] = useState<AccountSummary[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    api<{ accounts: AccountSummary[] }>('/api/platform/accounts')
      .then((d) => setAccounts(d.accounts))
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Accounts</h1>
          <p className="text-sm text-slate-500">Every company using this app. You see totals only, not their contacts.</p>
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
        <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 uppercase">
              <tr>
                <th className="p-4 font-semibold">Company</th>
                <th className="p-4 font-semibold">Owner</th>
                <th className="p-4 text-right font-semibold">People</th>
                <th className="p-4 text-right font-semibold">Cards</th>
                <th className="p-4 text-right font-semibold">Leads</th>
                <th className="p-4 font-semibold">Created</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 last:border-0">
                  <td className="p-4 font-semibold">{a.name}</td>
                  <td className="p-4">
                    {a.owner_name}
                    <span className="block text-xs text-slate-500">{a.owner_email}</span>
                  </td>
                  <td className="p-4 text-right tabular-nums">{a.user_count}</td>
                  <td className="p-4 text-right tabular-nums">{a.card_count}</td>
                  <td className="p-4 text-right tabular-nums">{a.lead_count}</td>
                  <td className="p-4 whitespace-nowrap text-slate-500">{new Date(a.created_at.replace(' ', 'T') + 'Z').toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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

function NewAccountModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (msg: string) => void }) {
  const blank = { account_name: '', name: '', email: '', password: '' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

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
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full">
          Create account
        </Button>
      </form>
    </Modal>
  );
}
