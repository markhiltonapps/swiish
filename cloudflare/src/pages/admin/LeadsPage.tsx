import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Mail, Pencil, Phone, Trash2, UserPlus } from 'lucide-react';
import type { AdminCard, Lead } from '../../../shared/types';
import { telHref } from '../../../shared/util';
import { Alert, Button, Spinner, cx, inputClass } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';
import { useTeam } from '../../lib/team';
import EditLeadModal from '../../components/EditLeadModal';

const PAGE = 50;

export default function LeadsPage() {
  const { manager: isManager, account, user } = useSession();
  // With private leads on, owners and admins see only their own leads, like everyone else.
  const manager = isManager && !account?.private_leads;
  const team = useTeam(manager);
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [cardId, setCardId] = useState('');
  // ?user=<id> opens the page filtered to one person (the lead count on the Cards page links here).
  const [searchParams, setSearchParams] = useSearchParams();
  const [userId, setUserIdState] = useState(() => (/^\d+$/.test(searchParams.get('user') ?? '') ? searchParams.get('user')! : ''));
  const setUserId = (id: string) => {
    setUserIdState(id);
    setOffset(0);
    // Picking a person narrows the card list to their cards, so drop a card that isn't theirs.
    if (id && cardId && cardId !== 'none' && cards.find((c) => String(c.id) === cardId)?.owner_user_id !== Number(id)) setCardId('');
    setSearchParams(id ? { user: id } : {}, { replace: true });
  };
  const [source, setSource] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<{ leads: Lead[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Lead | null>(null);

  // ?edit=<id> opens that lead for editing (the scanner's "Edit this lead" link).
  const editParam = searchParams.get('edit');
  useEffect(() => {
    if (!editParam || !/^\d+$/.test(editParam)) return;
    api<{ lead: Lead }>(`/api/admin/leads/${editParam}`)
      .then((d) => setEditing(d.lead))
      .catch((err) => setError(errorMessage(err)));
  }, [editParam]);
  const closeEditor = () => {
    setEditing(null);
    if (editParam) setSearchParams(userId ? { user: userId } : {}, { replace: true });
  };

  useEffect(() => {
    api<{ cards: AdminCard[] }>('/api/admin/cards')
      // Only offer cards whose leads this person can see.
      .then((d) => setCards(isManager && !manager ? d.cards.filter((c) => c.owner_user_id === user?.id) : d.cards))
      .catch(() => undefined);
  }, [isManager, manager, user?.id]);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q);
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const cardChoices = userId ? cards.filter((c) => c.owner_user_id === Number(userId)) : cards;
  const people = team.filter((m) => m.is_active || m.lead_count > 0);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (cardId) p.set('card_id', cardId);
    if (userId && manager) p.set('user_id', userId);
    if (source) p.set('source', source);
    if (query) p.set('q', query);
    return p;
  }, [cardId, userId, manager, source, query]);

  const load = useCallback(() => {
    setData(null);
    api<{ leads: Lead[]; total: number }>(`/api/admin/leads?${params}&limit=${PAGE}&offset=${offset}`)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [params, offset]);
  useEffect(load, [load]);

  const remove = async (lead: Lead) => {
    if (!confirm(`Delete the lead for ${lead.name || lead.email || 'this contact'}?`)) return;
    try {
      await api(`/api/admin/leads/${lead.id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Leads</h1>
          <p className="text-sm text-slate-500">
            {manager ? 'Everyone’s leads in your company' : isManager ? 'Your leads (your company keeps each person’s leads private)' : 'Your leads'}, from “Share Your Info” forms and scanned paper cards.
          </p>
        </div>
        <a
          href={`/api/admin/export-leads?${params}`}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Download className="size-4" /> Export CSV
        </a>
      </div>

      <div className={cx('grid gap-2', manager ? 'sm:grid-cols-2 lg:grid-cols-[1fr_200px_180px_160px]' : 'sm:grid-cols-[1fr_200px_180px]')}>
        <Filter label="Search">
          {(id) => <input id={id} className={inputClass} placeholder="Name, email, company, phone…" value={q} onChange={(e) => setQ(e.target.value)} />}
        </Filter>
        {manager && (
          <Filter label="Person">
            {(id) => (
              <select
                // Redraw once the names arrive, so a person picked by the link shows as selected.
                key={people.length}
                id={id}
                className={cx(inputClass, userId && 'ring-2 ring-slate-900')}
                value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">All people</option>
                {people.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.id === user?.id ? ' (me)' : ''} · {m.lead_count}
                  </option>
                ))}
              </select>
            )}
          </Filter>
        )}
        <Filter label="Card">
          {(id) => (
            <select
              id={id}
              className={inputClass}
              value={cardId}
              onChange={(e) => {
                setCardId(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">{userId ? 'All their cards' : 'All cards'}</option>
              {cardChoices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="none">No card</option>
            </select>
          )}
        </Filter>
        <Filter label="Source">
          {(id) => (
            <select
              id={id}
              className={inputClass}
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All sources</option>
              <option value="exchange">Info exchange</option>
              <option value="scan">Card scans</option>
            </select>
          )}
        </Filter>
      </div>

      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}
      {!data ? (
        <Spinner />
      ) : data.leads.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">No leads yet.</div>
      ) : (
        <>
          <div className="space-y-3">
            {data.leads.map((l) => (
              <div key={l.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {l.name || l.company || l.email || 'Unnamed'}
                      <span
                        className={cx(
                          'ml-2 rounded-full px-2 py-0.5 align-middle text-[11px] font-semibold',
                          l.source === 'scan' ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700',
                        )}
                      >
                        {l.source === 'scan' ? 'Card scan' : 'Info exchange'}
                      </span>
                    </p>
                    <p className="text-sm text-slate-500">{[l.title, l.company].filter(Boolean).join(' · ')}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {l.email && (
                        <a href={`mailto:${l.email}`} className="inline-flex items-center gap-1.5 text-slate-700 hover:underline">
                          <Mail className="size-3.5" /> {l.email}
                        </a>
                      )}
                      {l.phone && (
                        <a href={telHref(l.phone)} className="inline-flex items-center gap-1.5 text-slate-700 hover:underline">
                          <Phone className="size-3.5" /> {l.phone}
                        </a>
                      )}
                    </div>
                    {l.notes && <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm whitespace-pre-line text-slate-600">{l.notes}</p>}
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <p>{new Date(l.created_at.replace(' ', 'T') + 'Z').toLocaleString()}</p>
                    {manager && l.user_name && <p className="font-medium text-slate-700">{l.user_name}</p>}
                    <p>{l.card_name ? `via ${l.card_name}` : 'No card'}</p>
                    {l.webhook_status && (
                      <p className={l.webhook_status === 'sent' ? 'text-emerald-600' : 'text-red-600'} title={l.webhook_status}>
                        Webhook: {l.webhook_status === 'sent' ? 'sent' : 'failed'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setNotice('');
                      setEditing(l);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                    aria-label={`Edit ${l.name || l.company || l.email || 'lead'}`}
                  >
                    <Pencil className="size-4" /> Edit
                  </button>
                  <a
                    href={`/api/admin/leads/${l.id}/vcard`}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                  >
                    <UserPlus className="size-4" /> .vcf
                  </a>
                  <Button variant="ghost" className="px-2 py-1.5 text-red-600 hover:bg-red-50" onClick={() => remove(l)} aria-label="Delete lead">
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>
              {offset + 1}–{offset + data.leads.length} of {data.total}
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
                Previous
              </Button>
              <Button variant="secondary" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
      <EditLeadModal
        lead={editing}
        onClose={closeEditor}
        onSaved={(lead, message) => {
          closeEditor();
          setNotice(message);
          setError('');
          setData((d) => (d ? { ...d, leads: d.leads.map((x) => (x.id === lead.id ? lead : x)) } : d));
        }}
      />
    </div>
  );
}

/** A filter with a visible label above it. */
function Filter({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = `filter-${label.toLowerCase()}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-500">
        {label}
      </label>
      {children(id)}
    </div>
  );
}
