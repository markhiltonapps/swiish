-- Cloudflare D1 schema for the digital business card app.
-- Apply locally:  npx wrangler d1 execute DB --local  --file=schema.sql
-- Apply remotely: npx wrangler d1 execute DB --remote --file=schema.sql
-- Safe to re-run: every statement is idempotent.

CREATE TABLE IF NOT EXISTS cards (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT    NOT NULL UNIQUE,
  name          TEXT    NOT NULL,
  title         TEXT,
  company       TEXT,
  bio           TEXT,
  phone         TEXT,
  email         TEXT,
  website       TEXT,
  booking_url   TEXT,
  address       TEXT,
  photo         TEXT,                          -- data: URL (resized client-side) or https URL
  socials       TEXT    NOT NULL DEFAULT '[]', -- JSON: [{ "type": "linkedin", "url": "..." }]
  theme_color   TEXT    NOT NULL DEFAULT '#2563eb',
  theme_mode    TEXT    NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark')),
  webhook_url   TEXT,                          -- optional per-card CRM webhook (e.g. GoHighLevel)
  is_active     INTEGER NOT NULL DEFAULT 1,
  view_count    INTEGER NOT NULL DEFAULT 0,
  scan_count    INTEGER NOT NULL DEFAULT 0,    -- views/downloads that came from the QR code
  vcard_count   INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Per-card daily counters for the analytics view.
CREATE TABLE IF NOT EXISTS daily_stats (
  card_id  INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  day      TEXT    NOT NULL,                   -- YYYY-MM-DD (UTC)
  views    INTEGER NOT NULL DEFAULT 0,
  scans    INTEGER NOT NULL DEFAULT 0,
  vcards   INTEGER NOT NULL DEFAULT 0,
  leads    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (card_id, day)
);

-- Leads from the "Share Your Info" form and the paper card scanner.
CREATE TABLE IF NOT EXISTS leads (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id         INTEGER REFERENCES cards(id) ON DELETE SET NULL,
  source          TEXT    NOT NULL CHECK (source IN ('exchange', 'scan')),
  name            TEXT,
  title           TEXT,
  company         TEXT,
  phone           TEXT,
  email           TEXT,
  website         TEXT,
  address         TEXT,
  notes           TEXT,
  webhook_status  TEXT,                        -- null = no webhook, 'sent', or 'failed: ...'
  ip_hash         TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_leads_card_created ON leads (card_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_ip ON leads (ip_hash, created_at);

-- Key/value settings editable from the admin dashboard.
CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT
);

-- Failed login attempts, used to throttle password guessing.
CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash       TEXT    NOT NULL,
  attempted_at  INTEGER NOT NULL               -- unix seconds
);
CREATE INDEX IF NOT EXISTS idx_login_attempts ON login_attempts (ip_hash, attempted_at);
