

CREATE TABLE IF NOT EXISTS topics (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  word_count INTEGER NOT NULL DEFAULT 0,
  color      TEXT UNIQUE,
  audio_count INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS words (
  id           TEXT PRIMARY KEY,
  word         TEXT NOT NULL,
  meaning      TEXT NOT NULL,
  topic_id     INTEGER NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
  level        INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 5),

  audio_status TEXT NOT NULL DEFAULT 'missing'
               CHECK (audio_status IN ('ready', 'generating', 'missing')),
  audio_source TEXT CHECK (audio_source IN ('tts', 'recorded', 'uploaded')),
  audio_path   TEXT,

  image_path   TEXT,

  created_at   INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
  updated_at   INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),

  UNIQUE (word, meaning)
);

CREATE INDEX IF NOT EXISTS words_topic_idx        ON words (topic_id);
CREATE INDEX IF NOT EXISTS words_level_idx        ON words (level);
CREATE INDEX IF NOT EXISTS words_audio_status_idx ON words (audio_status);


CREATE TRIGGER IF NOT EXISTS words_set_updated_at
AFTER UPDATE ON words
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE words SET updated_at = strftime('%s', 'now') WHERE id = NEW.id;
END;


INSERT OR IGNORE INTO topics (name, sort_order) VALUES
  ('Động vật',    1),
  ('Trái cây',    2),
  ('Phương tiện', 3),
  ('Đồ vật',      4),
  ('Màu sắc',     5);
