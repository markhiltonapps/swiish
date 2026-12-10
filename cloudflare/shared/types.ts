// Types shared by the React app (src/) and the Pages Functions (functions/, server/).

export type ThemeMode = 'light' | 'dark';
/** owner: runs the account; admin: manages people, sees everyone's contacts; member: only their own. */
export type Role = 'owner' | 'admin' | 'member';
export type LeadSource = 'exchange' | 'scan';

export interface SocialLink {
  type: string; // one of SOCIAL_TYPES keys
  url: string;
  /** Button text; '' or missing uses the network's name (or the site's address for "Link"). */
  label?: string;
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
  /** Banner colour; '' follows theme_color. */
  banner_color: string;
  /** Banner image; '' shows the colour. */
  cover_url: string;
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
  banner_color: string; // '#rrggbb' or '' to follow theme_color
  cover: string; // banner image: data: URL, https URL or ''
  webhook_url: string;
  is_active: boolean;
}

export interface AdminCard extends CardInput {
  id: number;
  owner_user_id: number | null;
  owner_name: string | null;
  photo_url: string;
  cover_url: string;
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
  user_id: number | null;
  user_name: string | null;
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
  account_name: string;
  webhook_url: string;
  can_edit: boolean;
  /** Everyone, owners and admins included, sees only their own leads. */
  private_leads: boolean;
  /** Only the account's owner may change private_leads. */
  can_edit_privacy: boolean;
  ocr_provider: 'gemini' | 'openai' | null;
  app_name: string;
}

/** The signed-in person, as returned by /api/auth/me. */
export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_platform_admin: boolean;
  must_change_password: boolean;
}

export interface SessionAccount {
  id: number;
  name: string;
  /** Everyone, owners and admins included, sees only their own leads. */
  private_leads: boolean;
}

export interface TeamMember {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  card_count: number;
  lead_count: number;
}

export interface AccountSummary {
  id: number;
  name: string;
  owner_name: string | null;
  owner_email: string | null;
  user_count: number;
  card_count: number;
  lead_count: number;
  created_at: string;
}

export const isManager = (role: Role | null | undefined): boolean => role === 'owner' || role === 'admin';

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
