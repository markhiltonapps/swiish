import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Share2 } from 'lucide-react';
import { cx } from './ui';

export type QrTarget = 'card' | 'vcf';

interface Props {
  slug: string;
  name: string;
  dark?: boolean;
  /** Full-screen layout used by the installed app's "My QR" screen. */
  large?: boolean;
}

/** QR code for a card, with the card-link / .vcf toggle and copy / share / PNG actions. */
export default function QrPanel({ slug, name, dark, large }: Props) {
  const [target, setTarget] = useState<QrTarget>('card');
  const [svg, setSvg] = useState('');
  const [copied, setCopied] = useState(false);
  const origin = window.location.origin;
  const url = target === 'card' ? `${origin}/c/${slug}?src=qr` : `${origin}/api/vcard/${slug}?src=qr`;
  // The link people copy/share by hand shouldn't be counted as a QR scan.
  const shareUrl = target === 'card' ? `${origin}/c/${slug}` : `${origin}/api/vcard/${slug}`;

  useEffect(() => {
    QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0f172a', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [url]);

  const copy = async () => {
    await navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const share = async () => {
    try {
      await navigator.share({ title: name, url: shareUrl });
    } catch {
      /* cancelled */
    }
  };

  const downloadPng = async () => {
    const dataUrl = await QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: 'M' });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${slug}-${target === 'card' ? 'card' : 'contact'}-qr.png`;
    a.click();
  };

  const tab = (t: QrTarget, label: string) => (
    <button
      type="button"
      onClick={() => setTarget(t)}
      className={cx(
        'flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition',
        target === t ? (dark ? 'bg-white text-slate-900' : 'bg-slate-900 text-white') : dark ? 'text-slate-300' : 'text-slate-600',
      )}
    >
      {label}
    </button>
  );

  const action = cx(
    'flex flex-col items-center gap-1 rounded-xl px-2 py-3 text-xs font-medium ring-1 transition active:scale-[0.97]',
    dark ? 'ring-white/15 hover:bg-white/5' : 'ring-slate-200 hover:bg-slate-50',
  );

  return (
    <div>
      <div className={cx('flex gap-1 rounded-xl p-1', dark ? 'bg-white/10' : 'bg-slate-100')}>
        {tab('card', 'Open card')}
        {tab('vcf', 'Save contact (.vcf)')}
      </div>
      <div
        className={cx(
          'mx-auto mt-5 w-full rounded-2xl bg-white p-3 shadow-inner ring-1 ring-slate-200',
          large ? 'max-w-[min(88vw,420px)]' : 'max-w-[300px]',
        )}
      >
        {svg ? <div className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="aspect-square" />}
      </div>
      <p className={cx('mt-3 text-center text-sm', dark ? 'text-slate-400' : 'text-slate-500')}>
        {target === 'card' ? 'Scan to open my digital card' : 'Scan to save my contact straight to your phone'}
      </p>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <button type="button" onClick={copy} className={action}>
          {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <button type="button" onClick={share} disabled={!('share' in navigator)} className={cx(action, 'disabled:opacity-40')}>
          <Share2 className="size-5" /> Share
        </button>
        <button type="button" onClick={downloadPng} className={action}>
          <Download className="size-5" /> PNG
        </button>
      </div>
    </div>
  );
}
