import { useEffect, useState, type FormEvent } from 'react';
import type { ContactInfo, Lead } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { CONTACT_FIELDS } from '../lib/contactFields';
import { Alert, Button, Modal, TextArea, TextInput } from './ui';

const pick = (l: Lead): ContactInfo => ({
  name: l.name,
  title: l.title,
  company: l.company,
  phone: l.phone,
  email: l.email,
  website: l.website,
  address: l.address,
  notes: l.notes,
});

/** Edit a lead's details, and optionally send the corrected details to the CRM webhook. */
export default function EditLeadModal({
  lead,
  onClose,
  onSaved,
}: {
  lead: Lead | null;
  onClose: () => void;
  onSaved: (lead: Lead, message: string) => void;
}) {
  const [contact, setContact] = useState<ContactInfo | null>(null);
  const [resend, setResend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setContact(lead ? pick(lead) : null);
    setResend(false);
    setError('');
  }, [lead]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!lead || !contact) return;
    setBusy(true);
    setError('');
    try {
      const res = await api<{ lead: Lead; webhook: 'sent' | 'failed' | 'none' | null }>(`/api/admin/leads/${lead.id}`, {
        method: 'PUT',
        body: { contact, resend },
      });
      const who = res.lead.name || res.lead.company || res.lead.email || 'the lead';
      const message =
        res.webhook === 'sent'
          ? `Saved ${who} and sent the updated details to your CRM.`
          : res.webhook === 'failed'
            ? `Saved ${who}, but your CRM webhook didn't accept the update. Check the webhook in Settings.`
            : res.webhook === 'none'
              ? `Saved ${who}. No CRM webhook is set up, so nothing was sent.`
              : `Saved ${who}.`;
      onSaved(res.lead, message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(lead)} onClose={onClose} title="Edit lead">
      {contact && (
        <form onSubmit={submit} className="space-y-3.5">
          {CONTACT_FIELDS.map((f) =>
            f.multiline ? (
              <TextArea
                key={f.key}
                label={f.label}
                rows={f.key === 'notes' ? 4 : 2}
                value={contact[f.key]}
                onChange={(e) => setContact({ ...contact, [f.key]: e.target.value })}
              />
            ) : (
              <TextInput
                key={f.key}
                label={f.label}
                type={f.type ?? 'text'}
                value={contact[f.key]}
                onChange={(e) => setContact({ ...contact, [f.key]: e.target.value })}
              />
            ),
          )}
          <label className="flex cursor-pointer gap-3 rounded-2xl p-3 ring-1 ring-slate-200 hover:bg-slate-50">
            <input type="checkbox" className="mt-0.5 size-4 accent-slate-900" checked={resend} onChange={(e) => setResend(e.target.checked)} />
            <span className="text-sm">
              <span className="block font-semibold">Also send the updated details to my CRM</span>
              <span className="block text-slate-500">
                Uses the same webhook as before. Whether your CRM updates the contact or adds a new one depends on how its webhook is set up.
              </span>
            </span>
          </label>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" loading={busy} className="w-full">
            Save changes
          </Button>
        </form>
      )}
    </Modal>
  );
}
