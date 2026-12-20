import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import type { PublicCard } from '../../shared/types';
import { readableTextColor } from '../../shared/util';
import CardView from '../components/CardView';
import ExchangeModal from '../components/ExchangeModal';
import { FullPageSpinner } from '../components/ui';
import { api } from '../lib/api';
import { bookingTarget, trackBooking } from '../lib/booking';
import NotFound from './NotFound';

const QrModal = lazy(() => import('../components/QrModal'));
const HologramCard = lazy(() => import('../components/HologramCard'));
const BookingSheet = lazy(() => import('../components/BookingSheet'));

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
  const [bookingUrl, setBookingUrl] = useState<string | null>(null);
  // "View card" in the app adds ?from=app: show a way back, and don't count the owner's own look as a view.
  const [fromApp] = useState(() => new URLSearchParams(window.location.search).get('from') === 'app');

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
    if (src || params.has('from')) {
      params.delete('src');
      params.delete('from');
      const qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }
    const key = `viewed:${card.slug}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    if (fromApp) return;
    fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: card.slug, src }),
      keepalive: true,
    }).catch(() => undefined);
  }, [card, fromApp]);

  const closeBooking = useCallback(() => setBookingUrl(null), []);

  if (card === undefined) return <FullPageSpinner />;
  if (card === null) return <NotFound message="This card doesn't exist or has been turned off." />;

  // Show the owner's booking page over the card when the service allows it, else in a new tab.
  const onBook = () => {
    if (!card.booking_url) return;
    if (!fromApp) trackBooking(card.slug);
    const { embedUrl } = bookingTarget(card.booking_url);
    if (embedUrl) setBookingUrl(embedUrl);
    else window.open(card.booking_url, '_blank', 'noopener');
  };

  return (
    <>
      {fromApp && (
        <Link
          to="/app"
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-30 flex items-center gap-1 rounded-full bg-white/95 py-2 pr-4 pl-2.5 text-sm font-semibold text-slate-900 shadow-lg ring-1 ring-black/10 backdrop-blur"
        >
          <ChevronLeft className="size-4" /> Back to app
        </Link>
      )}
      {card.card_style === 'hologram' ? (
        <Suspense fallback={<div className="min-h-full bg-[#05070a]" />}>
          <HologramCard card={card} track={!fromApp} onShareInfo={() => setShareOpen(true)} onShowQr={() => setQrOpen(true)} onBook={onBook} />
        </Suspense>
      ) : (
        <CardView card={card} onShareInfo={() => setShareOpen(true)} onShowQr={() => setQrOpen(true)} onBook={onBook} />
      )}
      <ExchangeModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        slug={card.slug}
        ownerName={card.name}
        brand={card.theme_color}
        onBrand={readableTextColor(card.theme_color)}
      />
      {bookingUrl && card.booking_url && (
        <Suspense fallback={null}>
          <BookingSheet url={bookingUrl} pageUrl={card.booking_url} name={card.name} onClose={closeBooking} />
        </Suspense>
      )}
      {qrOpen && (
        <Suspense fallback={null}>
          <QrModal open={qrOpen} onClose={() => setQrOpen(false)} slug={card.slug} name={card.name} dark={card.theme_mode === 'dark'} />
        </Suspense>
      )}
    </>
  );
}
