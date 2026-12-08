import { useEffect, useState, type FormEvent } from 'react';
import type { Settings } from '../../../shared/types';
import { ChangePasswordForm } from '../../components/AuthGate';
import { Alert, Button, Spinner, TextInput } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';

export default function SettingsPage() {
  const { user, refresh } = useSession();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [accountName, setAccountName] = useState('');
  const [webhook, setWebhook] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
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

      <form onSubmit={save} className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
        <h2 className="font-semibold">Company</h2>
        <TextInput label="Company name" required disabled={!editable} value={accountName} onChange={(e) => setAccountName(e.target.value)} />
        <TextInput
          label="CRM webhook URL"
          placeholder="https://services.leadconnectorhq.com/hooks/…"
          disabled={!editable}
          value={webhook}
          onChange={(e) => setWebhook(e.target.value)}
          hint="Every new lead in your company is sent here, unless a card has its own webhook URL."
        />
        {editable ? (
          <div className="flex gap-2">
            <Button type="submit" loading={saving}>
              Save
            </Button>
            <Button type="button" variant="secondary" loading={testing} disabled={!webhook} onClick={test}>
              Send test lead
            </Button>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Only your company’s owner or admins can change these.</p>
        )}
      </form>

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
        <p className="text-slate-500">Each new lead is POSTed as JSON with these fields, ready to map in GoHighLevel, Zapier or Make:</p>
        <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">{`{
  "event": "lead.created",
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
