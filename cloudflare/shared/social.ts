// Supported social link types and helpers to turn handles into URLs.

export interface SocialType {
  label: string;
  /** Base URL used when the user enters a bare handle instead of a URL. */
  base?: string;
}

export const SOCIAL_TYPES: Record<string, SocialType> = {
  linkedin: { label: 'LinkedIn', base: 'https://www.linkedin.com/in/' },
  x: { label: 'X', base: 'https://x.com/' },
  instagram: { label: 'Instagram', base: 'https://instagram.com/' },
  facebook: { label: 'Facebook', base: 'https://facebook.com/' },
  tiktok: { label: 'TikTok', base: 'https://www.tiktok.com/@' },
  youtube: { label: 'YouTube', base: 'https://youtube.com/@' },
  threads: { label: 'Threads', base: 'https://www.threads.net/@' },
  github: { label: 'GitHub', base: 'https://github.com/' },
  whatsapp: { label: 'WhatsApp', base: 'https://wa.me/' },
  telegram: { label: 'Telegram', base: 'https://t.me/' },
  calendly: { label: 'Calendly', base: 'https://calendly.com/' },
  link: { label: 'Link' },
};

export const MAX_SOCIAL_LABEL = 40;

/** The text shown on a link button and in saved contacts. */
export function socialLabel(s: { type: string; url: string; label?: string }): string {
  const custom = s.label?.trim();
  if (custom) return custom;
  if (s.type === 'link' || !SOCIAL_TYPES[s.type]) {
    try {
      return new URL(s.url).hostname.replace(/^www\./, '');
    } catch {
      return 'Link';
    }
  }
  return SOCIAL_TYPES[s.type].label;
}

/** Accepts "https://…", "example.com/x" or "@handle" and returns an absolute URL ('' if invalid). */
export function normalizeSocialUrl(type: string, value: string): string {
  const v = value.trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return safeHttpUrl(v);
  const meta = SOCIAL_TYPES[type];
  if (type === 'whatsapp') {
    const digits = v.replace(/[^\d]/g, '');
    if (digits.length >= 6) return `https://wa.me/${digits}`;
  }
  if (meta?.base && /^@?[\w.\-]+$/.test(v)) {
    return meta.base + v.replace(/^@/, '');
  }
  return safeHttpUrl('https://' + v.replace(/^\/+/, ''));
}

/** Adds https:// when missing; returns '' for anything that isn't an http(s) URL. */
export function normalizeUrl(value: string): string {
  const v = value.trim();
  if (!v) return '';
  return safeHttpUrl(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v);
}

function safeHttpUrl(v: string): string {
  try {
    const u = new URL(v);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return '';
    return u.toString();
  } catch {
    return '';
  }
}
