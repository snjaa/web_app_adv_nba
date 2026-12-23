-- Preferences, kit and three lineup presets share one versioned profile.
CREATE TABLE arena_profiles(
 id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 team TEXT CHECK(json_valid(team)), rating INTEGER NOT NULL DEFAULT 1000,
 wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
 streak INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX arena_rank ON arena_profiles(rating DESC,id);
-- The unique unordered pair prevents cross-requests and duplicate friendships.
CREATE TABLE arena_links(
 sender TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 accepted INTEGER NOT NULL DEFAULT 0, CHECK(sender<>recipient), PRIMARY KEY(sender,recipient)
);
CREATE UNIQUE INDEX arena_pair ON arena_links(min(sender,recipient),max(sender,recipient));
CREATE INDEX arena_incoming ON arena_links(recipient);
CREATE TABLE arena_blocks(
 owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 target TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(owner,target),CHECK(owner<>target)
);
CREATE INDEX arena_blocked ON arena_blocks(target);
CREATE TABLE arena_challenges(
 id TEXT PRIMARY KEY, sender TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 settings TEXT NOT NULL, expires INTEGER NOT NULL, CHECK(sender<>recipient)
);
CREATE UNIQUE INDEX arena_invite_pair ON arena_challenges(min(sender,recipient),max(sender,recipient));
CREATE INDEX arena_invites ON arena_challenges(recipient,expires);
CREATE TABLE arena_matches(
 id TEXT PRIMARY KEY, a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE CHECK(a<>b),
 settings TEXT NOT NULL, phase TEXT NOT NULL, created INTEGER NOT NULL,
 finished INTEGER, score TEXT, replay TEXT
);
CREATE INDEX arena_a ON arena_matches(a,finished DESC);
CREATE INDEX arena_b ON arena_matches(b,finished DESC);
CREATE INDEX arena_live ON arena_matches(phase,created);
-- One reservation per coach, independent of tabs and room instances.
CREATE TABLE arena_seats(
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 room TEXT NOT NULL REFERENCES arena_matches(id) ON DELETE CASCADE
);
CREATE INDEX arena_rooms ON arena_seats(room);
CREATE TABLE arena_results(
 match_id TEXT NOT NULL REFERENCES arena_matches(id) ON DELETE CASCADE,
 coach TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL,
 won INTEGER NOT NULL, points INTEGER NOT NULL, allowed INTEGER NOT NULL,
 offense TEXT NOT NULL, defense TEXT NOT NULL, rating INTEGER NOT NULL, delta INTEGER NOT NULL,
 box TEXT NOT NULL, awards TEXT NOT NULL,PRIMARY KEY(match_id,coach)
);
CREATE INDEX arena_history ON arena_results(coach,at DESC);
CREATE INDEX arena_period ON arena_results(at,coach);
CREATE TRIGGER arena_reward AFTER INSERT ON arena_results BEGIN
 UPDATE arena_profiles SET rating=rating+NEW.delta,wins=wins+NEW.won,losses=losses+1-NEW.won,
 best=max(best,(streak+1)*NEW.won),streak=(streak+1)*NEW.won WHERE id=NEW.coach;
END;
CREATE TABLE arena_cleanup(path TEXT PRIMARY KEY);
CREATE TRIGGER arena_remove AFTER DELETE ON arena_matches WHEN OLD.replay IS NOT NULL BEGIN
 INSERT OR IGNORE INTO arena_cleanup VALUES(OLD.replay);
END;
