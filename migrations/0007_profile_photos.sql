-- The Arena avatar path is the single versioned photo / preset reference.
ALTER TABLE users ADD COLUMN avatar_frame INTEGER NOT NULL DEFAULT 1 CHECK (avatar_frame IN (0,1));

-- A photo can exist before a coach has ever entered the Arena. Keep these
-- accounts out of the standings without changing existing coaches' ranks.
ALTER TABLE arena_profiles ADD COLUMN entered_arena INTEGER NOT NULL DEFAULT 1 CHECK (entered_arena IN (0,1));

-- Queue cleanup in the same transaction that retires the reference.
-- The scheduled R2 cleaner retries even if an HTTP request is interrupted.
CREATE TRIGGER retire_avatar AFTER UPDATE OF avatar_path ON arena_profiles
WHEN OLD.avatar_path IS NOT NEW.avatar_path AND OLD.avatar_path GLOB '/avatars/' || OLD.id || '/*'
BEGIN
 INSERT OR IGNORE INTO arena_cleanup(path) VALUES(substr(OLD.avatar_path,2));
END;
CREATE TRIGGER delete_avatar AFTER DELETE ON arena_profiles
WHEN OLD.avatar_path GLOB '/avatars/' || OLD.id || '/*'
BEGIN
 INSERT OR IGNORE INTO arena_cleanup(path) VALUES(substr(OLD.avatar_path,2));
END;
