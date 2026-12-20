import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, ChevronLeft, ImagePlus, LogOut, RefreshCw, Send, UserPlus } from 'lucide-react';
import { EMPTY_CONTACT, type ContactInfo } from '../../shared/types';
import AuthGate from '../components/AuthGate';
import { UpgradeCard, usePro } from '../components/Pro';
import { Alert, Button, TextArea, TextInput } from '../components/ui';
import { CONTACT_FIELDS } from '../lib/contactFields';
import { api, errorMessage } from '../lib/api';
import { prepareScanImage } from '../lib/image';
import { isAuthError, useSession } from '../lib/session';

type Stage = 'capture' | 'reading' | 'review' | 'saved';


export default function Scan() {
  return (
    <AuthGate subtitle="Sign in to scan business cards.">
      <ScanGate />
    </AuthGate>
  );
}

function ScanGate() {
  const pro = usePro();
  if (pro) return <Scanner />;
  return (
    <div className="mx-auto min-h-screen max-w-md px-5 pb-10">
      <header className="flex items-center gap-1 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
        <Link to="/app" className="-ml-2 rounded-lg p-2 text-slate-600 hover:bg-white" aria-label="Home">
          <ChevronLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-bold">Scan a card</h1>
      </header>
      <UpgradeCard title="Scan paper business cards">
        Snap a photo of any business card and the details are filled in for you, saved to your leads and sent to your CRM.
      </UpgradeCard>
    </div>
  );
}

function Scanner() {
  const { logout: onLogout } = useSession();
  const cameraInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>('capture');
  const [image, setImage] = useState('');
  const [contact, setContact] = useState<ContactInfo>(EMPTY_CONTACT);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedInfo, setSavedInfo] = useState<{ id: number; webhook: boolean } | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setStage('reading');
    let dataUrl = '';
    try {
      dataUrl = await prepareScanImage(file);
      setImage(dataUrl);
      const { contact } = await api<{ contact: ContactInfo }>('/api/ocr', { body: { image: dataUrl } });
      setContact(contact);
      if (!contact.name && !contact.email && !contact.phone) setError("We couldn't read much from that photo. Fill in the details below or try another shot.");
    } catch (err) {
      if (isAuthError(err)) return onLogout();
      setError(`${errorMessage(err)} — you can still type the details in manually.`);
      setContact(EMPTY_CONTACT);
    }
    setStage('review');
  };

  const reset = () => {
    setStage('capture');
    setImage('');
    setContact(EMPTY_CONTACT);
    setError('');
    setSavedInfo(null);
    if (cameraInput.current) cameraInput.current.value = '';
    if (uploadInput.current) uploadInput.current.value = '';
  };

  // A real form POST (not a blob link) lets iOS/Android open the native "add contact" sheet.
  const downloadVcf = () => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/api/scan/vcard';
    for (const [k, v] of Object.entries(contact)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = k;
      input.value = v;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
    form.remove();
  };

  const saveLead = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await api<{ id: number; webhook: boolean }>('/api/scan/leads', {
        body: { contact },
      });
      setSavedInfo(res);
      setStage('saved');
    } catch (err) {
      if (isAuthError(err)) return onLogout();
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-md pb-10">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-slate-100/90 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 backdrop-blur">
        <div className="flex items-center gap-1">
          <Link to="/app" className="-ml-2 rounded-lg p-2 text-slate-600 hover:bg-white" aria-label="Home">
            <ChevronLeft className="size-5" />
          </Link>
          <h1 className="text-lg font-bold">Scan a card</h1>
        </div>
        <div className="flex items-center gap-1">
          <Link to="/admin/leads" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white">
            My leads
          </Link>
          <button onClick={onLogout} className="rounded-lg p-2 text-slate-500 hover:bg-white" aria-label="Sign out">
            <LogOut className="size-5" />
          </button>
        </div>
      </header>

      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={uploadInput} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

      <div className="space-y-4 px-5">
        {stage === 'capture' && (
          <>
            <button
              onClick={() => cameraInput.current?.click()}
              className="flex aspect-[1.6] w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-slate-300 bg-white text-slate-700 transition active:scale-[0.99]"
            >
              <span className="flex size-16 items-center justify-center rounded-full bg-slate-900 text-white">
                <Camera className="size-8" />
              </span>
              <span className="text-lg font-semibold">Take a photo of the card</span>
              <span className="text-sm text-slate-500">Fill the frame, flat and well lit</span>
            </button>
            <Button variant="secondary" className="w-full py-3" onClick={() => uploadInput.current?.click()}>
              <ImagePlus className="size-5" /> Upload an image instead
            </Button>
            <button onClick={() => setStage('review')} className="w-full py-2 text-sm font-medium text-slate-500 underline">
              Enter details manually
            </button>
          </>
        )}

        {stage === 'reading' && (
          <div className="space-y-4 text-center">
            {image && <img src={image} alt="Business card" className="w-full rounded-2xl shadow" />}
            <div className="flex items-center justify-center gap-3 rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <RefreshCw className="size-5 animate-spin text-slate-500" />
              <span className="font-medium">Reading the card…</span>
            </div>
          </div>
        )}

        {stage === 'review' && (
          <>
            {image && <img src={image} alt="Business card" className="max-h-56 w-full rounded-2xl object-contain shadow" />}
            {error && <Alert kind="info">{error}</Alert>}
            <div className="space-y-3.5 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
              {CONTACT_FIELDS.map((f) =>
                f.multiline ? (
                  <TextArea
                    key={f.key}
                    label={f.label}
                    rows={f.key === 'notes' ? 3 : 2}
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
            </div>
            <div className="space-y-3">
              <Button variant="secondary" className="w-full py-3.5 text-base" onClick={downloadVcf}>
                <UserPlus className="size-5" /> Download .vcf to Phone
              </Button>
              <Button className="w-full py-3.5 text-base" loading={saving} onClick={saveLead}>
                <Send className="size-5" /> Save to Leads &amp; Send to CRM Webhook
              </Button>
              <button onClick={reset} className="w-full py-2 text-sm font-medium text-slate-500 underline">
                Start over
              </button>
            </div>
          </>
        )}

        {stage === 'saved' && (
          <div className="space-y-5 rounded-3xl bg-white p-7 text-center ring-1 ring-slate-200">
            <CheckCircle2 className="mx-auto size-14 text-emerald-500" />
            <div>
              <h2 className="text-lg font-bold">Lead saved</h2>
              <p className="mt-1 text-sm text-slate-500">
                {savedInfo?.webhook ? 'It is being sent to your CRM webhook now.' : 'No CRM webhook is configured, so it was saved to Leads only.'}
              </p>
            </div>
            <Button variant="secondary" className="w-full py-3" onClick={downloadVcf}>
              <UserPlus className="size-5" /> Also save to my phone
            </Button>
            <Button className="w-full py-3" onClick={reset}>
              <Camera className="size-5" /> Scan another card
            </Button>
            {savedInfo && (
              <Link to={`/admin/leads?edit=${savedInfo.id}`} className="block text-sm font-medium text-slate-500 underline">
                Spotted a mistake? Edit this lead
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
