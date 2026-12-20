import { BANNER_PRESETS, bannerPath, isBannerPreset } from '../../../shared/banners';
import { Suspense, lazy, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, Eye, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import type { AdminCard, CardInput, PublicCard } from '../../../shared/types';
import { MAX_SOCIAL_LABEL, SOCIAL_TYPES, socialLabel } from '../../../shared/social';
import { slugify } from '../../../shared/util';
import CardView from '../../components/CardView';
import type { PitchAudio } from '../../lib/recorder';
import { Alert, Avatar, Button, Field, Modal, Spinner, TextArea, TextInput, cx, inputClass } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';
import { useTeam } from '../../lib/team';
import { fitBanner, resizeImage } from '../../lib/image';
import { bookingTarget } from '../../lib/booking';

// The hologram parts (renderer, background cutout, recorder) load only when someone uses them.
const HologramEditor = lazy(() => import('../../components/HologramEditor'));
const HologramCard = lazy(() => import('../../components/HologramCard'));

type AudioChange = { kind: 'new'; audio: PitchAudio } | { kind: 'remove' } | null;
interface SavedPitch {
  url: string;
  seconds: number;
  plays: number;
  completes: number;
}
const NO_PITCH: SavedPitch = { url: '', seconds: 0, plays: 0, completes: 0 };

const PRESET_COLORS = ['#2563eb', '#0f172a', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0d9488', '#0891b2'];

const BLANK: CardInput = {
  slug: '',
  name: '',
  title: '',
  company: '',
  bio: '',
  phone: '',
  email: '',
  website: '',
  booking_url: '',
  address: '',
  photo: '',
  socials: [],
  theme_color: '#2563eb',
  theme_mode: 'light',
  banner_color: '',
  cover: '',
  webhook_url: '',
  is_active: true,
  card_style: 'classic',
  holo_color: '',
  holo_photo: '',
  pitch_text: '',
};

export default function CardEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [form, setForm] = useState<CardInput>(BLANK);
  const [loaded, setLoaded] = useState(isNew);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [savedPitch, setSavedPitch] = useState<SavedPitch>(NO_PITCH);
  const [audioChange, setAudioChange] = useState<AudioChange>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const { user, manager } = useSession();
  const team = useTeam(manager);
  const [searchParams] = useSearchParams();
  // "Create card" on a person's tile links here with ?owner=<their id>.
  const [ownerId, setOwnerId] = useState<number | null>(() => {
    const o = Number(searchParams.get('owner'));
    return isNew && Number.isInteger(o) && o > 0 ? o : null;
  });

  useEffect(() => {
    if (isNew) return;
    api<{ card: AdminCard }>(`/api/admin/cards/${id}`)
      .then(({ card }) => {
        const {
          id: _id,
          photo_url: _p,
          cover_url: _cu,
          owner_user_id,
          owner_name: _on,
          view_count: _v,
          scan_count: _s,
          vcard_count: _vc,
          lead_count: _l,
          created_at: _c,
          updated_at: _u,
          holo_photo_url: _hp,
          pitch_audio_url,
          pitch_seconds,
          pitch_plays,
          pitch_completes,
          booking_opens: _bo,
          ...input
        } = card;
        setForm(input);
        setSavedPitch({ url: pitch_audio_url, seconds: pitch_seconds, plays: pitch_plays, completes: pitch_completes });
        setOwnerId(owner_user_id);
        setLoaded(true);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [id, isNew]);

  const set = <K extends keyof CardInput>(key: K, value: CardInput[K]) =>
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'name' && !slugTouched) next.slug = slugify(String(value));
      return next;
    });

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      set('photo', await resizeImage(file, { maxSize: 480, quality: 0.85, square: true }));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  // The last uploaded banner file, kept so "Fill" / "Whole image" can re-render it.
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverFit, setCoverFit] = useState(false);

  const renderCover = async (file: File, fit: boolean) => {
    try {
      // 3:1 matches the banner's shape on a phone; 1200px wide stays sharp on retina screens.
      set('cover', fit ? await fitBanner(file) : await resizeImage(file, { maxSize: 1200, quality: 0.82, aspect: 3 }));
      setCoverFit(fit);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const onCover = async (file: File | undefined) => {
    if (!file) return;
    setCoverFile(file);
    // Very wide or very tall images (logos, wordmarks) lose too much when cropped to 3:1,
    // so show them whole; photos fill the strip.
    const { naturalWidth: w, naturalHeight: h } = await new Promise<HTMLImageElement>((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.src = url;
    });
    const ratio = w && h ? w / h : 3;
    await renderCover(file, ratio > 3.6 || ratio < 1.2 || file.type === 'image/svg+xml');
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const body = {
        ...form,
        socials: form.socials.filter((s) => s.url.trim()),
        ...(manager ? { owner_user_id: ownerId ?? user?.id } : {}),
      };
      if (isNew) {
        const { card } = await api<{ card: AdminCard }>('/api/admin/cards', { body });
        await saveAudio(card.id);
        navigate(`/admin/cards/${card.id}`, { replace: true });
        setNotice('Card created.');
      } else {
        await api(`/api/admin/cards/${id}`, { method: 'PUT', body });
        await saveAudio(Number(id));
        setNotice('Saved.');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // The recording goes up on its own, as raw audio, after the card itself is saved.
  const saveAudio = async (cardId: number) => {
    if (!audioChange) return;
    const res =
      audioChange.kind === 'new'
        ? await fetch(`/api/admin/cards/${cardId}/pitch`, {
            method: 'PUT',
            headers: { 'Content-Type': 'audio/wav', 'X-Pitch-Seconds': String(audioChange.audio.seconds) },
            body: audioChange.audio.blob,
          })
        : await fetch(`/api/admin/cards/${cardId}/pitch`, { method: 'DELETE' });
    const data = (await res.json().catch(() => ({}))) as { card?: AdminCard; error?: string };
    if (!res.ok) throw new Error(`Card saved, but the recording wasn't: ${data.error || `error ${res.status}`}`);
    const c = data.card;
    setSavedPitch((p) => (c ? { url: c.pitch_audio_url, seconds: c.pitch_seconds, plays: c.pitch_plays, completes: c.pitch_completes } : { ...p, url: '', seconds: 0 }));
    setAudioChange(null);
  };

  const testWebhook = async () => {
    setTesting(true);
    setNotice('');
    setError('');
    try {
      const { status } = await api<{ status: string }>('/api/admin/webhook-test', { body: { url: form.webhook_url } });
      status === 'sent' ? setNotice('Test webhook delivered.') : setError(`Test webhook ${status}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setTesting(false);
    }
  };

  if (!loaded) return error ? <Alert>{error}</Alert> : <Spinner />;

  const pitchUrl = audioChange?.kind === 'new' ? audioChange.audio.url : audioChange?.kind === 'remove' ? '' : savedPitch.url;
  const pitchSeconds = audioChange?.kind === 'new' ? audioChange.audio.seconds : audioChange?.kind === 'remove' ? 0 : savedPitch.seconds;
  const previewCard: PublicCard = {
    ...form,
    photo_url: form.photo,
    cover_url: form.cover,
    holo_photo_url: form.holo_photo,
    pitch_audio_url: pitchUrl,
    pitch_seconds: pitchSeconds,
  };
  const preview =
    form.card_style === 'hologram' ? (
      <Suspense fallback={<div className="h-[720px] bg-[#05070a]" />}>
        <HologramCard card={previewCard} preview />
      </Suspense>
    ) : (
      <CardView card={previewCard} preview />
    );
  const bannerFollowsTheme = !form.banner_color;
  const publicUrl = `${window.location.origin}/c/${form.slug || 'your-name'}`;

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="flex items-center gap-2">
        <Link to="/admin" className="rounded-lg p-2 text-slate-500 hover:bg-slate-200" aria-label="Back">
          <ChevronLeft className="size-5" />
        </Link>
        <h1 className="flex-1 truncate text-2xl font-bold">{isNew ? 'New card' : form.name || 'Edit card'}</h1>
        <Button type="button" variant="secondary" className="lg:hidden" onClick={() => setPreviewOpen(true)}>
          <Eye className="size-4" /> Preview
        </Button>
        <Button type="submit" loading={saving}>
          {isNew ? 'Create' : 'Save'}
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Section title="Profile">
            <div className="flex items-center gap-4">
              <Avatar name={form.name} photoUrl={form.photo} className="size-20 shrink-0 rounded-full text-xl" />
              <div className="flex flex-wrap gap-2">
                <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
                <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()}>
                  <ImagePlus className="size-4" /> Upload photo
                </Button>
                {form.photo && (
                  <Button type="button" variant="ghost" onClick={() => set('photo', '')}>
                    <X className="size-4" /> Remove
                  </Button>
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Full name *" required value={form.name} onChange={(e) => set('name', e.target.value)} />
              <TextInput label="Job title" value={form.title} onChange={(e) => set('title', e.target.value)} />
              <TextInput label="Company" value={form.company} onChange={(e) => set('company', e.target.value)} />
              <TextInput
                label="Link name *"
                required
                pattern="[a-z0-9](?:[a-z0-9\-]{0,62}[a-z0-9])?"
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                hint={<span className="break-all">{publicUrl}</span>}
              />
            </div>
            <TextArea
                label="About"
                rows={8}
                maxLength={2000}
                value={form.bio}
                onChange={(e) => set('bio', e.target.value)}
                hint={
                  <>
                    Start a line with • or - for a bullet. In a bullet, “Name: details” shows the name in bold. Leave a blank line between
                    paragraphs. Put **double asterisks** around words to make them bold.
                  </>
                }
              />
          </Section>

          <Section title="Card style">
            <Suspense fallback={<Spinner />}>
              <HologramEditor
                form={form}
                set={set}
                audioUrl={pitchUrl}
                audioSeconds={pitchSeconds}
                onAudio={(audio) => setAudioChange({ kind: 'new', audio })}
                onRemoveAudio={() => setAudioChange(savedPitch.url ? { kind: 'remove' } : null)}
                stats={savedPitch.url && !audioChange ? { plays: savedPitch.plays, completes: savedPitch.completes } : undefined}
              />
            </Suspense>
          </Section>

          <Section title="Contact details">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Phone" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+1 555 0100" />
              <TextInput label="Email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
              <TextInput label="Website" value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="example.com" />
              <TextInput
                label="Booking link"
                value={form.booking_url}
                onChange={(e) => set('booking_url', e.target.value)}
                placeholder="cal.com/you"
                hint={<BookingHint url={form.booking_url} />}
              />
            </div>
            <BookingHelp />
            <TextArea label="Address" rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} />
          </Section>

          <Section title="Social links">
            {form.socials.length > 0 && (
              <p className="-mt-2 text-sm text-slate-500">Leave “Button text” empty to use the network’s name, or the website’s address for “Link”.</p>
            )}
            {form.socials.map((s, i) => (
              <div key={i} className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                <select
                  className={inputClass}
                  value={s.type}
                  onChange={(e) => set('socials', form.socials.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}
                  aria-label="Network"
                >
                  {Object.entries(SOCIAL_TYPES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <input
                  className={inputClass}
                  placeholder="URL or @handle"
                  value={s.url}
                  onChange={(e) => set('socials', form.socials.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                  aria-label="Link"
                />
                <Button type="button" variant="ghost" className="px-2" onClick={() => set('socials', form.socials.filter((_, j) => j !== i))} aria-label="Remove link">
                  <Trash2 className="size-4" />
                </Button>
                <span className="text-right text-xs text-slate-500">Button text</span>
                <input
                  className={inputClass}
                  maxLength={MAX_SOCIAL_LABEL}
                  placeholder={socialLabel({ ...s, url: s.url.includes('://') ? s.url : `https://${s.url}`, label: '' })}
                  value={s.label ?? ''}
                  onChange={(e) => set('socials', form.socials.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  aria-label="Button text"
                />
                <span />
              </div>
            ))}
            <Button type="button" variant="secondary" onClick={() => set('socials', [...form.socials, { type: 'linkedin', url: '' }])}>
              <Plus className="size-4" /> Add link
            </Button>
          </Section>

          <Section title="Theme">
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => set('theme_color', c)}
                  className={cx('size-9 rounded-full ring-offset-2 transition', form.theme_color === c ? 'ring-2 ring-slate-900' : 'ring-1 ring-black/10')}
                  style={{ background: c }}
                  aria-label={`Use colour ${c}`}
                />
              ))}
              <label className="ml-1 flex items-center gap-2 text-sm text-slate-600">
                <input type="color" value={form.theme_color} onChange={(e) => set('theme_color', e.target.value)} className="size-9 cursor-pointer rounded" />
                Custom
              </label>
            </div>
            <div className="flex gap-2">
              {(['light', 'dark'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => set('theme_mode', m)}
                  className={cx(
                    'flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold capitalize ring-1',
                    form.theme_mode === m ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white ring-slate-300',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </Section>

          <Section title="Banner">
            <p className="-mt-2 text-sm text-slate-500">The strip across the top of the card, behind the photo.</p>
            <div
              className="h-24 overflow-hidden rounded-2xl bg-cover bg-center ring-1 ring-black/10"
              style={
                form.cover
                  ? { backgroundImage: `url("${form.cover}")` }
                  : { background: `linear-gradient(135deg, ${form.banner_color || form.theme_color}, color-mix(in srgb, ${form.banner_color || form.theme_color} 70%, #000))` }
              }
            />
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Pick a banner</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {BANNER_PRESETS.map((b) => {
                  const path = bannerPath(b.id);
                  const selected = form.cover === path;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => set('cover', path)}
                      aria-pressed={selected}
                      title={b.label}
                      className={cx(
                        'group relative h-14 overflow-hidden rounded-xl bg-cover bg-center ring-offset-2 transition',
                        selected ? 'ring-2 ring-slate-900' : 'ring-1 ring-black/10 hover:ring-slate-400',
                      )}
                      style={{ backgroundImage: `url("${path}")` }}
                    >
                      <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1.5 py-0.5 text-left text-[11px] font-medium text-white">{b.label}</span>
                      {selected && (
                        <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-white text-slate-900 shadow">
                          <Check className="size-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={coverInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void onCover(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Button type="button" variant="secondary" onClick={() => coverInput.current?.click()}>
                <ImagePlus className="size-4" /> {form.cover && !isBannerPreset(form.cover) ? 'Change your image' : 'Upload your own'}
              </Button>
              {form.cover && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    set('cover', '');
                    setCoverFile(null);
                  }}
                >
                  <X className="size-4" /> No image
                </Button>
              )}
            </div>
            {coverFile && form.cover.startsWith('data:') && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="How your image fits the banner">
                <span className="text-sm font-medium text-slate-700">Your image:</span>
                {[
                  { fit: false, label: 'Fill the strip', hint: 'crops the edges' },
                  { fit: true, label: 'Show whole image', hint: 'best for logos' },
                ].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    aria-pressed={coverFit === o.fit}
                    onClick={() => renderCover(coverFile, o.fit)}
                    className={cx(
                      'rounded-full px-3 py-2 text-xs font-semibold ring-offset-2',
                      coverFit === o.fit ? 'bg-slate-900 text-white ring-2 ring-slate-900' : 'bg-white ring-1 ring-slate-300',
                    )}
                  >
                    {o.label} <span className="font-normal opacity-75">· {o.hint}</span>
                  </button>
                ))}
              </div>
            )}
            {!form.cover && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">Colour</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => set('banner_color', '')}
                    className={cx(
                      'rounded-full px-3 py-2 text-xs font-semibold ring-offset-2',
                      bannerFollowsTheme ? 'bg-slate-900 text-white ring-2 ring-slate-900' : 'bg-white ring-1 ring-slate-300',
                    )}
                  >
                    Match theme
                  </button>
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => set('banner_color', c)}
                      className={cx('size-9 rounded-full ring-offset-2 transition', form.banner_color === c ? 'ring-2 ring-slate-900' : 'ring-1 ring-black/10')}
                      style={{ background: c }}
                      aria-label={`Banner colour ${c}`}
                    />
                  ))}
                  <label className="ml-1 flex items-center gap-2 text-sm text-slate-600">
                    <input
                      type="color"
                      value={form.banner_color || form.theme_color}
                      onChange={(e) => set('banner_color', e.target.value)}
                      className="size-9 cursor-pointer rounded"
                    />
                    Custom
                  </label>
                </div>
              </div>
            )}
            <p className="text-xs text-slate-500">Photos fill the strip and are cropped to a wide 3:1 shape. Logos and wide graphics are shown whole, above your profile photo. For the sharpest logo, upload a large PNG or an SVG.</p>
          </Section>

          {manager && team.length > 1 && (
            <Section title="Owner">
              <Field label="Whose card is this?" hint="The owner sees this card and its leads in their own dashboard and phone app.">
                {(fid) => (
                  <select id={fid} className={inputClass} value={ownerId ?? user?.id ?? ''} onChange={(e) => setOwnerId(Number(e.target.value))}>
                    {team
                      .filter((m) => m.is_active || m.id === ownerId)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                          {m.id === user?.id ? ' (me)' : ''}
                        </option>
                      ))}
                  </select>
                )}
              </Field>
            </Section>
          )}

          <Section title="CRM webhook">
            <Field
              label="Webhook URL"
              hint="Leads from this card's “Share Your Info” form (and cards its owner scans) are POSTed here as JSON — e.g. a GoHighLevel, Zapier or Make inbound webhook. Leave blank to use your company's webhook from Settings."
            >
              {(fid) => (
                <div className="flex gap-2">
                  <input
                    id={fid}
                    className={inputClass}
                    placeholder="https://services.leadconnectorhq.com/hooks/…"
                    value={form.webhook_url}
                    onChange={(e) => set('webhook_url', e.target.value)}
                  />
                  <Button type="button" variant="secondary" loading={testing} disabled={!form.webhook_url} onClick={testWebhook}>
                    Test
                  </Button>
                </div>
              )}
            </Field>
          </Section>

          <Section title="Visibility">
            <label className="flex items-center gap-3">
              <input type="checkbox" className="size-5 accent-slate-900" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />
              <span className="text-sm">
                <span className="font-medium">Card is live</span>
                <span className="block text-slate-500">Turn off to hide the card without deleting it.</span>
              </span>
            </label>
          </Section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-20">
            <p className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">Live preview</p>
            <div className="h-[760px] overflow-y-auto rounded-[2.5rem] border-8 border-slate-900 shadow-2xl">{preview}</div>
          </div>
        </aside>
      </div>

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Preview">
        <div className="-mx-5 -mb-5 overflow-hidden">{previewOpen && preview}</div>
      </Modal>
    </form>
  );
}

/** Under the booking field: what visitors will get with the link as typed. */
function BookingHint({ url }: { url: string }) {
  if (!url.trim()) return <>Adds a “Book a meeting” button. Visitors pick a time from your own calendar.</>;
  const { provider, embedUrl } = bookingTarget(url.trim());
  if (embedUrl) {
    return (
      <span className="text-emerald-700">
        <Check className="mr-1 inline size-3.5 align-[-2px]" />
        {provider} · opens right on your card
      </span>
    );
  }
  return <>{provider ? `${provider} · ` : ''}opens in a new tab</>;
}

/** For people without a booking page: the two easiest ways to get one that syncs with Gmail or Outlook. */
function BookingHelp() {
  return (
    <details className="group rounded-2xl bg-slate-50 px-4 py-3 text-sm ring-1 ring-slate-200">
      <summary className="cursor-pointer font-medium text-slate-700 marker:text-slate-400">No booking link yet?</summary>
      <div className="mt-3 space-y-3 text-slate-600">
        <p>
          Paste the link to any booking page and visitors can pick a time without leaving your card. It works with Neato Ventures
          calendars, Cal.com, Calendly, Google Calendar appointment schedules, TidyCal, SavvyCal, Zcal and HubSpot. Microsoft
          Bookings links open in a new tab.
        </p>
        <div>
          <p className="font-medium text-slate-700">Neato Ventures customers</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>In your Neato Ventures account, create a booking calendar (a “bookable”).</li>
            <li>Connect your Google or Microsoft 365 calendar so booked times are blocked out.</li>
            <li>Copy its share link and paste it above.</li>
          </ol>
        </div>
        <div>
          <p className="font-medium text-slate-700">Everyone else: Cal.com (free)</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>
              Sign up at{' '}
              <a href="https://cal.com/signup" target="_blank" rel="noopener noreferrer" className="font-medium text-slate-900 underline">
                cal.com
              </a>{' '}
              and connect your Gmail or Outlook calendar when asked.
            </li>
            <li>Keep the 30-minute meeting it creates, or make your own.</li>
            <li>Copy the meeting's link (like cal.com/yourname/30min) and paste it above.</li>
          </ol>
        </div>
      </div>
    </details>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}
