CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  favorite_team TEXT NOT NULL DEFAULT '',
  pro_interest INTEGER NOT NULL DEFAULT 0 CHECK (pro_interest IN (0, 1)),
  preferences TEXT CHECK (preferences IS NULL OR json_valid(preferences))
) STRICT;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE INDEX sessions_expires ON sessions(expires_at);
CREATE INDEX sessions_user ON sessions(user_id);

-- One row per compressed chunk of an archived feed. Paths match the existing NBA API.
CREATE TABLE nba_archive (
  path TEXT NOT NULL,
  chunk_number INTEGER NOT NULL CHECK (chunk_number >= 0),
  body BLOB NOT NULL,
  PRIMARY KEY (path, chunk_number)
) STRICT, WITHOUT ROWID;
