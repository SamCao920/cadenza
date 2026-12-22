import { groupGame } from '../../../lib/group-game.js';
import { syncRatings } from '../../../lib/elo.js';
import { ensureInvitations, ensureCasualRooms } from '../../../lib/invitations.js';
import { currentAccount } from '../../../lib/account-session.js';
import '../../../catalog.js';
import { matchesPieceTitle } from '../../../lib/piece-titles.js';

const { COMPOSER_MAP, CURATED_PIECES, MAX_GUESSES, pickPiece } = globalThis.CadenzaCatalog;
const piecesById = new Map(CURATED_PIECES.map(piece => [piece.id, piece]));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const matchLength = 5;
const titleLimit = 3;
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
  const load = () => db.batch([
    db.prepare(`
      SELECT c.piece_id, cr.room IS NOT NULL AS casual, p.account_id, p.seat, p.token_hash, p.guesses, p.status
      FROM challenges c JOIN challenge_players p ON p.challenge_id = c.id
      LEFT JOIN casual_rooms cr ON cr.room=c.id
      WHERE c.id = ? AND c.expires_at > ?
    `).bind(id, now),
    db.prepare('SELECT * FROM challenge_rounds WHERE challenge_id = ? ORDER BY round_no').bind(id)
  ]);
  let data;
  try { data = await load(); }
  catch (err) {
    if (!/no such table: (?:main\.)?casual_rooms/i.test(err.message)) throw err;
    await ensureCasualRooms(db);
    data = await load();
  }
  const [seats, rounds] = data;
  if (!seats.results.length) return null;
  const players = seats.results;
  let invited = null;
  if (players.length === 1 && players[0].account_id != null) {
    try {
      invited = (await db.prepare('SELECT handle FROM invitations JOIN accounts ON recipient=id WHERE room=?').bind(id).first())?.handle;
    } catch (err) {
      if (!/no such table: invitations/i.test(err.message)) throw err;
    }
  }
  const legacy = rounds.results.length === 0;
  const boards = legacy ? [{
    pieceId: players[0].piece_id,
    players: players.map(p => ({ ...p, guesses: JSON.parse(p.guesses) }))
  }] : rounds.results.map(row => ({
    pieceId: row.piece_id,
    bonusSeat: row.title_bonus_seat,
    players: players.map(p => {
      const prefix = p.seat === 1 ? 'host' : 'guest';
      return { ...p, guesses: JSON.parse(row[prefix + '_guesses']), status: row[prefix + '_status'] };
    })
  }));
  if (boards.some(b => b.players.some(p => p.status === 'won'))) {
    const query = () => db.prepare('SELECT round_no,seat,answers FROM title_guesses WHERE room=?').bind(id).all();
    let guesses;
    try { guesses = await query(); }
    catch (err) {
      if (!/no such table: title_guesses/i.test(err.message)) throw err;
      await db.prepare(`CREATE TABLE IF NOT EXISTS title_guesses (
        room TEXT REFERENCES challenges(id) ON DELETE CASCADE, round_no INTEGER, seat INTEGER,
        answers TEXT NOT NULL, submission TEXT NOT NULL, PRIMARY KEY(room,round_no,seat))`).run();
      guesses = await query();
    }
    for (const row of guesses.results) {
      const player = boards[row.round_no - 1]?.players.find(p => p.seat === row.seat);
      if (player) player.titles = JSON.parse(row.answers);
    }
  }
  return { id, invited, casual: Boolean(players[0].casual), legacy, boards, round: boards.length, total: legacy ? 1 : matchLength, ...boards.at(-1) };
}

function score(player) {
  return player.status === 'won' ? player.guesses.length : MAX_GUESSES + 1;
}

function verdict(mine, theirs) {
  return mine === theirs ? 'draw' : mine > theirs ? 'win' : 'loss';
}

function completed(board) {
  return board.players.length === 2 && board.players.every(p => p.status !== 'playing');
}

function roomResponse(room, tokenHash) {
  if (!room) return error('This challenge link has expired or does not exist.', 404);
  const you = room.players.find(player => player.token_hash === tokenHash);
  if (!you) return error('Join the challenge to take a seat.', 403);
  const opponent = room.players.find(player => player.seat !== you.seat);
  const names = guesses => guesses.map(id => COMPOSER_MAP[id]?.name || id);
  const history = room.boards.filter(completed).map(board => {
    const mine = board.players.find(p => p.seat === you.seat);
    const theirs = board.players.find(p => p.seat !== you.seat);
    return {
      pieceId: board.pieceId,
      composer: COMPOSER_MAP[piecesById.get(board.pieceId).composerId].name,
      result: verdict(score(theirs), score(mine)),
      bonus: board.bonusSeat === mine.seat ? 'you' : board.bonusSeat === theirs.seat ? 'opponent' : null,
      you: mine.status === 'won' ? mine.guesses.length : null,
      myGuesses: names(mine.guesses),
      myTitles: mine.titles || [],
      ...(mine.status === 'won' ? {
        opponentGuesses: names(theirs.guesses),
        opponentTitles: theirs.titles || []
      } : {}),
      opponent: theirs.status === 'won' ? theirs.guesses.length : null
    };
  });
  const tally = {
    you: history.filter(r => r.result === 'win').length,
    opponent: history.filter(r => r.result === 'loss').length
  };
  for (const board of room.boards) {
    if (board.bonusSeat) tally[board.bonusSeat === you.seat ? 'you' : 'opponent'] += 1;
  }
  let titleBonus = null;
  if (room.bonusSeat === you.seat) titleBonus = 'earned';
  else if (room.bonusSeat === 0 && you.status === 'won' && (!opponent || opponent.status === 'playing')) {
    titleBonus = !opponent ? 'waiting' : you.titles?.length >= titleLimit ? 'exhausted' : 'open';
  }
  const roundResult = completed(room) ? history.at(-1).result : null;
  return json({
    id: room.id, invited: room.invited, pieceId: room.pieceId, round: room.round, total: room.total,
    casual: room.casual,
    ranked: !room.casual && room.total === matchLength && room.players.length === 2 && room.players.every(p => p.account_id != null),
    history, tally, roundResult, titleBonus, titleRemaining: titleLimit - (you.titles?.length || 0),
    you: { guesses: you.guesses, status: you.status },
    opponent: opponent ? {
      guesses: you.status === 'won' ? names(opponent.guesses) : [],
      status: roundResult ? opponent.status : opponent.status === 'playing' ? 'playing' : 'finished',
      ...(roundResult ? { guessCount: opponent.guesses.length } : {})
    } : null,
    result: history.length === room.total ? verdict(tally.you, tally.opponent) : null
  });
}

async function choosePiece(db, boards, first, second) {
  // Include recent public draws for anonymous players and link invites whose
  // second seat isn't known yet. Only the server chooses rated material.
  const { results } = await db.prepare(`
    SELECT piece_id FROM challenge_rounds
    WHERE rowid IN (SELECT rowid FROM challenge_rounds ORDER BY rowid DESC LIMIT 12)
       OR challenge_id IN (
         SELECT challenge_id FROM challenge_players WHERE account_id IN (?, ?)
       )
    ORDER BY rowid DESC LIMIT 240
  `).bind(first ?? null, second ?? null).all();
  const history = [...new Set(results.map(row => piecesById.get(row.piece_id)?.commonsFile).filter(Boolean))];
  const used = new Set(boards.map(board => piecesById.get(board.pieceId)?.composerId));
  const available = CURATED_PIECES.filter(piece => !used.has(piece.composerId));
  return pickPiece(available, Math.random, history);
}

async function createRoom(db, id, tokenHash, now, account, friend, casual) {
  if (casual !== undefined && typeof casual !== 'boolean') return error('Invalid challenge mode.',400);
  if (casual) await ensureCasualRooms(db);
  let recipient;
  if (friend !== undefined) {
    if (!account || typeof friend !== 'string') return error('Sign in to challenge a friend.',401);
    recipient = await db.prepare(`SELECT a.id FROM accounts a JOIN friendships f
      ON f.low=min(a.id,?) AND f.high=max(a.id,?) WHERE f.accepted=1 AND a.handle=?`)
      .bind(account.id,account.id,friend).first();
    if (!recipient) return error('Choose an accepted friend.',403);
    await ensureInvitations(db);
  }
  const piece = await choosePiece(db, [], account?.id, recipient?.id);
  const statements = [
    db.prepare(`
      DELETE FROM challenges WHERE id IN (
        SELECT id FROM challenges WHERE expires_at <= ? LIMIT 20
      )
    `).bind(now),
    db.prepare(`
      INSERT INTO challenges (id, piece_id, expires_at) VALUES (?, ?, ?)
      ON CONFLICT (id) DO NOTHING
    `).bind(id, piece.id, now + roomLifetime),
    ...(casual ? [db.prepare(`INSERT INTO casual_rooms(room)
      SELECT id FROM challenges WHERE id=? AND NOT EXISTS (
        SELECT 1 FROM challenge_players WHERE challenge_id=?
      ) ON CONFLICT DO NOTHING`).bind(id,id)] : []),
    db.prepare(`
      INSERT INTO challenge_rounds (challenge_id, round_no, piece_id, title_bonus_seat)
      SELECT id, 1, piece_id, 0 FROM challenges WHERE id = ?
        AND NOT EXISTS (SELECT 1 FROM challenge_players WHERE challenge_id = challenges.id)
    `).bind(id),
    db.prepare(`
      INSERT INTO challenge_players (challenge_id, seat, token_hash, account_id) VALUES (?, 1, ?, ?)
      ON CONFLICT DO NOTHING
    `).bind(id, tokenHash, account?.id ?? null)
  ];
  if (recipient) {
    statements.push(db.prepare(`DELETE FROM invitations WHERE room IN
      (SELECT id FROM challenges WHERE expires_at<=?)`).bind(now));
    statements.push(db.prepare(`INSERT INTO invitations(room,sender,recipient)
      SELECT challenge_id,account_id,? FROM challenge_players
      WHERE challenge_id=? AND seat=1 AND token_hash=? AND account_id=?
      AND NOT EXISTS (SELECT 1 FROM challenge_players WHERE challenge_id=? AND seat=2)
      ON CONFLICT(room) DO NOTHING`).bind(recipient.id,id,tokenHash,account.id,id));
  }
  try { await db.batch(statements); }
  catch (err) {
    if (/UNIQUE constraint failed: invitations.sender/i.test(err.message)) return error('You already sent an invite. Refresh Friends.',409);
    throw err;
  }
  return roomResponse(await readRoom(db, id, now), tokenHash);
}

async function joinRoom(db, id, tokenHash, now, account) {
  await ensureInvitations(db);
  const invitation = await db.prepare('SELECT recipient FROM invitations WHERE room=?').bind(id).first();
  if (invitation && invitation.recipient !== account?.id) return error('Only the invited friend can join this game.',403);
  await db.batch([
    db.prepare(`INSERT INTO challenge_players (challenge_id, seat, token_hash, account_id)
      SELECT id, 2, ?, ? FROM challenges WHERE id = ? AND expires_at > ?
      AND NOT EXISTS (SELECT 1 FROM invitations WHERE room=? AND recipient IS NOT ?)
      ON CONFLICT DO NOTHING`).bind(tokenHash, account?.id ?? null, id, now,id,account?.id ?? null),
    db.prepare(`DELETE FROM invitations WHERE room=? AND EXISTS
      (SELECT 1 FROM challenge_players WHERE challenge_id=? AND seat=2)`).bind(id,id)
  ]);
  const room = await readRoom(db, id, now);
  if (room && !room.players.some(player => player.token_hash === tokenHash)) {
    return error('Both seats in this challenge are taken.', 409);
  }
  return roomResponse(room, tokenHash);
}

async function advance(db, room, tokenHash, now) {
  if (!completed(room) || room.round >= room.total) return error('This round cannot advance yet.', 409);
  const piece = await choosePiece(db, room.boards, room.players[0].account_id, room.players[1].account_id);
  await db.prepare(`
    INSERT INTO challenge_rounds (challenge_id, round_no, piece_id, title_bonus_seat)
    SELECT id, ?, ?, 0 FROM challenges WHERE id = ? AND expires_at > ?
    ON CONFLICT (challenge_id, round_no) DO NOTHING
  `).bind(room.round + 1, piece.id, room.id, now).run();
  return roomResponse(await readRoom(db, room.id, now), tokenHash);
}

async function saveTurn(db, room, player, guesses, status, now) {
  const valid = 'EXISTS (SELECT 1 FROM challenges WHERE id = ? AND expires_at > ?)';
  const prefix = player.seat === 1 ? 'host' : 'guest';
  const update = room.legacy
    ? `UPDATE challenge_players SET guesses = ?, status = ?
       WHERE challenge_id = ? AND seat = ? AND guesses = ? AND status = 'playing'`
    : `UPDATE challenge_rounds SET ${prefix}_guesses = ?, ${prefix}_status = ?
       WHERE challenge_id = ? AND round_no = ? AND ${prefix}_guesses = ? AND ${prefix}_status = 'playing'`;
  await db.prepare(update + ' AND ' + valid).bind(JSON.stringify(guesses), status, room.id,
    room.legacy ? player.seat : room.round, JSON.stringify(player.guesses), room.id, now).run();
  return readRoom(db, room.id, now);
}

async function claimTitle(db, room, player, answer, now) {
  if (room.bonusSeat === player.seat) return roomResponse(room, player.token_hash);
  const opponent = room.players.find(p => p.seat !== player.seat);
  const closed = () => error('The title bonus is closed for this round.', 409);
  if (room.bonusSeat !== 0 || player.status !== 'won' || opponent?.status !== 'playing') return closed();
  if (typeof answer !== 'string' || !answer.trim() || answer.length > 200) {
    return error('Enter a piece title of up to 200 characters.', 400);
  }
  const host = player.seat === 1;
  const condition = `challenge_id = ? AND round_no = ? AND title_bonus_seat = 0
      AND host_status = ? AND guest_status = ?
      AND EXISTS (SELECT 1 FROM challenges WHERE id = ? AND expires_at > ?)`;
  const args = [room.id,room.round,host ? 'won' : 'playing',host ? 'playing' : 'won',room.id,now];
  const correct = matchesPieceTitle(piecesById.get(room.pieceId), answer);
  const submission = crypto.randomUUID();
  const insert = db.prepare(`
    INSERT INTO title_guesses(room,round_no,seat,answers,submission)
    SELECT challenge_id,round_no,?,json_array(?),? FROM challenge_rounds WHERE ${condition}
    ON CONFLICT(room,round_no,seat) DO UPDATE SET submission=excluded.submission, answers=json_insert(answers,'$[#]',?)
    WHERE json_array_length(answers) < ? RETURNING json_array_length(answers) AS used
  `).bind(player.seat,answer.trim(),submission,...args,answer.trim(),titleLimit);
  if (!correct) {
    const miss = await insert.first();
    if (!miss) return closed();
    return error(miss.used === titleLimit ? 'No title guesses left.' : 'That title didn’t match.',422);
  }
  // Award the point only when this submission actually took an available slot.
  await db.batch([insert, db.prepare(`
    UPDATE challenge_rounds SET title_bonus_seat = ? WHERE ${condition} AND EXISTS (
      SELECT 1 FROM title_guesses WHERE room=? AND round_no=? AND seat=? AND submission=?
    )
  `).bind(player.seat,...args,room.id,room.round,player.seat,submission)]);
  const latest = await readRoom(db, room.id, now);
  if (latest && latest.boards[room.round - 1].bonusSeat !== player.seat) return closed();
  return roomResponse(latest, player.token_hash);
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
  const latest = await saveTurn(db, room, player, [...player.guesses, composerId], status, now);
  const current = latest?.boards[room.round - 1].players.find(entry => entry.seat === player.seat);
  if (current && current.guesses[turn - 1] !== composerId) {
    return error('Your round has changed. Check the board and try again.', 409);
  }
  return roomResponse(latest, player.token_hash);
}

async function chat(db, id, tokenHash, now, method, data) {
  const player = await db.prepare(`
    SELECT p.seat FROM challenge_players p JOIN challenges c ON c.id = p.challenge_id
    WHERE c.id = ? AND c.expires_at > ? AND p.token_hash = ?
  `).bind(id, now, tokenHash).first();
  if (!player) return error('Chat is available only to players in an active challenge.', 403);

  try { return await chatMessages(db,id,player,method,data); }
  catch (err) {
    if (!/no such table: challenge_messages/i.test(err.message)) throw err;
    await db.prepare(`CREATE TABLE IF NOT EXISTS challenge_messages (
    id INTEGER PRIMARY KEY,
    challenge_id TEXT NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
    seat INTEGER NOT NULL CHECK (seat IN (1, 2)),
    client_id TEXT NOT NULL,
    body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
    UNIQUE (challenge_id, seat, client_id)
)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS challenge_messages_by_room ON challenge_messages (challenge_id, id)`).run();
    return chatMessages(db,id,player,method,data);
  }
}

async function chatMessages(db,id,player,method,data) {
  if (method === 'POST') {
    const body = typeof data?.body === 'string' ? data.body.trim() : '';
    if (!body || body.length > 500 || !uuid.test(data?.clientId || '')) {
      return error('Enter a message of up to 500 characters.', 400);
    }
    await db.prepare(`
      INSERT INTO challenge_messages (challenge_id, seat, client_id, body) VALUES (?, ?, ?, ?)
      ON CONFLICT (challenge_id, seat, client_id) DO NOTHING
    `).bind(id, player.seat, data.clientId, body).run();
  }
  const { results } = await db.prepare(`
    SELECT id, seat, body FROM challenge_messages WHERE challenge_id = ? ORDER BY id DESC LIMIT 50
  `).bind(id).all();
  return json({ messages: results.reverse().map(m => ({ id: m.id, mine: m.seat === player.seat, body: m.body })) });
}

// A vote supplies a fresh seat token. Both votes and the new match are
// committed in one D1 batch, so retries never create a second game.
async function rematch(db, id, tokenHash, now, request, data) {
  const player = await db.prepare(`SELECT seat, account_id FROM challenge_players p
    JOIN challenges c ON c.id=p.challenge_id WHERE c.id=? AND c.expires_at>? AND p.token_hash=?`)
    .bind(id,now,tokenHash).first();
  if (!player) return error('This seat is no longer available.',403);
  const mine = player.seat === 1 ? 'host' : 'guest';
  const other = player.seat === 1 ? 'guest' : 'host';
  const status = async () => {
    const row = await db.prepare(`SELECT next_room, host_hash, guest_hash FROM rematches WHERE room=?`).bind(id).first();
    const voted = Boolean(row?.[mine + '_hash']);
    const invited = Boolean(row?.[other + '_hash']);
    return json({voted,invited,nextRoom:voted && invited ? row.next_room : null});
  };
  if (request.method === 'GET') {
    try { return await status(); }
    catch (err) {
      if (!/no such table: rematches/i.test(err.message)) throw err;
      return json({voted:false,invited:false,nextRoom:null});
    }
  }
  const room = await readRoom(db,id,now);
  if (!room || room.round !== room.total || !completed(room)) return error('Finish the match first.',409);
  if (data?.cancel !== true && !uuid.test(data?.token || '')) return error('Invalid rematch request.',400);
  await db.prepare(`CREATE TABLE IF NOT EXISTS rematches (
    room TEXT PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE,
    next_room TEXT NOT NULL UNIQUE, host_hash TEXT, guest_hash TEXT, host_id INTEGER, guest_id INTEGER
  )`).run();
  if (data.cancel) {
    await db.prepare(`UPDATE rematches SET ${mine}_hash=NULL, ${mine}_id=NULL
      WHERE room=? AND ${other}_hash IS NULL`).bind(id).run();
    return status();
  }
  const account = await currentAccount(request,db);
  const accountId = account?.id === player.account_id ? player.account_id : null;
  const piece = await choosePiece(db, room.boards, room.players[0].account_id, room.players[1].account_id);
  const ready = 'room=? AND host_hash IS NOT NULL AND guest_hash IS NOT NULL';
  await db.batch([
    db.prepare(`INSERT INTO rematches(room,next_room) VALUES(?,?) ON CONFLICT(room) DO NOTHING`)
      .bind(id,crypto.randomUUID()),
    db.prepare(`UPDATE rematches SET ${mine}_hash=?, ${mine}_id=? WHERE room=? AND ${mine}_hash IS NULL`)
      .bind(await hashToken(data.token),accountId,id),
    db.prepare(`INSERT INTO challenges(id,piece_id,expires_at)
      SELECT next_room,?,? FROM rematches WHERE ${ready} ON CONFLICT(id) DO NOTHING`)
      .bind(piece.id,now+roomLifetime,id),
    db.prepare(`INSERT INTO challenge_rounds(challenge_id,round_no,piece_id,title_bonus_seat)
      SELECT next_room,1,?,0 FROM rematches WHERE ${ready} ON CONFLICT DO NOTHING`).bind(piece.id,id),
    ...(room.casual ? [db.prepare(`INSERT INTO casual_rooms(room)
      SELECT next_room FROM rematches WHERE ${ready} ON CONFLICT DO NOTHING`).bind(id)] : []),
    ...['host','guest'].map((side,index) => db.prepare(`INSERT INTO challenge_players(challenge_id,seat,token_hash,account_id)
      SELECT next_room,?,${side}_hash,${side}_id FROM rematches WHERE ${ready} ON CONFLICT(challenge_id,seat) DO NOTHING`)
      .bind(index+1,id))
  ]);
  return status();
}

async function handleChallenge({ request, env, params }) {
  const [id, action, ...rest] = params.route || [];
  const method = request.method;
  const group = id?.startsWith('g-') && uuid.test(id.slice(2));
  const isRoom = id && (group || uuid.test(id)) && !rest.length;
  const isCreate = id === 'create' && !action && !rest.length && method === 'POST';
  const isRematch = isRoom && action === 'rematch' && ['GET','POST'].includes(method);
  const isChat = isRoom && action === 'chat' && ['GET', 'POST'].includes(method);
  const isRead = isRoom && (!action || action === 'preview') && method === 'GET';
  const isAction = isRoom && method === 'POST' && (['join', 'guess', 'forfeit', 'next', 'title'].includes(action) || (group && ['start','leave','close'].includes(action)));
  if (!isCreate && !isRead && !isAction && !isChat && !isRematch) return error('Unknown challenge route.', 404);
  if (!env.CHALLENGE_DB) return error('Multiplayer is unavailable until its database is connected.', 503);

  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !uuid.test(token)) return error('A valid player token is required.', 401);

  let data;
  if (isCreate || ((isChat || isRematch) && method === 'POST') || ['guess', 'next', 'title', 'close'].includes(action) || (action === 'forfeit' && request.body)) {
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
    if (group || (isCreate && typeof data?.id === 'string' && data.id.startsWith('g-') && uuid.test(data.id.slice(2)))) {
      const account = isCreate || action === 'join' ? await currentAccount(request,db) : null;
      return await groupGame({ db, id: isCreate ? data.id : id, action: isCreate ? 'create' : action,
        method, hash: tokenHash, account, now, data: data || {}, json, error });
    }
    if (isCreate) {
      if (typeof data?.id !== 'string' || !uuid.test(data.id)) return error('Invalid challenge ID.', 400);
      return await createRoom(db, data.id, tokenHash, now, await currentAccount(request, db), data.friend, data.casual);
    }
    if (isRematch) return await rematch(db,id,tokenHash,now,request,data);
    if (isChat) return await chat(db, id, tokenHash, now, method, data);
    if (action === 'join') return await joinRoom(db, id, tokenHash, now, await currentAccount(request, db));

    const room = await readRoom(db, id, now);
    if (room && action === 'preview') {
      const host = room.players.find(p => p.seat === 1);
      return json({mode: room.casual ? 'casual' : room.legacy || host?.account_id == null ? 'guest' : 'rated'});
    }
    if (isRead || !room) return roomResponse(room, tokenHash);
    const player = room.players.find(entry => entry.token_hash === tokenHash);
    if (!player) return roomResponse(room, tokenHash);
    if (!room.legacy && data?.round !== room.round) {
      if (action === 'next' && data?.round === room.round - 1) return roomResponse(room, tokenHash);
      return error('The round has changed. Refresh to sync your board.', 409);
    }
    if (action === 'title') return await claimTitle(db, room, player, data?.title, now);
    if (action === 'next') return await advance(db, room, tokenHash, now);
    if (action === 'guess') return await submitGuess(db, room, player, data?.composerId, data?.turn, now);
    if (player.status !== 'playing') return roomResponse(room, tokenHash);
    const latest = await saveTurn(db, room, player, player.guesses, 'lost', now);
    if (latest?.round === room.round && latest.players.find(p => p.seat === player.seat).status === 'playing') {
      return error('Your board has changed. Try again.', 409);
    }
    return roomResponse(latest, tokenHash);
  } catch (problem) {
    console.error('Challenge database request failed', problem);
    return error('Multiplayer is temporarily unavailable. Try again shortly.', 503);
  }
}

export async function onRequest(context) {
  const response = await handleChallenge(context);
  const headers = context.request.headers;
  if (!response.ok) return response;
  const room = await response.clone().json();
  if (room.result && !room.ranked) return json({...room,elo:null});
  if (room.result && room.total === matchLength) {
    const seatHash = await hashToken(headers.get('Authorization').slice(7));
    // The server's final verdict already includes round wins and title bonuses.
    // A repeat read or retried final turn records the match only once.
    const db = context.env.CHALLENGE_DB;
    await db.prepare(`
      INSERT INTO ranked_matches(room,host,guest,winner)
      SELECT h.challenge_id,h.account_id,g.account_id,
        CASE WHEN ?='draw' THEN NULL
             WHEN (h.token_hash=?)=(?='win') THEN h.account_id ELSE g.account_id END
      FROM challenge_players h JOIN challenge_players g ON g.challenge_id=h.challenge_id
      WHERE h.challenge_id=? AND h.seat=1 AND g.seat=2
        AND h.account_id IS NOT NULL AND g.account_id IS NOT NULL
      ON CONFLICT(room) DO NOTHING
    `).bind(room.result,seatHash,room.result,room.id).run();
    await syncRatings(db);
    const {results} = await db.prepare(`SELECT e.rating,e.delta,p.token_hash=? AS mine
      FROM elo_history e JOIN challenge_players p ON p.challenge_id=e.room AND p.account_id=e.account_id
      WHERE e.room=?`).bind(seatHash,room.id).all();
    const mine = results.find(r => r.mine);
    const opponent = results.find(r => !r.mine);
    room.elo = mine && opponent ? {rating:mine.rating,delta:mine.delta,opponent:opponent.rating} : null;
    return json(room);
  }
  if (headers.has('X-Cadenza-UI') || headers.get('Sec-Fetch-Dest') !== 'empty') return response;

  // Older clients would reveal the title before the bonus was settled.
  if (room.titleBonus === 'open' || room.titleBonus === 'waiting') {
    return error('Composer saved. Reload this page to enter the piece title. Your seat and guesses are saved.', 428);
  }
  return response;
}
