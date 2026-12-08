// vCard 3.0 builder (RFC 2426). Used by the server (/api/vcard/:slug) and the scanner.
import { SOCIAL_TYPES } from './social';
import { splitName } from './util';

export interface VCardData {
  name: string;
  title?: string;
  company?: string;
  phone?: string;
  email?: string;
  website?: string;
  bookingUrl?: string;
  cardUrl?: string;
  address?: string;
  notes?: string;
  socials?: { type: string; url: string }[];
  /** Raw base64 image data (no data: prefix) and its type. */
  photo?: { base64: string; type: 'JPEG' | 'PNG' | 'GIF' };
}

/** Escapes a text value per RFC 2426 §4 (backslash, comma, semicolon, newline). */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

const encoder = new TextEncoder();

/** Folds a content line at 75 octets, never splitting a UTF-8 character. */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const len = encoder.encode(ch).length;
    if (bytes + len > limit) {
      out.push(current);
      current = '';
      bytes = 0;
      limit = 74; // continuation lines start with a space
    }
    current += ch;
    bytes += len;
  }
  if (current) out.push(current);
  return out.join('\r\n ');
}

export function buildVCard(d: VCardData): string {
  const lines: string[] = ['BEGIN:VCARD', 'VERSION:3.0'];
  const fullName = d.name.trim() || d.company?.trim() || 'Contact';
  const { first, last } = splitName(d.name.trim());
  lines.push(`N:${escapeText(last)};${escapeText(first)};;;`);
  lines.push(`FN:${escapeText(fullName)}`);
  if (d.company) lines.push(`ORG:${escapeText(d.company)}`);
  if (d.title) lines.push(`TITLE:${escapeText(d.title)}`);
  if (d.phone) lines.push(`TEL;TYPE=CELL,VOICE:${escapeText(d.phone)}`);
  if (d.email) lines.push(`EMAIL;TYPE=INTERNET,WORK:${escapeText(d.email)}`);
  if (d.website) lines.push(`URL;TYPE=WORK:${d.website}`);
  let item = 0;
  const labeledUrl = (url: string, label: string) => {
    item += 1;
    lines.push(`item${item}.URL:${url}`);
    lines.push(`item${item}.X-ABLabel:${escapeText(label)}`);
  };
  if (d.bookingUrl) labeledUrl(d.bookingUrl, 'Book a meeting');
  if (d.cardUrl) labeledUrl(d.cardUrl, 'Digital card');
  for (const s of d.socials ?? []) {
    const label = SOCIAL_TYPES[s.type]?.label ?? 'Link';
    // X-SOCIALPROFILE is understood by iOS/macOS Contacts; the labeled URL works everywhere.
    if (s.type !== 'link') lines.push(`X-SOCIALPROFILE;TYPE=${s.type}:${s.url}`);
    labeledUrl(s.url, label);
  }
  if (d.address) lines.push(`ADR;TYPE=WORK:;;${escapeText(d.address)};;;;`);
  if (d.notes) lines.push(`NOTE:${escapeText(d.notes)}`);
  if (d.photo) lines.push(`PHOTO;ENCODING=b;TYPE=${d.photo.type}:${d.photo.base64}`);
  lines.push(`REV:${new Date().toISOString().replace(/\.\d{3}/, '')}`);
  lines.push('END:VCARD');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function vcardFilename(name: string): string {
  const base = name.trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || 'contact';
  return `${base}.vcf`;
}
