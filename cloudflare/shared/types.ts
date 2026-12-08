// Types shared by the React app (src/) and the Pages Functions (functions/, server/).

export type ThemeMode = 'light' | 'dark';
export type Role = 'admin' | 'scanner';
export type LeadSource = 'exchange' | 'scan';

export interface SocialLink {
  type: string; // one of SOCIAL_TYPES keys
  url: string;
}

/** What visitors of /c/:slug receive. Never contains webhook URLs or analytics. */
export interface PublicCard {
  slug: string;
  name: string;
  title: string;
  company: string;
  bio: string;
  phone: string;
  email: string;
  website: string;
  booking_url: string;
  address: string;
  photo_url: string;
  socials: SocialLink[];
  theme_color: string;
  theme_mode: ThemeMode;
}

/** Editable card fields (admin create/update payload). */
export interface CardInput {
  slug: string;
  name: string;
  title: string;
  company: string;
  bio: string;
  phone: string;
  email: string;
  website: string;
  booking_url: string;
  address: string;
  photo: string; // data: URL, https URL or ''
  socials: SocialLink[];
  theme_color: string;
  theme_mode: ThemeMode;
  webhook_url: string;
  is_active: boolean;
}

export interface AdminCard extends CardInput {
  id: number;
  photo_url: string;
  view_count: number;
  scan_count: number;
  vcard_count: number;
  lead_count: number;
  created_at: string;
  updated_at: string;
}

/** Contact details captured from the exchange form or extracted by OCR. */
export interface ContactInfo {
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  notes: string;
}

export interface Lead extends ContactInfo {
  id: number;
  card_id: number | null;
  card_name: string | null;
  card_slug: string | null;
  source: LeadSource;
  webhook_status: string | null;
  created_at: string;
}

export interface DailyStat {
  day: string;
  views: number;
  scans: number;
  vcards: number;
  leads: number;
}

export interface Settings {
  default_webhook_url: string;
  ocr_provider: 'gemini' | 'openai' | null;
  scan_pin_enabled: boolean;
  app_name: string;
}

export const EMPTY_CONTACT: ContactInfo = {
  name: '',
  title: '',
  company: '',
  phone: '',
  email: '',
  website: '',
  address: '',
  notes: '',
};
