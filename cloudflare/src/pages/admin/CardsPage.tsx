import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pencil, Plus, QrCode, Trash2 } from 'lucide-react';
import type { AdminCard } from '../../../shared/types';
import { Alert, Avatar, Button, Spinner, cx } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';

const QrModal = lazy(() => import('../../components/QrModal'));

export default function CardsPage() {
  const { manager } = useSession();
  const [cards, setCards] = useState<AdminCard[] | null>(null);
  const [error, setError] = useState('');
  const [qrFor, setQrFor] = useState<AdminCard | null>(null);

  const load = useCallback(() => {
    api<{ cards: AdminCard[] }>('/api/admin/cards')
      .then((d) => setCards(d.cards))
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const remove = async (card: AdminCard) => {
    if (!confirm(`Delete ${card.name}'s card? Their leads are kept, but the link /c/${card.slug} will stop working.`)) return;
    try {
      await api(`/api/admin/cards/${card.id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{manager ? 'Team cards' : 'My cards'}</h1>
          <p className="text-sm text-slate-500">Lifetime views, QR scans, contact saves and leads per card.</p>
        </div>
        <Link to="/admin/cards/new" className="inline-flex shrink-0 items-center whitespace-nowrap gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
          <Plus className="size-4" /> New card
        </Link>
      </div>
      {error && <Alert>{error}</Alert>}
      {!cards ? (
        <Spinner />
      ) : cards.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-slate-200">
          <p className="font-semibold">No cards yet</p>
          <p className="mt-1 text-sm text-slate-500">
            {manager ? 'Create the first digital business card for your team.' : 'Create your digital business card.'}
          </p>
          <Link to="/admin/cards/new" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
            <Plus className="size-4" /> Create a card
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
            <div key={c.id} className={cx('rounded-3xl bg-white p-5 ring-1 ring-slate-200', !c.is_active && 'opacity-60')}>
              <div className="flex items-center gap-3">
                <Avatar name={c.name} photoUrl={c.photo_url} className="size-12 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {c.name} {!c.is_active && <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase">Off</span>}
                  </p>
                  <p className="truncate text-sm text-slate-500">{[c.title, c.company].filter(Boolean).join(' · ') || '—'}</p>
                  <p className="truncate font-mono text-xs text-slate-400">
                    /c/{c.slug}
                    {manager && c.owner_name && <span className="font-sans"> · {c.owner_name}</span>}
                  </p>
                </div>
                <span className="size-4 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: c.theme_color }} />
              </div>
              <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                {[
                  ['Views', c.view_count],
                  ['Scans', c.scan_count],
                  ['Saves', c.vcard_count],
                  ['Leads', c.lead_count],
                ].map(([label, n]) => (
                  <div key={label} className="rounded-xl bg-slate-50 py-2">
                    <dd className="text-lg font-bold tabular-nums">{n}</dd>
                    <dt className="text-[11px] text-slate-500">{label}</dt>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex gap-2">
                <Link
                  to={`/admin/cards/${c.id}`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
                >
                  <Pencil className="size-4" /> Edit
                </Link>
                <a href={`/c/${c.slug}`} target="_blank" rel="noreferrer" className="rounded-xl p-2 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50" aria-label="Open card">
                  <ExternalLink className="size-5" />
                </a>
                <button onClick={() => setQrFor(c)} className="rounded-xl p-2 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50" aria-label="QR code">
                  <QrCode className="size-5" />
                </button>
                <Button variant="ghost" className="px-2 text-red-600 hover:bg-red-50" onClick={() => remove(c)} aria-label="Delete card">
                  <Trash2 className="size-5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {qrFor && (
        <Suspense fallback={null}>
          <QrModal open onClose={() => setQrFor(null)} slug={qrFor.slug} name={qrFor.name} />
        </Suspense>
      )}
    </div>
  );
}
