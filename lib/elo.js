export const initialRating = 1200;
const k = 32;

// Round once, then transfer the same number of points between players.
export function eloChange(rating, opponent, score) {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  const change = k * (score - expected);
  return Math.sign(change) * Math.round(Math.abs(change)) || 0;
}

// All callers pass a fixed SQL column name or a bind placeholder.
export const ratingSql = account => `COALESCE((
  SELECT rating FROM elo_history WHERE account_id=${account} ORDER BY seq DESC LIMIT 1
),${initialRating})`;

const pageSize = 100;
const pending = `SELECT m.room,m.host,m.guest,m.winner,
  ${ratingSql('m.host')} AS host_rating, ${ratingSql('m.guest')} AS guest_rating
  FROM ranked_matches m
  WHERE m.rowid > COALESCE((
    SELECT rowid FROM ranked_matches WHERE room=(SELECT room FROM elo_history ORDER BY seq DESC LIMIT 1)
  ),0)
  ORDER BY m.rowid LIMIT ${pageSize}`;

// ranked_matches is append-only. Read the cursor, pending games and starting
// ratings in one snapshot. Overlapping requests calculate the same prefix.
// One atomic insert stores both seats and skips any already committed games.
export async function syncRatings(db) {
  let games;
  try {
    games = (await db.prepare(pending).all()).results;
  } catch (err) {
    if (!/no such table: (main\.)?elo_history/i.test(err.message)) throw err;
    await db.prepare(`CREATE TABLE IF NOT EXISTS elo_history (
      seq INTEGER PRIMARY KEY, room TEXT NOT NULL REFERENCES ranked_matches(room),
      account_id INTEGER NOT NULL REFERENCES accounts(id), rating INTEGER NOT NULL,
      delta INTEGER NOT NULL, UNIQUE(room,account_id)
    )`).run();
    await db.prepare('CREATE INDEX IF NOT EXISTS elo_player ON elo_history(account_id,seq)').run();
    games = (await db.prepare(pending).all()).results;
  }
  while (games.length) {
    const latest = new Map();
    const rows = [];
    for (const game of games) {
      const host = latest.get(game.host) ?? game.host_rating;
      const guest = latest.get(game.guest) ?? game.guest_rating;
      const score = game.winner === null ? 0.5 : Number(game.winner === game.host);
      const delta = eloChange(host,guest,score);
      latest.set(game.host, host + delta);
      latest.set(game.guest, guest - delta);
      rows.push([game.room,game.host,host + delta,delta], [game.room,game.guest,guest - delta,-delta]);
    }
    await db.prepare(`INSERT INTO elo_history(room,account_id,rating,delta)
      SELECT json_extract(value,'$[0]'), json_extract(value,'$[1]'),
             json_extract(value,'$[2]'), json_extract(value,'$[3]')
      FROM json_each(?) ORDER BY key
      ON CONFLICT(room,account_id) DO NOTHING`).bind(JSON.stringify(rows)).run();
    if (games.length < pageSize) break;
    games = (await db.prepare(pending).all()).results;
  }
}
