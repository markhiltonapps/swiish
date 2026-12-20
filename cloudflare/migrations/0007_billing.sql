-- Paid plan: Free, or Pro ($4.99 per person per month) through Stripe.
--
--   plan_status            free | trialing | active | past_due | unpaid | canceled | incomplete (from Stripe)
--   comped                 Pro given free by the app owner, no Stripe involved
--   seats                  people billed on the subscription
--   trial_used             each company gets one free trial
--
-- Every company that exists before this migration is comped, so nobody loses a feature they had.
ALTER TABLE accounts ADD COLUMN plan_status TEXT NOT NULL DEFAULT 'free';
ALTER TABLE accounts ADD COLUMN comped INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN seats INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN trial_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN trial_ends_at TEXT;
ALTER TABLE accounts ADD COLUMN current_period_end TEXT;
ALTER TABLE accounts ADD COLUMN stripe_customer_id TEXT;
ALTER TABLE accounts ADD COLUMN stripe_subscription_id TEXT;
ALTER TABLE accounts ADD COLUMN stripe_item_id TEXT;
ALTER TABLE accounts ADD COLUMN signup_source TEXT NOT NULL DEFAULT 'admin'; -- self (signed up on the site) | admin
UPDATE accounts SET comped = 1;
CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_stripe_customer ON accounts (stripe_customer_id);

-- Stripe webhook events already handled (Stripe can send one more than once).
CREATE TABLE IF NOT EXISTS stripe_events (
  id           TEXT PRIMARY KEY,
  received_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
