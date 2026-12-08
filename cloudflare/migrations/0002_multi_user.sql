-- Multiple people, each with their own login, cards and contacts.
--
--   accounts  a company (or a solo customer)
--   users     people in an account: owner | admin | member
--   cards.account_id / cards.owner_user_id   who a card belongs to
--   leads.account_id / leads.user_id         whose contact a lead is
--
-- Existing cards and leads keep NULL here until the first-run setup screen
-- creates the owner's account and assigns everything to it.

CREATE TABLE IF NOT EXISTS accounts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL,
  webhook_url  TEXT,                            -- default CRM webhook for the account
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id            INTEGER NOT NULL REFERENCES accounts(id),
  email                 TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  name                  TEXT    NOT NULL,
  role                  TEXT    NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  password_hash         TEXT    NOT NULL,
  session_version       INTEGER NOT NULL DEFAULT 1,  -- bumped to sign the person out everywhere
  must_change_password  INTEGER NOT NULL DEFAULT 0,
  is_active             INTEGER NOT NULL DEFAULT 1,
  is_platform_admin     INTEGER NOT NULL DEFAULT 0,  -- the app's owner: can create accounts
  last_login_at         TEXT,
  created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_account ON users (account_id);

ALTER TABLE cards ADD COLUMN account_id INTEGER REFERENCES accounts(id);
ALTER TABLE cards ADD COLUMN owner_user_id INTEGER REFERENCES users(id);
ALTER TABLE leads ADD COLUMN account_id INTEGER REFERENCES accounts(id);
ALTER TABLE leads ADD COLUMN user_id INTEGER REFERENCES users(id);

CREATE INDEX IF NOT EXISTS idx_cards_owner ON cards (account_id, owner_user_id);
CREATE INDEX IF NOT EXISTS idx_leads_account ON leads (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_user ON leads (user_id, created_at DESC);
