import { useState, type FormEvent } from 'react';
import { CheckCircle2, UserPlus } from 'lucide-react';
import { EMPTY_CONTACT } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { Alert, Button, Modal, TextArea, TextInput, cx } from './ui';

interface Props {
  open: boolean;
  onClose: () => void;
  slug: string;
  ownerName: string;
  brand: string;
  onBrand: string;
}

export default function ExchangeModal({ open, onClose, slug, ownerName, brand, onBrand }: Props) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', company: '', notes: '' });
  const [honeypot, setHoneypot] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const firstName = ownerName.split(' ')[0] || ownerName;

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.email && !form.phone) {
      setError('Please add an email or phone number so we can reach you.');
      return;
    }
    setBusy(true);
    try {
      await api(`/api/exchange/${slug}`, { body: { ...EMPTY_CONTACT, ...form, company_website: honeypot } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    onClose();
    if (done) {
      setDone(false);
      setForm({ name: '', phone: '', email: '', company: '', notes: '' });
    }
  };

  return (
    <Modal open={open} onClose={close} title={done ? 'Thanks!' : `Share your info with ${firstName}`}>
      {done ? (
        <div className="space-y-5 text-center">
          <CheckCircle2 className="mx-auto size-14 text-emerald-500" />
          <p className="text-slate-600">
            {firstName} has your details and will be in touch. Don't forget to save {firstName}'s contact too.
          </p>
          <a
            href={`/api/vcard/${slug}`}
            className="flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-semibold"
            style={{ background: brand, color: onBrand }}
          >
            <UserPlus className="size-5" /> Save {firstName}'s contact
          </a>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5">
          <TextInput label="Name *" required autoComplete="name" value={form.name} onChange={set('name')} />
          <TextInput label="Phone" type="tel" autoComplete="tel" inputMode="tel" value={form.phone} onChange={set('phone')} />
          <TextInput label="Email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} />
          <TextInput label="Company" autoComplete="organization" value={form.company} onChange={set('company')} />
          <TextArea label="Notes" placeholder="Where we met, what you're interested in…" value={form.notes} onChange={set('notes')} />
          {/* Honeypot for bots: hidden from people and assistive tech. */}
          <input
            type="text"
            name="company_website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="absolute -left-[9999px] h-0 w-0 opacity-0"
          />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" loading={busy} className={cx('w-full py-3.5 text-base')} style={{ background: brand, color: onBrand }}>
            Send my info
          </Button>
          <p className="text-center text-xs text-slate-400">Your details are only shared with {firstName}.</p>
        </form>
      )}
    </Modal>
  );
}
