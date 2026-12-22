import '../catalog.js';
import { matchesPieceTitle } from './piece-titles.js';

const { CURATED_PIECES, COMPOSER_MAP, MAX_GUESSES, pickPiece } = globalThis.CadenzaCatalog;
const pieces = new Map(CURATED_PIECES.map(p => [p.id, p]));
const total = 5;
const full = 5;
const waitMs = 180000;
const done = board => board.turns.every(t => t.status !== 'playing');
const names = turn => turn.guesses.map(id => COMPOSER_MAP[id].name);
const solved = turn => turn.status === 'won';
const canClaim = (board, turn) => solved(turn) && board.bonus == null && !done(board) &&
  board.turns.filter(solved).length === 1;

async function deal(db, game) {
  const used = new Set(game.boards.map(b => pieces.get(b.pieceId).composerId));
  const recent = await db.prepare(`SELECT json_extract(value,'$.pieceId') AS piece FROM
    (SELECT rowid AS seq, state FROM group_games ORDER BY rowid DESC LIMIT 16), json_each(state,'$.boards')
    ORDER BY seq DESC, json_each.key DESC LIMIT 60`).all();
  const history = [...new Set(recent.results.map(r => pieces.get(r.piece)?.commonsFile))];
  const piece = pickPiece(CURATED_PIECES.filter(p => !used.has(p.composerId)), Math.random, history);
  game.boards.push({ started: Date.now(), pieceId: piece.id, turns: game.players.map(p => ({
    guesses: [], titles: [], status: p.left ? 'lost' : 'playing'
  })) });
}

// Only expose the viewer's answers until they solve the composer.
function canClose(board, me) {
  return board && !done(board) && board.turns[me].status !== 'playing' && Date.now() - board.started >= waitMs;
}

function view(id, game, me) {
  const { players, boards } = game;
  const scores = players.map(() => 0);
  const board = boards.at(-1);
  const you = board?.turns[me];
  const history = boards.filter(done).map(b => {
    const best = Math.min(...b.turns.filter(solved).map(t => t.guesses.length));
    const winners = [];
    b.turns.forEach((t, i) => {
      if (solved(t) && t.guesses.length === best) {
        scores[i]++;
        winners.push(players[i].name);
      }
      if (i === b.bonus) scores[i]++;
    });
    const mine = b.turns[me];
    return {
      pieceId: b.pieceId, composer: COMPOSER_MAP[pieces.get(b.pieceId).composerId].name,
      you: solved(mine) ? mine.guesses.length : null, myGuesses: names(mine), myTitles: mine.titles,
      others: solved(mine) ? b.turns.flatMap((t,i) => i === me ? [] :
        [{ name: players[i].name, guesses: names(t), titles: t.titles }]) : [],
      winners, titleWinner: players[b.bonus]?.name
    };
  });
  const standings = players.map((p,i) => ({
    name: p.name, mine: i === me, score: scores[i], left: !!p.left,
    finished: !!board && board.turns[i].status !== 'playing',
    guesses: board && solved(you) && i !== me ? names(board.turns[i]) : []
  }));
  const leaders = standings.filter(p => !p.left && !standings.some(q => !q.left && q.score > p.score));
  const ended = history.length === total || (board && players.filter(p => !p.left).length < 2);
  return {
    group: true, casual: true, ranked: false, id, total, round: boards.length, lobby: !board,
    host: me === 0, canClose: !!canClose(board,me), standings, history, pieceId: board?.pieceId,
    you: you ? { guesses: you.guesses, status: you.status } : { guesses: [], status: 'waiting' },
    titleRemaining: 3 - (you?.titles.length || 0),
    titleBonus: board && canClaim(board, you) ? (you.titles.length < 3 ? 'open' : 'exhausted')
      : board?.bonus === me ? 'earned' : 'closed',
    roundResult: !!board && done(board),
    result: ended ? (!leaders.some(p => p.mine) ? 'loss' : leaders.length > 1 ? 'draw' : 'win') : null,
    leaders: leaders.map(p => p.name)
  };
}

export async function groupGame({ db, id, action, method, hash, account, now, data, json, error }) {
  if (action === 'create') {
    await db.prepare(`CREATE TABLE IF NOT EXISTS group_games (
      id TEXT PRIMARY KEY, expires INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL
    )`).run();
    await db.prepare('DELETE FROM group_games WHERE expires <= ?').bind(now).run();
    const host = { hash, name: account?.handle || 'Player 1', account: account?.id };
    await db.prepare('INSERT OR IGNORE INTO group_games(id,expires,state) VALUES(?,?,?)')
      .bind(id, now + 604800000, JSON.stringify({ players: [host], boards: [], chat: [] })).run();
  }
  // A simultaneous join, guess or chat must never overwrite another seat's update.
  for (let attempt = 0; attempt < 10; attempt++) {
    const row = await db.prepare('SELECT state,version FROM group_games WHERE id=? AND expires>?').bind(id,now).first();
    if (!row) return error('This group has expired.',404);
    const game = JSON.parse(row.state);
    const { players, boards, chat } = game;
    const board = boards.at(-1);
    let me = players.findIndex(p => p.hash === hash);
    if (action === 'preview') return json({ mode: 'group' });
    let missed = false;
    if (action === 'join' && me < 0) {
      if (board || players.length >= full) return error('This group is full or already playing.',409);
      if (account && players.some(p => p.account === account.id)) return error('Already joined on another device.',409);
      me = players.length;
      let name = account?.handle || 'Player ' + (me + 1);
      while (players.some(p => p.name === name)) name += '·';
      players.push({ hash, name, account: account?.id });
    } else {
      if (me < 0 || players[me].left) return error('Join this group first.',403);
      if (!action || ['create','join'].includes(action)) return json(view(id,game,me));
      if (action === 'chat') {
        const messages = () => json({ messages: chat.map(({id, name, body, sender}) => ({id,name,body,mine: sender === hash})) });
        if (method === 'GET') return messages();
        if (typeof data.body !== 'string' || !data.body.trim() || data.body.length > 500 || typeof data.clientId !== 'string' || data.clientId.length > 64)
          return error('Invalid message.',400);
        if (chat.some(m => m.sender === hash && m.clientId === data.clientId)) return messages();
        if (chat.some(m => m.sender === hash && now - m.time < 750)) return error('Wait a moment before sending again.',429);
        chat.push({ id: (chat.at(-1)?.id || 0) + 1, sender: hash, name: players[me].name,
          body: data.body.trim(), time: now, clientId: data.clientId });
        if (chat.length > 50) chat.shift();
      } else if (action === 'leave') {
        if (!board) players.splice(me,1);
        else {
          players[me].left = true;
          if (board.turns[me].status === 'playing') board.turns[me].status = 'lost';
          if (players.filter(p => !p.left).length < 2)
            for (const t of board.turns) if (t.status === 'playing') t.status = 'lost';
        }
      } else if (action === 'start') {
        if (me !== 0 || board || players.length < 2) return error('Only the host can start with 2 to 5 players.',409);
        await deal(db,game);
      } else {
        if (!board || data.round !== boards.length || view(id,game,me).result) return error('Refresh to sync this round.',409);
        const turn = board.turns[me];
        const piece = pieces.get(board.pieceId);
        if (action === 'close') {
          if (!canClose(board,me)) return error('This round cannot close yet.',409);
          for (const t of board.turns) if (t.status === 'playing') t.status = 'lost';
        } else if (action === 'next') {
          if (!done(board)) return error('Wait for everyone to finish.',409);
          await deal(db,game);
        } else if (action === 'title') {
          if (!canClaim(board,turn) || turn.titles.length >= 3) return error('Title bonus closed.',409);
          if (typeof data.title !== 'string' || !data.title.trim() || data.title.length > 200) return error('Invalid title.',400);
          turn.titles.push(data.title.trim());
          if (matchesPieceTitle(piece,data.title)) board.bonus = me;
          else missed = true;
        } else if (turn.status !== 'playing') return error('Your round is finished.',409);
        else if (action === 'forfeit') turn.status = 'lost';
        else if (action === 'guess') {
          const guess = data.composerId;
          if (typeof guess !== 'string' || !Object.hasOwn(COMPOSER_MAP,guess) || turn.guesses.includes(guess) ||
              data.turn !== turn.guesses.length + 1) return error('Choose a different composer.',409);
          turn.guesses.push(guess);
          if (guess === piece.composerId) turn.status = 'won';
          else if (turn.guesses.length === MAX_GUESSES) turn.status = 'lost';
        } else return error('Unknown group action.',404);
      }
    }
    const saved = await db.prepare('UPDATE group_games SET state=?, version=version+1 WHERE id=? AND version=? RETURNING version')
      .bind(JSON.stringify(game),id,row.version).first();
    if (!saved) continue;
    if (missed) return error('That title didn’t match.',422);
    if (action === 'leave') return json({left:true});
    if (action === 'chat') return groupGame({db,id,action,method:'GET',hash,now,json,error});
    return json(view(id,game,me));
  }
  return error('The group changed. Try again.',409);
}
