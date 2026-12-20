-- Customer support for the app owner: block a company, give it its own monthly price, and see
-- failed payments and the card on file.
--
--   suspended              1 = blocked: nobody can sign in and its cards are hidden
--   support_note           the app owner's private notes about the company
--   price_cents            its own price per person per month (NULL = the standard price)
--   stripe_price_id        the Stripe price made for that custom price
--   card_*                 the card Stripe charges (brand, last 4 digits, expiry)
--   payment_failed_at ...  the latest unpaid invoice, cleared when an invoice is paid
ALTER TABLE accounts ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN support_note TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN price_cents INTEGER;
ALTER TABLE accounts ADD COLUMN stripe_price_id TEXT;
ALTER TABLE accounts ADD COLUMN card_pm_id TEXT;
ALTER TABLE accounts ADD COLUMN card_brand TEXT;
ALTER TABLE accounts ADD COLUMN card_last4 TEXT;
ALTER TABLE accounts ADD COLUMN card_exp_month INTEGER;
ALTER TABLE accounts ADD COLUMN card_exp_year INTEGER;
ALTER TABLE accounts ADD COLUMN payment_failed_at TEXT;
ALTER TABLE accounts ADD COLUMN payment_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN next_payment_attempt TEXT;
ALTER TABLE accounts ADD COLUMN amount_due_cents INTEGER;
ALTER TABLE accounts ADD COLUMN invoice_url TEXT;
