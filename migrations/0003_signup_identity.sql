ALTER TABLE users ADD COLUMN username_key TEXT;
ALTER TABLE users ADD COLUMN phone TEXT;
CREATE UNIQUE INDEX users_username ON users(username_key);
CREATE UNIQUE INDEX users_phone ON users(phone);
