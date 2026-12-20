// Customer accounts as the app owner sees them on the Customers page: counts, plan and payment
// health, no contact data.
import type { AccountSummary } from '../shared/types';

export const ACCOUNT_BLOCKED = 'This account is paused. Please contact support.';

/** SQL that is true unless the card's company (cards alias) has been blocked by the app owner. */
export const notBlocked = (c = 'c') => `NOT EXISTS (SELECT 1 FROM accounts blk WHERE blk.id = ${c}.account_id AND blk.suspended = 1)`;

export const ACCOUNT_SELECT = `SELECT a.id, a.name, a.created_at, a.plan_status, a.comped, a.seats, a.trial_ends_at,
  a.current_period_end, a.stripe_customer_id, a.signup_source, a.suspended, a.support_note, a.price_cents,
  a.stripe_subscription_id IS NOT NULL AS has_subscription,
  a.card_brand, a.card_last4, a.card_exp_month, a.card_exp_year,
  a.payment_failed_at, a.payment_attempts, a.next_payment_attempt, a.amount_due_cents, a.invoice_url,
  (SELECT name FROM users WHERE account_id = a.id AND role = 'owner' ORDER BY id LIMIT 1) AS owner_name,
  (SELECT email FROM users WHERE account_id = a.id AND role = 'owner' ORDER BY id LIMIT 1) AS owner_email,
  (SELECT MAX(last_login_at) FROM users WHERE account_id = a.id) AS last_login_at,
  (SELECT COUNT(*) FROM users WHERE account_id = a.id) AS user_count,
  (SELECT COUNT(*) FROM users WHERE account_id = a.id AND is_active = 1) AS active_user_count,
  (SELECT COUNT(*) FROM cards WHERE account_id = a.id) AS card_count,
  (SELECT COUNT(*) FROM leads WHERE account_id = a.id) AS lead_count
  FROM accounts a`;

export type AccountSummaryRow = Omit<AccountSummary, 'comped' | 'suspended' | 'has_subscription'> & {
  comped: number;
  suspended: number;
  has_subscription: number;
};

export const toAccountSummary = (r: AccountSummaryRow): AccountSummary => ({
  ...r,
  comped: r.comped === 1,
  suspended: r.suspended === 1,
  has_subscription: r.has_subscription === 1,
});
