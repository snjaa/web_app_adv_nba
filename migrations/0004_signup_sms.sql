CREATE TABLE IF NOT EXISTS signup_verifications (
  phone_key TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  identity_hash TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS signup_verification_expiry ON signup_verifications(expires_at);
