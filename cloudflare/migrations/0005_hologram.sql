-- Hologram card style: a particle hologram of the owner plus a recorded elevator pitch.
ALTER TABLE cards ADD COLUMN card_style TEXT NOT NULL DEFAULT 'classic';  -- 'classic' | 'hologram'
ALTER TABLE cards ADD COLUMN holo_color TEXT;           -- glow colour; NULL follows theme_color
ALTER TABLE cards ADD COLUMN holo_photo TEXT;           -- cut-out portrait (data: URL); NULL uses photo
ALTER TABLE cards ADD COLUMN pitch_text TEXT;           -- the words of the pitch (captions)
ALTER TABLE cards ADD COLUMN pitch_seconds REAL;        -- length of the recording
ALTER TABLE cards ADD COLUMN pitch_audio_at TEXT;       -- when the recording last changed; NULL = no recording
ALTER TABLE cards ADD COLUMN pitch_plays INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cards ADD COLUMN pitch_completes INTEGER NOT NULL DEFAULT 0;

ALTER TABLE daily_stats ADD COLUMN pitch_plays INTEGER NOT NULL DEFAULT 0;
ALTER TABLE daily_stats ADD COLUMN pitch_completes INTEGER NOT NULL DEFAULT 0;

-- Recordings live in their own table so card lists and the public page never load them.
CREATE TABLE IF NOT EXISTS card_media (
  card_id     INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL,                  -- 'pitch'
  mime        TEXT    NOT NULL,
  data        BLOB    NOT NULL,
  bytes       INTEGER NOT NULL,
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (card_id, kind)
);
