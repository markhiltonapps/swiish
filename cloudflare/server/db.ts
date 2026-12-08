import type { AdminCard, Lead, PublicCard, SocialLink, ThemeMode } from '../shared/types';

export interface CardRow {
  id: number;
  slug: string;
  name: string;
  title: string | null;
  company: string | null;
  bio: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  booking_url: string | null;
  address: string | null;
  photo: string | null;
  socials: string;
  theme_color: string;
  theme_mode: string;
  webhook_url: string | null;
  is_active: number;
  view_count: number;
  scan_count: number;
  vcard_count: number;
  lead_count?: number;
  created_at: string;
  updated_at: string;
}

function parseSocials(raw: string): SocialLink[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function photoUrl(row: Pick<CardRow, 'slug' | 'photo' | 'updated_at'>): string {
  if (!row.photo) return '';
  if (row.photo.startsWith('data:')) return `/api/photo/${row.slug}?v=${encodeURIComponent(row.updated_at)}`;
  return row.photo;
}

export function toPublicCard(row: CardRow): PublicCard {
  return {
    slug: row.slug,
    name: row.name,
    title: row.title ?? '',
    company: row.company ?? '',
    bio: row.bio ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    website: row.website ?? '',
    booking_url: row.booking_url ?? '',
    address: row.address ?? '',
    photo_url: photoUrl(row),
    socials: parseSocials(row.socials),
    theme_color: row.theme_color,
    theme_mode: (row.theme_mode === 'dark' ? 'dark' : 'light') as ThemeMode,
  };
}

export function toAdminCard(row: CardRow): AdminCard {
  return {
    ...toPublicCard(row),
    id: row.id,
    photo: row.photo ?? '',
    webhook_url: row.webhook_url ?? '',
    is_active: row.is_active === 1,
    view_count: row.view_count,
    scan_count: row.scan_count,
    vcard_count: row.vcard_count,
    lead_count: row.lead_count ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export const CARD_LIST_SQL = `SELECT c.*, (SELECT COUNT(*) FROM leads l WHERE l.card_id = c.id) AS lead_count FROM cards c`;

export async function getActiveCardBySlug(db: D1Database, slug: string): Promise<CardRow | null> {
  return db.prepare('SELECT * FROM cards WHERE slug = ? AND is_active = 1').bind(slug.toLowerCase()).first<CardRow>();
}

export interface StatDelta {
  views?: number;
  scans?: number;
  vcards?: number;
  leads?: number;
}

/** Increments the lifetime counters on the card and today's row in daily_stats. */
export async function bumpStats(db: D1Database, cardId: number, d: StatDelta): Promise<void> {
  const views = d.views ?? 0;
  const scans = d.scans ?? 0;
  const vcards = d.vcards ?? 0;
  const leads = d.leads ?? 0;
  const day = new Date().toISOString().slice(0, 10);
  const stmts = [
    db
      .prepare(
        `INSERT INTO daily_stats (card_id, day, views, scans, vcards, leads) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (card_id, day) DO UPDATE SET
           views = views + excluded.views, scans = scans + excluded.scans,
           vcards = vcards + excluded.vcards, leads = leads + excluded.leads`,
      )
      .bind(cardId, day, views, scans, vcards, leads),
  ];
  if (views || scans || vcards) {
    stmts.push(
      db
        .prepare('UPDATE cards SET view_count = view_count + ?, scan_count = scan_count + ?, vcard_count = vcard_count + ? WHERE id = ?')
        .bind(views, scans, vcards, cardId),
    );
  }
  await db.batch(stmts);
}

export interface LeadRow extends Omit<Lead, 'card_name' | 'card_slug'> {
  card_name: string | null;
  card_slug: string | null;
  ip_hash?: string | null;
}

export const LEAD_SELECT = `SELECT l.id, l.card_id, l.source, l.name, l.title, l.company, l.phone, l.email, l.website,
  l.address, l.notes, l.webhook_status, l.created_at, c.name AS card_name, c.slug AS card_slug
  FROM leads l LEFT JOIN cards c ON c.id = l.card_id`;

export function toLead(row: LeadRow): Lead {
  return {
    id: row.id,
    card_id: row.card_id,
    card_name: row.card_name,
    card_slug: row.card_slug,
    source: row.source,
    name: row.name ?? '',
    title: row.title ?? '',
    company: row.company ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    website: row.website ?? '',
    address: row.address ?? '',
    notes: row.notes ?? '',
    webhook_status: row.webhook_status,
    created_at: row.created_at,
  };
}

export async function getSetting(db: D1Database, key: string): Promise<string> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string | null }>();
  return row?.value ?? '';
}

export async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(key, value)
    .run();
}
