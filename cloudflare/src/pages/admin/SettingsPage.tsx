import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Sparkles } from 'lucide-react';
import { TRIAL_DAYS } from '../../../shared/plans';
import type { Settings } from '../../../shared/types';
import { ChangePasswordForm } from '../../components/AuthGate';
import { ProBadge, usePro } from '../../components/Pro';
import { Alert, Button, Spinner, TextInput, cx } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';

export default function SettingsPage() {
  const { user, refresh } = useSession();
  const pro = usePro();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [accountName, setAccountName] = useState('');
  const [webhook, setWebhook] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const apply = (s: Settings) => {
    setSettings(s);
    setAccountName(s.account_name);
    setWebhook(s.webhook_url);
  };

  useEffect(() => {
    api<Settings>('/api/admin/settings')
      .then(apply)
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      apply(await api<Settings>('/api/admin/settings', { method: 'PUT', body: { account_name: accountName, webhook_url: webhook } }));
      await refresh(); // the company name shows in the header
      setNotice('Settings saved.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setPrivacy = async (privateLeads: boolean) => {
    if (!settings || privateLeads === settings.private_leads) return;
    setSavingPrivacy(true);
    setError('');
    setNotice('');
    try {
      // Saves only the privacy choice: the company fields are sent back as they were last saved.
      const next = await api<Settings>('/api/admin/settings', {
        method: 'PUT',
        body: { account_name: settings.account_name, webhook_url: settings.webhook_url, private_leads: privateLeads },
      });
      setSettings(next);
      await refresh(); // the Leads page reads this from the session
      setNotice(privateLeads ? 'Leads are now private: each person sees only their own.' : 'Owners and admins can now see everyone’s leads.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSavingPrivacy(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setError('');
    setNotice('');
    try {
      const { status } = await api<{ status: string }>('/api/admin/webhook-test', { body: { url: webhook } });
      status === 'sent' ? setNotice('Test webhook delivered.') : setError(`Test webhook ${status}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setTesting(false);
    }
  };

  if (!settings) return error ? <Alert>{error}</Alert> : <Spinner />;
  const editable = settings.can_edit;

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">Settings</h1>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      <Link
        to="/admin/billing"
        className="flex items-center gap-3 rounded-3xl bg-white p-5 ring-1 ring-slate-200 hover:bg-slate-50"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <Sparkles className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Plan & billing</span>
          <span className="block text-sm text-slate-500">
            {pro ? 'You’re on Pro. See seats, renewal and invoices.' : `You’re on Free. Try Pro free for ${TRIAL_DAYS} days.`}
          </span>
        </span>
        <ChevronRight className="size-5 text-slate-400" />
      </Link>

      <form onSubmit={save} className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
        <h2 className="font-semibold">Company</h2>
        <TextInput label="Company name" required disabled={!editable} value={accountName} onChange={(e) => setAccountName(e.target.value)} />
        {pro ? (
        <TextInput
          label="CRM webhook URL"
          placeholder="https://services.leadconnectorhq.com/hooks/…"
          disabled={!editable}
          value={webhook}
          onChange={(e) => setWebhook(e.target.value)}
          hint="Every new lead in your company is sent here, unless a card has its own webhook URL."
        />
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <ProBadge /> Sending leads to your CRM is part of Pro.{' '}
            <Link to="/admin/billing" className="font-semibold text-slate-900 underline">
              Try it free
            </Link>
          </p>
        )}
        {editable ? (
          <div className="flex gap-2">
            <Button type="submit" loading={saving}>
              Save
            </Button>
            {pro && (
              <Button type="button" variant="secondary" loading={testing} disabled={!webhook} onClick={test}>
                Send test lead
              </Button>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Only your company’s owner or admins can change these.</p>
        )}
      </form>

      <fieldset className="space-y-3 rounded-3xl bg-white p-5 ring-1 ring-slate-200" disabled={!settings.can_edit_privacy || savingPrivacy}>
        <legend className="sr-only">Who can see leads</legend>
        <div>
          <h2 className="font-semibold">Who can see leads</h2>
          <p className="text-sm text-slate-500">Members only ever see their own leads. This decides what owners and admins see.</p>
        </div>
        {[
          { value: false, title: 'Owners and admins see everyone’s leads', body: 'Good when the company follows up on every contact together.' },
          { value: true, title: 'Each person sees only their own leads', body: 'Owners and admins see just the leads from their own cards and scans.' },
        ].map((o) => (
          <label
            key={String(o.value)}
            className={cx(
              'flex cursor-pointer gap-3 rounded-2xl p-3 ring-1',
              settings.private_leads === o.value ? 'bg-slate-50 ring-slate-900' : 'ring-slate-200 hover:bg-slate-50',
              !settings.can_edit_privacy && 'cursor-default',
            )}
          >
            <input
              type="radio"
              name="private_leads"
              className="mt-1 size-4 accent-slate-900"
              checked={settings.private_leads === o.value}
              onChange={() => setPrivacy(o.value)}
            />
            <span>
              <span className="block text-sm font-semibold">{o.title}</span>
              <span className="block text-sm text-slate-500">{o.body}</span>
            </span>
          </label>
        ))}
        <p className="text-xs text-slate-500">
          {settings.can_edit_privacy ? 'Changes save straight away. ' : 'Only your company’s owner can change this. '}
          Either way, every lead is still sent to the CRM webhook above, and lead totals still show on cards and in Analytics.
        </p>
      </fieldset>

      <div className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
        <div>
          <h2 className="font-semibold">My login</h2>
          <p className="text-sm text-slate-500">
            {user?.name} · {user?.email}
          </p>
        </div>
        <div className="max-w-sm">
          <ChangePasswordForm />
        </div>
      </div>

      {user?.is_platform_admin && (
      <div className="space-y-3 rounded-3xl bg-white p-5 text-sm ring-1 ring-slate-200">
        <h2 className="text-base font-semibold">Server configuration</h2>
        <Row label="Card scanner OCR">
          {settings.ocr_provider ? (
            <span className="text-emerald-700">Enabled ({settings.ocr_provider === 'gemini' ? 'Google Gemini' : 'OpenAI'})</span>
          ) : (
            <span className="text-amber-700">Not configured — add OPENAI_API_KEY or GEMINI_API_KEY in Cloudflare</span>
          )}
        </Row>
        <Row label="App name">{settings.app_name}</Row>
        <p className="pt-2 text-xs text-slate-500">
          These come from environment variables and secrets. Change them with <code>wrangler pages secret put</code> or in the Cloudflare dashboard,
          then redeploy.
        </p>
      </div>
      )}

      <div className="space-y-2 rounded-3xl bg-white p-5 text-sm ring-1 ring-slate-200">
        <h2 className="text-base font-semibold">Webhook payload</h2>
        <p className="text-slate-500">Each new lead is POSTed as JSON with these fields, ready to map in GoHighLevel, Zapier or Make. When someone edits a lead and chooses to resend it, the same fields arrive with <code>lead.updated</code>:</p>
        <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">{`{
  "event": "lead.created" | "lead.updated",
  "source": "exchange" | "scan",
  "lead_id": 42,
  "full_name": "Ada Lovelace",
  "first_name": "Ada",
  "last_name": "Lovelace",
  "email": "ada@example.com",
  "phone": "+44 20 7946 0000",
  "company_name": "Analytical Engines",
  "title": "Founder",
  "website": "https://example.com/",
  "address": "",
  "notes": "Met at the expo",
  "tags": ["digital-card", "card-exchange"],
  "card": { "slug": "jane", "name": "Jane Doe", "url": "https://…/c/jane" },
  "created_at": "2026-01-01T12:00:00.000Z"
}`}</pre>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-100 pb-2 last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}
