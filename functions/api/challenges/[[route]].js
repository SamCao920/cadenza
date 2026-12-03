import '../../../catalog.js';

const { COMPOSER_MAP, CURATED_PIECES, MAX_GUESSES } = globalThis.CadenzaCatalog;
const piecesById = new Map(CURATED_PIECES.map(piece => [piece.id, piece]));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const roomLifetime = 7 * 24 * 60 * 60 * 1000;

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function error(message, status) {
  return json({ error: message }, status);
}

async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readRoom(db, id, now) {
  const { results } = await db.prepare(`
    SELECT c.piece_id, p.seat, p.token_hash, p.guesses, p.status
    FROM challenges c JOIN challenge_players p ON p.challenge_id = c.id
    WHERE c.id = ? AND c.expires_at > ?
  `).bind(id, now).all();
  if (!results.length) return null;

  return {
    id,
    pieceId: results[0].piece_id,
    players: results.map(row => ({ ...row, guesses: JSON.parse(row.guesses) }))
  };
}

function score(player) {
  return player.status === 'won' ? player.guesses.length : MAX_GUESSES + 1;
}

function roomResponse(room, tokenHash) {
  if (!room) return error('This challenge link has expired or does not exist.', 404);
  const you = room.players.find(player => player.token_hash === tokenHash);
  if (!you) return error('Join the challenge to take a seat.', 403);
  const opponent = room.players.find(player => player.seat !== you.seat);
  const complete = Boolean(opponent && you.status !== 'playing' && opponent.status !== 'playing');
  let result = null;
  if (complete) {
    const difference = score(you) - score(opponent);
    result = difference === 0 ? 'draw' : difference < 0 ? 'win' : 'loss';
  }

  return json({
    id: room.id,
    pieceId: room.pieceId,
    you: { guesses: you.guesses, status: you.status },
    opponent: opponent ? {
      status: complete ? opponent.status : opponent.status === 'playing' ? 'playing' : 'finished',
      ...(complete ? { guessCount: opponent.guesses.length } : {})
    } : null,
    result
  });
}

async function createRoom(db, id, tokenHash, now) {
  const piece = CURATED_PIECES[Math.floor(Math.random() * CURATED_PIECES.length)];
  await db.batch([
    db.prepare(`
      DELETE FROM challenges WHERE id IN (
        SELECT id FROM challenges WHERE expires_at <= ? LIMIT 20
      )
    `).bind(now),
    db.prepare(`
      INSERT INTO challenges (id, piece_id, expires_at) VALUES (?, ?, ?)
      ON CONFLICT (id) DO NOTHING
    `).bind(id, piece.id, now + roomLifetime),
    db.prepare(`
      INSERT INTO challenge_players (challenge_id, seat, token_hash) VALUES (?, 1, ?)
      ON CONFLICT DO NOTHING
    `).bind(id, tokenHash)
  ]);
  return roomResponse(await readRoom(db, id, now), tokenHash);
}

async function joinRoom(db, id, tokenHash, now) {
  await db.prepare(`
    INSERT INTO challenge_players (challenge_id, seat, token_hash)
    SELECT id, 2, ? FROM challenges WHERE id = ? AND expires_at > ?
    ON CONFLICT DO NOTHING
  `).bind(tokenHash, id, now).run();

  const room = await readRoom(db, id, now);
  if (room && !room.players.some(player => player.token_hash === tokenHash)) {
    return error('Both seats in this challenge are taken.', 409);
  }
  return roomResponse(room, tokenHash);
}

async function submitGuess(db, room, player, composerId, turn, now) {
  if (typeof composerId !== 'string' || !Object.hasOwn(COMPOSER_MAP, composerId)) {
    return error('Pick a composer from the list.', 400);
  }
  if (!Number.isInteger(turn) || turn < 1 || turn > MAX_GUESSES) {
    return error('Invalid guess number.', 400);
  }
  if (player.guesses[turn - 1] === composerId) return roomResponse(room, player.token_hash);
  if (player.status !== 'playing' || turn !== player.guesses.length + 1) {
    return error('Your round has changed. Check the board and try again.', 409);
  }
  if (player.guesses.includes(composerId)) return error('You already guessed that composer.', 409);

  const piece = piecesById.get(room.pieceId);
  if (!piece) return error('This recording is no longer in the challenge catalog.', 410);
  const status = composerId === piece.composerId ? 'won' : turn === MAX_GUESSES ? 'lost' : 'playing';
  await db.prepare(`
    UPDATE challenge_players SET guesses = ?, status = ?
    WHERE challenge_id = ? AND seat = ? AND guesses = ? AND status = 'playing'
      AND EXISTS (SELECT 1 FROM challenges WHERE id = ? AND expires_at > ?)
  `).bind(JSON.stringify([...player.guesses, composerId]), status, room.id, player.seat,
    JSON.stringify(player.guesses), room.id, now).run();

  const latest = await readRoom(db, room.id, now);
  const current = latest?.players.find(entry => entry.seat === player.seat);
  if (current && current.guesses[turn - 1] !== composerId) {
    return error('Your round has changed. Check the board and try again.', 409);
  }
  return roomResponse(latest, player.token_hash);
}

export async function onRequest({ request, env, params }) {
  const [id, action, ...rest] = params.route || [];
  const method = request.method;
  const isRoom = id && uuid.test(id) && !rest.length;
  const isCreate = id === 'create' && !action && !rest.length && method === 'POST';
  const isRead = isRoom && !action && method === 'GET';
  const isAction = isRoom && method === 'POST' && ['join', 'guess', 'forfeit'].includes(action);
  if (!isCreate && !isRead && !isAction) return error('Unknown challenge route.', 404);
  if (!env.CHALLENGE_DB) return error('Multiplayer is unavailable until its database is connected.', 503);

  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !uuid.test(token)) return error('A valid player token is required.', 401);

  let data;
  if (isCreate || action === 'guess') {
    try {
      data = await request.json();
    } catch {
      return error('Invalid request.', 400);
    }
  }

  const db = env.CHALLENGE_DB;
  const now = Date.now();
  try {
    const tokenHash = await hashToken(token);
    if (isCreate) {
      if (typeof data?.id !== 'string' || !uuid.test(data.id)) return error('Invalid challenge ID.', 400);
      return await createRoom(db, data.id, tokenHash, now);
    }
    if (action === 'join') return await joinRoom(db, id, tokenHash, now);

    const room = await readRoom(db, id, now);
    if (isRead || !room) return roomResponse(room, tokenHash);
    const player = room.players.find(entry => entry.token_hash === tokenHash);
    if (!player) return roomResponse(room, tokenHash);
    if (action === 'guess') return await submitGuess(db, room, player, data?.composerId, data?.turn, now);

    await db.prepare(`
      UPDATE challenge_players SET status = 'lost'
      WHERE challenge_id = ? AND seat = ? AND status = 'playing'
        AND EXISTS (SELECT 1 FROM challenges WHERE id = ? AND expires_at > ?)
    `).bind(id, player.seat, id, now).run();
    return roomResponse(await readRoom(db, id, now), tokenHash);
  } catch (problem) {
    console.error('Challenge database request failed', problem);
    return error('Multiplayer is temporarily unavailable. Try again shortly.', 503);
  }
}
