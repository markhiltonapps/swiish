// Pricing: Free, and Pro at $4.99 per person per month with a 7-day free trial.
// The real price lives in Stripe (STRIPE_PRICE_ID); these are for display and must match it.

export const PRO_PRICE_CENTS = 499;
export const PRO_PRICE = '$4.99';
export const TRIAL_DAYS = 7;

/** What Pro adds on top of the free card. Shown on the website, the billing page and upgrade prompts. */
export const PRO_FEATURES = [
  'Book a meeting on your card',
  'Hologram card with your voice pitch',
  'Business card scanner',
  'Send leads to your CRM',
  'Analytics',
] as const;

export const FREE_FEATURES = ['Your digital card and QR code', 'Save to Contacts', 'Share Your Info lead capture', 'Leads list and CSV export'] as const;

/**
 * Where a company stands. free: never paid or trial ended. trialing/active/past_due: Pro
 * (past_due keeps Pro while Stripe retries the card). unpaid/canceled/incomplete: back to Free.
 */
export type PlanStatus = 'free' | 'trialing' | 'active' | 'past_due' | 'unpaid' | 'canceled' | 'incomplete';

export const PRO_STATUSES: readonly PlanStatus[] = ['trialing', 'active', 'past_due'];

export interface AccountPlan {
  /** Pro features are on: a paid or trialing subscription, or given free by the app owner. */
  pro: boolean;
  status: PlanStatus;
  /** Pro given free by the app owner (existing customers, partners). */
  comped: boolean;
  seats: number;
  trial_ends_at: string | null;
  /** When the current paid period (or the trial) renews. */
  renews_at: string | null;
  /** Has used its one free trial. */
  trial_used: boolean;
  /** Has a Stripe customer, so "Manage billing" can open Stripe's portal. */
  has_billing: boolean;
  /** STRIPE_* secrets are set on the server. */
  billing_enabled: boolean;
  /** This company's price per person per month in cents (PRO_PRICE_CENTS unless the app owner set another). */
  price_cents: number;
}

export const formatUsd = (cents: number): string =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Lowest and highest custom price the app owner can set (Stripe's minimum charge is $0.50). */
export const MIN_PRICE_CENTS = 50;
export const MAX_PRICE_CENTS = 99_900;
