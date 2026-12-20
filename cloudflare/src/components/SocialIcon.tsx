import { AtSign, CalendarDays, Globe, Link as LinkIcon, MessageCircle, Send } from 'lucide-react';

/** Simple outline marks for the networks a card can link to (the icon set has no brand logos). */
const PATHS: Record<string, string> = {
  linkedin: 'M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2zM4 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  instagram: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zM16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37zM17.5 6.5h.01',
  facebook: 'M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z',
  x: 'M4 4l16 16M20 4L4 20',
  youtube:
    'M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33zM9.75 15.02l5.75-3.27-5.75-3.27z',
  tiktok: 'M16 3c0 2.5 2 4.5 4.5 4.5M16 3h-3.5v12.5a3 3 0 1 1-3-3',
  github:
    'M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22',
};

export default function SocialIcon({ type, className = 'size-5' }: { type: string; className?: string }) {
  const d = PATHS[type];
  if (d) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d={d} />
      </svg>
    );
  }
  if (type === 'whatsapp') return <MessageCircle className={className} aria-hidden="true" />;
  if (type === 'telegram') return <Send className={className} aria-hidden="true" />;
  if (type === 'threads') return <AtSign className={className} aria-hidden="true" />;
  if (type === 'calendly' || type === 'booking') return <CalendarDays className={className} aria-hidden="true" />;
  if (type === 'website') return <Globe className={className} aria-hidden="true" />;
  return <LinkIcon className={className} aria-hidden="true" />;
}
