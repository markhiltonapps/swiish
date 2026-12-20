import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pencil, Plus, QrCode, Settings2, Trash2 } from 'lucide-react';
import type { AdminCard, Role } from '../../../shared/types';
import { Alert, Avatar, Button, Spinner, cx } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';
import { useTeam } from '../../lib/team';

const QrModal = lazy(() => import('../../components/QrModal'));

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' };
const ROLE_STYLE: Record<Role, string> = {
  owner: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  admin: 'bg-sky-50 text-sky-700 ring-sky-200',
  member: 'bg-slate-50 text-slate-700 ring-slate-200',
};

/** One person and the cards they own. `person` is null for cards nobody owns. */
interface Group {
  key: string;
  person: { id: number; name: string; email: string; role: Role; is_active: boolean; created_at?: string; lead_count?: number } | null;
  cards: AdminCard[];
}

function shortDate(sqlTime?: string): string {
  if (!sqlTime) return '';
  const d = new Date(sqlTime.replace(' ', 'T') + (sqlTime.includes('Z') ? '' : 'Z'));
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString();
}

export default function CardsPage() {
  const { user, manager } = useSession();
  const team = useTeam(manager);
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

  const groups = useMemo<Group[]>(() => {
    if (!cards || !user) return [];
    if (!manager) {
      return [{ key: `u${user.id}`, person: { ...user, is_active: true }, cards }];
    }
    const byOwner = new Map<number | null, AdminCard[]>();
    for (const c of cards) {
      const list = byOwner.get(c.owner_user_id) ?? [];
      list.push(c);
      byOwner.set(c.owner_user_id, list);
    }
    const out: Group[] = [];
    // The team list is ordered by the server (owner first); keep that order.
    for (const m of team) {
      const own = byOwner.get(m.id) ?? [];
      byOwner.delete(m.id);
      if (!m.is_active && own.length === 0) continue;
      out.push({ key: `u${m.id}`, person: m, cards: own });
    }
    // Before the team list arrives (or for owners it doesn't include), group by the name on the card.
    for (const [ownerId, own] of byOwner) {
      if (ownerId === null) continue;
      const name = own[0]?.owner_name || 'Unknown person';
      out.push({ key: `u${ownerId}`, person: { id: ownerId, name, email: '', role: 'member', is_active: true }, cards: own });
    }
    const unowned = byOwner.get(null);
    if (unowned?.length) out.push({ key: 'none', person: null, cards: unowned });
    return out;
  }, [cards, team, manager, user]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{manager ? 'Team cards' : 'My cards'}</h1>
          <p className="text-sm text-slate-500">{manager ? 'Everyone on your team, with the cards they own.' : 'Your digital business cards.'}</p>
        </div>
        <Link to="/admin/cards/new" className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
          <Plus className="size-4" /> New card
        </Link>
      </div>
      {error && <Alert>{error}</Alert>}
      {!cards ? (
        <Spinner />
      ) : (
        <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <PersonTile key={g.key} group={g} me={g.person?.id === user?.id} manager={manager} onQr={setQrFor} onDelete={remove} />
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

function PersonTile({
  group,
  me,
  manager,
  onQr,
  onDelete,
}: {
  group: Group;
  me: boolean;
  manager: boolean;
  onQr: (c: AdminCard) => void;
  onDelete: (c: AdminCard) => void;
}) {
  const { person, cards } = group;
  const { account } = useSession();
  // Links to this person's leads, when you can see them (owners and admins, unless leads are private).
  const leadsLink = Boolean(person && manager && !account?.private_leads && (person.lead_count ?? 0) > 0);
  const createHref = person && manager ? `/admin/cards/new?owner=${person.id}` : '/admin/cards/new';
  const canCreate = !person || person.is_active;

  return (
    <section
      aria-label={person ? `${person.name}’s cards` : 'Cards without an owner'}
      className={cx('space-y-3 rounded-[2rem] bg-slate-200/70 p-3 ring-1 ring-slate-300/60', person && !person.is_active && 'opacity-70')}
    >
      {/* Who */}
      <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
        {person ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate font-semibold">
                  {person.name}
                  {me && <span className="ml-1 text-sm font-normal text-slate-500">(you)</span>}
                </h2>
                {person.email && <p className="truncate text-xs text-slate-500">{person.email}</p>}
              </div>
              {person.created_at && <span className="shrink-0 text-xs text-slate-400">Joined {shortDate(person.created_at)}</span>}
            </div>
            <div className="mt-3 flex min-h-8 items-center gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className={cx('rounded-md px-2 py-0.5 font-semibold ring-1', ROLE_STYLE[person.role])}>{ROLE_LABEL[person.role]}</span>
              {!person.is_active && <span className="rounded-md bg-slate-200 px-2 py-0.5 font-semibold text-slate-600">Deactivated</span>}
              <span className="text-slate-500">
                {cards.length} card{cards.length === 1 ? '' : 's'}
                {person.lead_count !== undefined && (
                  <>
                    {' · '}
                    {leadsLink ? (
                      <Link to={`/admin/leads?user=${person.id}`} className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-700">
                        {person.lead_count} lead{person.lead_count === 1 ? '' : 's'}
                      </Link>
                    ) : (
                      `${person.lead_count} lead${person.lead_count === 1 ? '' : 's'}`
                    )}
                  </>
                )}
              </span>
              {manager && !me && (
                <Link to="/admin/team" className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-slate-100">
                  <Settings2 className="size-3.5" /> Manage
                </Link>
              )}
            </div>
          </>
        ) : (
          <>
            <h2 className="font-semibold">No owner</h2>
            <p className="text-xs text-slate-500">Open a card and pick “Whose card is this?” to give it to someone.</p>
          </>
        )}
      </div>

      {/* Their cards */}
      {cards.map((c) => (
        <CardTile key={c.id} card={c} onQr={() => onQr(c)} onDelete={() => onDelete(c)} />
      ))}

      {/* Add another */}
      {canCreate && (
        <div className="flex items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 p-4">
          <Link
            to={createHref}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            aria-label={person ? `Create a card for ${person.name}` : 'Create a card'}
          >
            <Plus className="size-4" /> Create card
          </Link>
        </div>
      )}
    </section>
  );
}

function CardTile({ card: c, onQr, onDelete }: { card: AdminCard; onQr: () => void; onDelete: () => void }) {
  const stats: [string, number][] = [
    ['views', c.view_count],
    ['scans', c.scan_count],
    ['saves', c.vcard_count],
    ['leads', c.lead_count],
    ...(c.card_style === 'hologram' && c.pitch_audio_url ? ([['pitch plays', c.pitch_plays]] as [string, number][]) : []),
    ...(c.booking_url ? ([['booking opens', c.booking_opens]] as [string, number][]) : []),
  ];
  return (
    <div className={cx('rounded-3xl bg-white p-4 ring-1 ring-slate-200', !c.is_active && 'opacity-60')}>
      <div className="flex items-start gap-4">
        <Avatar name={c.name} photoUrl={c.photo_url} className="size-16 shrink-0 rounded-full ring-2 ring-white shadow" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {c.name}
            {!c.is_active && <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 align-middle text-[10px] uppercase">Off</span>}
          </p>
          <p className="truncate text-sm text-slate-500">{[c.title, c.company].filter(Boolean).join(' · ') || '—'}</p>
          <p className="mt-1 truncate font-mono text-xs text-slate-400">/c/{c.slug}</p>
        </div>
        <button onClick={onDelete} className="-mt-1 -mr-1 shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${c.name}'s card`} title="Delete card">
          <Trash2 className="size-4" />
        </button>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {stats.map(([label, n], i) => (
          <span key={label}>
            {i > 0 && ' · '}
            <b className="font-semibold text-slate-700 tabular-nums">{n}</b> {label}
          </span>
        ))}
      </p>
      <div className="mt-3 flex gap-2">
        <a
          href={`/c/${c.slug}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
        >
          <ExternalLink className="size-4" /> View
        </a>
        <Link to={`/admin/cards/${c.id}`} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-700">
          <Pencil className="size-4" /> Edit
        </Link>
        <Button variant="ghost" onClick={onQr} className="px-2.5 ring-1 ring-slate-200" aria-label={`QR code for ${c.name}`} title="QR code">
          <QrCode className="size-4" />
        </Button>
      </div>
    </div>
  );
}
