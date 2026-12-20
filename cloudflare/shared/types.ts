// Types shared by the React app (src/) and the Pages Functions (functions/, server/).

export type ThemeMode = 'light' | 'dark';
/** owner: runs the account; admin: manages people, sees everyone's contacts; member: only their own. */
export type Role = 'owner' | 'admin' | 'member';
export type LeadSource = 'exchange' | 'scan';
/** classic: the profile card; hologram: a glowing particle portrait with a recorded pitch. */
export type CardStyle = 'classic' | 'hologram';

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
  card_style: CardStyle;
  /** Hologram glow colour; '' follows theme_color. */
  holo_color: string;
  /** Cut-out portrait for the hologram; '' uses photo_url. */
  holo_photo_url: string;
  /** Words of the elevator pitch, shown as captions. */
  pitch_text: string;
  /** The recorded pitch; '' when there is none. */
  pitch_audio_url: string;
  pitch_seconds: number;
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
  card_style: CardStyle;
  holo_color: string; // '#rrggbb' or '' to follow theme_color
  holo_photo: string; // cut-out portrait: data: URL or ''
  pitch_text: string;
}

export interface AdminCard extends CardInput {
  id: number;
  owner_user_id: number | null;
  owner_name: string | null;
  photo_url: string;
  cover_url: string;
  holo_photo_url: string;
  pitch_audio_url: string;
  pitch_seconds: number;
  pitch_plays: number;
  pitch_completes: number;
  booking_opens: number;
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
  pitch_plays: number;
  pitch_completes: number;
  booking_opens: number;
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
  /** Pro features are on for this company. */
  pro: boolean;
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
  active_user_count: number;
  card_count: number;
  lead_count: number;
  created_at: string;
  plan_status: import('./plans').PlanStatus;
  comped: boolean;
  seats: number;
  trial_ends_at: string | null;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  signup_source: 'self' | 'admin';
  /** Most recent sign-in by anyone in the company. */
  last_login_at: string | null;
  /** Blocked by the app owner: nobody can sign in and its cards are hidden. */
  suspended: boolean;
  /** The app owner's private notes. */
  support_note: string;
  /** Its own price per person per month in cents; null = the standard price. */
  price_cents: number | null;
  has_subscription: boolean;
  /** The card Stripe charges, once Stripe has told us. */
  card_brand: string | null;
  card_last4: string | null;
  card_exp_month: number | null;
  card_exp_year: number | null;
  /** The latest unpaid invoice; cleared when an invoice is paid. */
  payment_failed_at: string | null;
  payment_attempts: number;
  next_payment_attempt: string | null;
  amount_due_cents: number | null;
  invoice_url: string | null;
}

/** One company in full, for the app owner's support view. */
export interface AccountDetail {
  account: AccountSummary;
  members: TeamMember[];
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
