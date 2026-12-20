import { notBlocked } from './accounts';
import { proSql } from './billing';
import type { AdminCard, CardStyle, Lead, PublicCard, SocialLink, ThemeMode } from '../shared/types';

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
  banner_color: string | null;
  cover: string | null;
  card_style: string | null;
  holo_color: string | null;
  holo_photo: string | null;
  pitch_text: string | null;
  pitch_seconds: number | null;
  pitch_audio_at: string | null;
  pitch_plays: number | null;
  pitch_completes: number | null;
  booking_opens: number | null;
  account_id: number | null;
  owner_user_id: number | null;
  owner_name?: string | null;
  /** From getActiveCardBySlug: 0 when the card's company is on the Free plan. */
  account_pro?: number | null;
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

export function coverUrl(row: Pick<CardRow, 'slug' | 'cover' | 'updated_at'>): string {
  if (!row.cover) return '';
  if (row.cover.startsWith('data:')) return `/api/cover/${row.slug}?v=${encodeURIComponent(row.updated_at)}`;
  return row.cover;
}

export function holoPhotoUrl(row: Pick<CardRow, 'slug' | 'holo_photo' | 'updated_at'>): string {
  if (!row.holo_photo) return '';
  return `/api/holo/${row.slug}?v=${encodeURIComponent(row.updated_at)}`;
}

export function pitchAudioUrl(row: Pick<CardRow, 'slug' | 'pitch_audio_at'>): string {
  if (!row.pitch_audio_at) return '';
  return `/api/pitch/${row.slug}?v=${encodeURIComponent(row.pitch_audio_at)}`;
}

export function cardStyle(value: unknown): CardStyle {
  return value === 'hologram' ? 'hologram' : 'classic';
}

/** Public view of a card. On the Free plan Pro extras (booking, hologram, voice pitch) are left off. */
export function toPublicCard(row: CardRow): PublicCard {
  const free = row.account_pro === 0;
  return {
    slug: row.slug,
    name: row.name,
    title: row.title ?? '',
    company: row.company ?? '',
    bio: row.bio ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    website: row.website ?? '',
    booking_url: free ? '' : (row.booking_url ?? ''),
    address: row.address ?? '',
    photo_url: photoUrl(row),
    socials: parseSocials(row.socials),
    theme_color: row.theme_color,
    theme_mode: (row.theme_mode === 'dark' ? 'dark' : 'light') as ThemeMode,
    banner_color: row.banner_color ?? '',
    cover_url: coverUrl(row),
    card_style: free ? 'classic' : cardStyle(row.card_style),
    holo_color: row.holo_color ?? '',
    holo_photo_url: holoPhotoUrl(row),
    pitch_text: row.pitch_text ?? '',
    pitch_audio_url: free ? '' : pitchAudioUrl(row),
    pitch_seconds: row.pitch_seconds ?? 0,
  };
}

export function toAdminCard(row: CardRow): AdminCard {
  return {
    ...toPublicCard(row),
    id: row.id,
    owner_user_id: row.owner_user_id,
    owner_name: row.owner_name ?? null,
    photo: row.photo ?? '',
    cover: row.cover ?? '',
    holo_photo: row.holo_photo ?? '',
    pitch_plays: row.pitch_plays ?? 0,
    pitch_completes: row.pitch_completes ?? 0,
    booking_opens: row.booking_opens ?? 0,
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

export const CARD_LIST_SQL = `SELECT c.*, u.name AS owner_name,
  (SELECT COUNT(*) FROM leads l WHERE l.card_id = c.id) AS lead_count
  FROM cards c LEFT JOIN users u ON u.id = c.owner_user_id`;

/** One card with its owner name and lead count, limited to a scope clause from cardScope(). */
export async function loadCard(db: D1Database, id: number, scope: { sql: string; binds: number[] }): Promise<CardRow | null> {
  return db.prepare(`${CARD_LIST_SQL} WHERE c.id = ? AND ${scope.sql}`).bind(id, ...scope.binds).first<CardRow>();
}

/** An active card by its link, with account_pro (cards from before accounts existed count as Pro). */
export async function getActiveCardBySlug(db: D1Database, slug: string): Promise<CardRow | null> {
  return db
    .prepare(
      `SELECT c.*, CASE WHEN a.id IS NULL THEN 1 WHEN ${proSql('a')} THEN 1 ELSE 0 END AS account_pro
       FROM cards c LEFT JOIN accounts a ON a.id = c.account_id WHERE c.slug = ? AND c.is_active = 1 AND ${notBlocked('c')}`,
    )
    .bind(slug.toLowerCase())
    .first<CardRow>();
}

export interface StatDelta {
  views?: number;
  scans?: number;
  vcards?: number;
  leads?: number;
  pitchPlays?: number;
  pitchCompletes?: number;
  bookingOpens?: number;
}

/** Increments the lifetime counters on the card and today's row in daily_stats. */
export async function bumpStats(db: D1Database, cardId: number, d: StatDelta): Promise<void> {
  const views = d.views ?? 0;
  const scans = d.scans ?? 0;
  const vcards = d.vcards ?? 0;
  const leads = d.leads ?? 0;
  const plays = d.pitchPlays ?? 0;
  const completes = d.pitchCompletes ?? 0;
  const bookings = d.bookingOpens ?? 0;
  const day = new Date().toISOString().slice(0, 10);
  const stmts = [
    db
      .prepare(
        `INSERT INTO daily_stats (card_id, day, views, scans, vcards, leads, pitch_plays, pitch_completes, booking_opens)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (card_id, day) DO UPDATE SET
           views = views + excluded.views, scans = scans + excluded.scans,
           vcards = vcards + excluded.vcards, leads = leads + excluded.leads,
           pitch_plays = pitch_plays + excluded.pitch_plays, pitch_completes = pitch_completes + excluded.pitch_completes,
           booking_opens = booking_opens + excluded.booking_opens`,
      )
      .bind(cardId, day, views, scans, vcards, leads, plays, completes, bookings),
  ];
  if (views || scans || vcards || plays || completes || bookings) {
    stmts.push(
      db
        .prepare(
          `UPDATE cards SET view_count = view_count + ?, scan_count = scan_count + ?, vcard_count = vcard_count + ?,
             pitch_plays = pitch_plays + ?, pitch_completes = pitch_completes + ?, booking_opens = booking_opens + ? WHERE id = ?`,
        )
        .bind(views, scans, vcards, plays, completes, bookings, cardId),
    );
  }
  await db.batch(stmts);
}

export interface LeadRow extends Lead {
  ip_hash?: string | null;
}

export const LEAD_SELECT = `SELECT l.id, l.card_id, l.user_id, l.source, l.name, l.title, l.company, l.phone, l.email, l.website,
  l.address, l.notes, l.webhook_status, l.created_at, c.name AS card_name, c.slug AS card_slug, u.name AS user_name
  FROM leads l LEFT JOIN cards c ON c.id = l.card_id LEFT JOIN users u ON u.id = l.user_id`;

export function toLead(row: LeadRow): Lead {
  return {
    id: row.id,
    card_id: row.card_id,
    card_name: row.card_name,
    card_slug: row.card_slug,
    user_id: row.user_id,
    user_name: row.user_name,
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
