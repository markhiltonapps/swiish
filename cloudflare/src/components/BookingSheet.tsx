import { useEffect, useRef, useState } from 'react';
import { ExternalLink, LoaderCircle, X } from 'lucide-react';

/** The owner's booking page, shown in a sheet over the card so visitors never leave it. */
export default function BookingSheet({ url, pageUrl, name, onClose }: { url: string; pageUrl: string; name: string; onClose: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const first = name.split(' ')[0] || name;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={`Book a meeting with ${first}`}>
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="animate-sheet relative flex h-[92svh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white text-slate-900 shadow-2xl sm:h-[85vh] sm:rounded-3xl">
        <div className="flex items-center gap-2 border-b border-slate-200 py-2 pr-2 pl-5">
          <h2 className="flex-1 truncate font-semibold">Book a meeting with {first}</h2>
          <a
            href={pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <ExternalLink className="size-3.5" /> New tab
          </a>
          <button ref={closeBtn} type="button" onClick={onClose} className="rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="relative flex-1">
          {!loaded && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <LoaderCircle className="size-6 animate-spin" />
              Loading the calendar…
            </div>
          )}
          <iframe
            src={url}
            title={`${first}'s booking calendar`}
            onLoad={() => setLoaded(true)}
            className="absolute inset-0 h-full w-full border-0"
            allow="payment; clipboard-write"
          />
        </div>
      </div>
    </div>
  );
}
