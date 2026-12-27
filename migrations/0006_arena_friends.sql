-- Existing requests have no trustworthy send time. Leave those timestamps unknown.
ALTER TABLE arena_links ADD COLUMN requested_at INTEGER;
-- Optional public, same-origin profile image. Missing images use a jersey.
ALTER TABLE arena_profiles ADD COLUMN avatar_path TEXT;
