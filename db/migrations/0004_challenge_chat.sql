CREATE TABLE IF NOT EXISTS challenge_messages (
    id INTEGER PRIMARY KEY,
    challenge_id TEXT NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
    seat INTEGER NOT NULL CHECK (seat IN (1, 2)),
    client_id TEXT NOT NULL,
    body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
    UNIQUE (challenge_id, seat, client_id)
);

CREATE INDEX IF NOT EXISTS challenge_messages_by_room ON challenge_messages (challenge_id, id);
