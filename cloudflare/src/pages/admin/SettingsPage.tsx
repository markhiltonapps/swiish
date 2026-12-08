import { useEffect, useState, type FormEvent } from 'react';
import type { Settings } from '../../../shared/types';
import { Alert, Button, Spinner, TextInput } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [webhook, setWebhook] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api<Settings>('/api/admin/settings')
      .then((s) => {
        setSettings(s);
        setWebhook(s.default_webhook_url);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const s = await api<Settings>('/api/admin/settings', { method: 'PUT', body: { default_webhook_url: webhook } });
      setSettings(s);
      setWebhook(s.default_webhook_url);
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

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">Settings</h1>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      <form onSubmit={save} className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
        <h2 className="font-semibold">Default CRM webhook</h2>
        <TextInput
          label="Webhook URL"
          placeholder="https://services.leadconnectorhq.com/hooks/…"
          value={webhook}
          onChange={(e) => setWebhook(e.target.value)}
          hint="Used for scanned cards that aren't attributed to anyone, and for any card without its own webhook URL."
        />
        <div className="flex gap-2">
          <Button type="submit" loading={saving}>
            Save
          </Button>
          <Button type="button" variant="secondary" loading={testing} disabled={!webhook} onClick={test}>
            Send test lead
          </Button>
        </div>
      </form>

      <div className="space-y-3 rounded-3xl bg-white p-5 text-sm ring-1 ring-slate-200">
        <h2 className="text-base font-semibold">Server configuration</h2>
        <Row label="Card scanner OCR">
          {settings.ocr_provider ? (
            <span className="text-emerald-700">Enabled ({settings.ocr_provider === 'gemini' ? 'Google Gemini' : 'OpenAI'})</span>
          ) : (
            <span className="text-amber-700">Not configured — set the GEMINI_API_KEY secret</span>
          )}
        </Row>
        <Row label="Scanner PIN">
          {settings.scan_pin_enabled ? (
            <span className="text-emerald-700">Enabled (SCAN_PIN)</span>
          ) : (
            <span className="text-slate-500">Not set — only the admin password unlocks /scan</span>
          )}
        </Row>
        <Row label="App name">{settings.app_name}</Row>
        <p className="pt-2 text-xs text-slate-500">
          These come from environment variables and secrets. Change them with <code>wrangler pages secret put</code> or in the Cloudflare dashboard,
          then redeploy.
        </p>
      </div>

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
