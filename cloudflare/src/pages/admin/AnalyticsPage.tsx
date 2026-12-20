import { useEffect, useState } from 'react';
import type { AdminCard, DailyStat } from '../../../shared/types';
import { UpgradeCard, usePro } from '../../components/Pro';
import { Alert, Spinner, cx, inputClass } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';

interface Analytics {
  daily: DailyStat[];
  totals: Omit<DailyStat, 'day'>;
}

const METRICS: { key: keyof Omit<DailyStat, 'day'>; label: string }[] = [
  { key: 'views', label: 'Card views' },
  { key: 'scans', label: 'QR scans' },
  { key: 'vcards', label: 'Contact saves' },
  { key: 'leads', label: 'Leads' },
  { key: 'pitch_plays', label: 'Pitch plays' },
  { key: 'pitch_completes', label: 'Heard to the end' },
  { key: 'booking_opens', label: 'Booking opens' },
];

export default function AnalyticsPage() {
  const pro = usePro();
  if (!pro)
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <h1 className="text-2xl font-bold">Analytics</h1>
        <UpgradeCard title="See who’s looking at your card">
          Daily card views, QR scans, contact saves, leads, pitch plays and meetings booked, for each card or your whole team. Lifetime totals
          still show on your Cards page.
        </UpgradeCard>
      </div>
    );
  return <Analytics />;
}

function Analytics() {
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [cardId, setCardId] = useState('');
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ cards: AdminCard[] }>('/api/admin/cards')
      .then((d) => setCards(d.cards))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setData(null);
    api<Analytics>(`/api/admin/analytics?days=${days}${cardId ? `&card_id=${cardId}` : ''}`)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [cardId, days]);

  const active = data?.daily.filter((d) => METRICS.some((m) => d[m.key])).reverse() ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Analytics</h1>
          <p className="text-sm text-slate-500">Daily activity (UTC). Views are counted once per visitor session.</p>
        </div>
        <div className="flex gap-2">
          <select className={cx(inputClass, 'w-44')} value={cardId} onChange={(e) => setCardId(e.target.value)} aria-label="Card">
            <option value="">All cards</option>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className={cx(inputClass, 'w-32')} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={365}>12 months</option>
          </select>
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      {!data ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="px-4 py-3 font-medium">Day</th>
                {METRICS.map((m) => (
                  <th key={m.key} className="px-4 py-3 text-right font-medium">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold">
                <td className="px-4 py-3">Total ({days} days)</td>
                {METRICS.map((m) => (
                  <td key={m.key} className="px-4 py-3 text-right">
                    {data.totals[m.key]}
                  </td>
                ))}
              </tr>
              {active.length === 0 && (
                <tr>
                  <td colSpan={METRICS.length + 1} className="px-4 py-8 text-center text-slate-500">
                    No activity in this period yet.
                  </td>
                </tr>
              )}
              {active.map((d) => (
                <tr key={d.day} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-2.5">{d.day}</td>
                  {METRICS.map((m) => (
                    <td key={m.key} className={cx('px-4 py-2.5 text-right', !d[m.key] && 'text-slate-300')}>
                      {d[m.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
