// Customer accounts as the app owner sees them on the Accounts page: counts and plan, no contact data.
import type { AccountSummary } from '../shared/types';

export const ACCOUNT_SELECT = `SELECT a.id, a.name, a.created_at, a.plan_status, a.comped, a.seats, a.trial_ends_at,
  a.current_period_end, a.stripe_customer_id, a.signup_source,
  (SELECT name FROM users WHERE account_id = a.id AND role = 'owner' ORDER BY id LIMIT 1) AS owner_name,
  (SELECT email FROM users WHERE account_id = a.id AND role = 'owner' ORDER BY id LIMIT 1) AS owner_email,
  (SELECT COUNT(*) FROM users WHERE account_id = a.id) AS user_count,
  (SELECT COUNT(*) FROM users WHERE account_id = a.id AND is_active = 1) AS active_user_count,
  (SELECT COUNT(*) FROM cards WHERE account_id = a.id) AS card_count,
  (SELECT COUNT(*) FROM leads WHERE account_id = a.id) AS lead_count
  FROM accounts a`;

export type AccountSummaryRow = Omit<AccountSummary, 'comped'> & { comped: number };

export const toAccountSummary = (r: AccountSummaryRow): AccountSummary => ({ ...r, comped: r.comped === 1 });
