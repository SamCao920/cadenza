CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    handle TEXT NOT NULL UNIQUE COLLATE NOCASE
);
CREATE TABLE sessions (
    digest TEXT PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    expires INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE friendships (
    low INTEGER NOT NULL REFERENCES accounts(id),
    high INTEGER NOT NULL REFERENCES accounts(id),
    sender INTEGER NOT NULL CHECK(sender IN (low, high)),
    accepted INTEGER NOT NULL DEFAULT 0 CHECK(accepted IN (0,1)),
    CHECK(low < high),
    PRIMARY KEY(low,high)
);
CREATE INDEX friendships_high ON friendships(high);
ALTER TABLE challenge_players ADD COLUMN account_id INTEGER REFERENCES accounts(id);
CREATE UNIQUE INDEX challenge_distinct_accounts ON challenge_players(challenge_id,account_id);
-- Standings survive cleanup of expired challenge rooms.
CREATE TABLE ranked_matches (
    room TEXT PRIMARY KEY,
    host INTEGER NOT NULL REFERENCES accounts(id),
    guest INTEGER NOT NULL REFERENCES accounts(id),
    winner INTEGER REFERENCES accounts(id),
    CHECK(host <> guest),
    CHECK(winner IS NULL OR winner IN (host,guest))
);
