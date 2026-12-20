import { isBannerPreset } from '../shared/banners';
import type { CardInput, ContactInfo, SocialLink, ThemeMode } from '../shared/types';
import { MAX_SOCIAL_LABEL, SOCIAL_TYPES, normalizeSocialUrl, normalizeUrl } from '../shared/social';
import { SLUG_RE } from '../shared/util';
import { HttpError } from './http';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PHOTO_CHARS = 900_000; // ~650 KB image; the admin UI resizes to ~40 KB
export const MAX_PITCH_CHARS = 1500;

export function str(value: unknown, max: number): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u0000/g, '').trim().slice(0, max);
}

function multiline(value: unknown, max: number): string {
  return str(value, max).replace(/\r\n?/g, '\n');
}

function email(value: unknown, field = 'Email'): string {
  const v = str(value, 254);
  if (v && !EMAIL_RE.test(v)) throw new HttpError(400, `${field} doesn't look like a valid email address`);
  return v;
}

function url(value: unknown, field: string): string {
  const raw = str(value, 2000);
  if (!raw) return '';
  const v = normalizeUrl(raw);
  if (!v) throw new HttpError(400, `${field} must be a valid web address`);
  return v;
}

function phone(value: unknown): string {
  return str(value, 40).replace(/[^\d+()\-.\s#*x]/gi, '');
}

export function sanitizeContact(body: Record<string, unknown>, { strict = true } = {}): ContactInfo {
  const safeEmail = (v: unknown) => {
    try {
      return email(v);
    } catch (e) {
      if (strict) throw e;
      return '';
    }
  };
  const safeUrl = (v: unknown) => {
    try {
      return url(v, 'Website');
    } catch (e) {
      if (strict) throw e;
      return '';
    }
  };
  return {
    name: str(body.name, 120),
    title: str(body.title, 120),
    company: str(body.company, 120),
    phone: phone(body.phone),
    email: safeEmail(body.email),
    website: safeUrl(body.website),
    address: multiline(body.address, 300),
    notes: multiline(body.notes, 2000),
  };
}

function image(value: unknown, field = 'Photo'): string {
  const v = str(value, MAX_PHOTO_CHARS + 100);
  if (!v) return '';
  if (v.startsWith('data:')) {
    if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) throw new HttpError(400, `${field} must be a JPEG, PNG, WebP or GIF image`);
    if (v.length > MAX_PHOTO_CHARS) throw new HttpError(400, `${field} is too large`);
    return v;
  }
  const u = normalizeUrl(v);
  if (!u.startsWith('https://')) throw new HttpError(400, `${field} URL must start with https://`);
  return u;
}

/** The hologram's cut-out portrait: an uploaded image only (it must keep its transparency). */
function cutout(value: unknown): string {
  const v = image(value, 'Hologram portrait');
  if (v && !v.startsWith('data:image/png') && !v.startsWith('data:image/webp')) throw new HttpError(400, 'Hologram portrait must be a PNG or WebP image');
  return v;
}

function hexColor(value: unknown, fallback: string): string {
  const c = str(value, 7).toLowerCase();
  return /^#[0-9a-f]{6}$/.test(c) ? c : fallback;
}

function socials(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];
  const out: SocialLink[] = [];
  for (const item of value.slice(0, 15)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const type = str(rec.type, 20);
    if (!(type in SOCIAL_TYPES)) continue;
    const u = normalizeSocialUrl(type, str(rec.url, 500));
    const label = str(rec.label, MAX_SOCIAL_LABEL);
    if (u) out.push(label ? { type, url: u, label } : { type, url: u });
  }
  return out;
}

export function sanitizeCard(body: Record<string, unknown>): CardInput {
  const slug = str(body.slug, 64).toLowerCase();
  if (!SLUG_RE.test(slug)) throw new HttpError(400, 'Link name (slug) may only contain lowercase letters, numbers and dashes');
  const name = str(body.name, 120);
  if (!name) throw new HttpError(400, 'Name is required');
  const mode: ThemeMode = body.theme_mode === 'dark' ? 'dark' : 'light';
  return {
    slug,
    name,
    title: str(body.title, 120),
    company: str(body.company, 120),
    bio: multiline(body.bio, 2000),
    phone: phone(body.phone),
    email: email(body.email),
    website: url(body.website, 'Website'),
    booking_url: url(body.booking_url, 'Booking link'),
    address: multiline(body.address, 300),
    photo: image(body.photo, 'Photo'),
    socials: socials(body.socials),
    theme_color: hexColor(body.theme_color, '#2563eb'),
    theme_mode: mode,
    banner_color: hexColor(body.banner_color, ''),
    cover: typeof body.cover === 'string' && isBannerPreset(body.cover) ? body.cover : image(body.cover, 'Banner image'),
    webhook_url: url(body.webhook_url, 'Webhook URL'),
    is_active: body.is_active === undefined ? true : Boolean(body.is_active),
    card_style: body.card_style === 'hologram' ? 'hologram' : 'classic',
    holo_color: hexColor(body.holo_color, ''),
    holo_photo: cutout(body.holo_photo),
    pitch_text: multiline(body.pitch_text, MAX_PITCH_CHARS),
  };
}

/** A required email address for a login (lower-cased). */
export function loginEmail(value: unknown): string {
  const v = email(value).toLowerCase();
  if (!v) throw new HttpError(400, 'Email is required');
  return v;
}

export function personName(value: unknown, field = 'Name'): string {
  const v = str(value, 120);
  if (!v) throw new HttpError(400, `${field} is required`);
  return v;
}

export function webhookUrl(value: unknown): string {
  return url(value, 'Webhook URL');
}
