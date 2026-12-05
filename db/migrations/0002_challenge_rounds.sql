CREATE TABLE IF NOT EXISTS challenge_rounds (
    challenge_id TEXT NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
    round_no INTEGER NOT NULL CHECK (round_no BETWEEN 1 AND 5),
    piece_id TEXT NOT NULL,
    host_guesses TEXT NOT NULL DEFAULT '[]',
    guest_guesses TEXT NOT NULL DEFAULT '[]',
    host_status TEXT NOT NULL DEFAULT 'playing' CHECK (host_status IN ('playing', 'won', 'lost')),
    guest_status TEXT NOT NULL DEFAULT 'playing' CHECK (guest_status IN ('playing', 'won', 'lost')),
    PRIMARY KEY (challenge_id, round_no)
);
