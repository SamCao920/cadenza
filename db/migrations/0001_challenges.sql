CREATE TABLE IF NOT EXISTS challenges (
    id TEXT PRIMARY KEY,
    piece_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS challenges_by_expiry ON challenges (expires_at);

CREATE TABLE IF NOT EXISTS challenge_players (
    challenge_id TEXT NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
    seat INTEGER NOT NULL CHECK (seat IN (1, 2)),
    token_hash TEXT NOT NULL,
    guesses TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'playing' CHECK (status IN ('playing', 'won', 'lost')),
    PRIMARY KEY (challenge_id, seat),
    UNIQUE (challenge_id, token_hash)
);
