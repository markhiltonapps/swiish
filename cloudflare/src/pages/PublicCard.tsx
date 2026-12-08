import { Suspense, lazy, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { PublicCard } from '../../shared/types';
import { readableTextColor } from '../../shared/util';
import CardView from '../components/CardView';
import ExchangeModal from '../components/ExchangeModal';
import { FullPageSpinner } from '../components/ui';
import { api } from '../lib/api';
import NotFound from './NotFound';

const QrModal = lazy(() => import('../components/QrModal'));

declare global {
  interface Window {
    __CARD__?: PublicCard;
  }
}

export default function PublicCardPage() {
  const { slug = '' } = useParams();
  const inlined = window.__CARD__?.slug === slug.toLowerCase() ? window.__CARD__ : undefined;
  const [card, setCard] = useState<PublicCard | null | undefined>(inlined);
  const [qrOpen, setQrOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (inlined) return;
    api<PublicCard>(`/api/cards/${encodeURIComponent(slug)}`)
      .then(setCard)
      .catch(() => setCard(null));
  }, [slug, inlined]);

  // Count one view per browser session; QR codes carry ?src=qr so scans are counted separately.
  useEffect(() => {
    if (!card) return;
    document.title = card.name;
    const params = new URLSearchParams(window.location.search);
    const src = params.get('src');
    if (src) {
      params.delete('src');
      const qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }
    const key = `viewed:${card.slug}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: card.slug, src }),
      keepalive: true,
    }).catch(() => undefined);
  }, [card]);

  if (card === undefined) return <FullPageSpinner />;
  if (card === null) return <NotFound message="This card doesn't exist or has been turned off." />;

  return (
    <>
      <CardView card={card} onShareInfo={() => setShareOpen(true)} onShowQr={() => setQrOpen(true)} />
      <ExchangeModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        slug={card.slug}
        ownerName={card.name}
        brand={card.theme_color}
        onBrand={readableTextColor(card.theme_color)}
      />
      {qrOpen && (
        <Suspense fallback={null}>
          <QrModal open={qrOpen} onClose={() => setQrOpen(false)} slug={card.slug} name={card.name} dark={card.theme_mode === 'dark'} />
        </Suspense>
      )}
    </>
  );
}
