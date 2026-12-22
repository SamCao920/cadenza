(function () {
  'use strict';

  const { COMPOSER_MAP, CURATED_PIECES, MAX_GUESSES, pickPiece } = globalThis.CadenzaCatalog;
  const pieces = new Map(CURATED_PIECES.map(piece => [piece.id, piece]));
  const dayMs = 86400000;
  const setlistLengths = [25, 15, 8];
  const statsKey = 'cadenza_setlist_best_v1';
  const sessionRecords = new Map();

  function read(key) {
    if (sessionRecords.has(key)) return JSON.parse(sessionRecords.get(key));
    let value;
    try { value = localStorage.getItem(key); } catch {}
    try { return JSON.parse(value ?? 'null'); } catch { return null; }
  }

  function write(key, value) {
    const record = JSON.stringify(value);
    try { localStorage.setItem(key, record); sessionRecords.delete(key); } catch { sessionRecords.set(key, record); }
  }

  function drawPiece(pool) {
    const key = 'cadenza_recordings_v1';
    const saved = read(key);
    const history = Array.isArray(saved) ? saved.filter(file => typeof file === 'string') : [];
    const piece = pickPiece(pool, Math.random, history);
    write(key, [piece.commonsFile, ...history.filter(file => file !== piece.commonsFile)].slice(0, 1500));
    return piece;
  }

  function dayKey(day) {
    return 'cadenza_daily_v1_' + day;
  }

  function newRound(pieceId) {
    return { pieceId, guesses: [], status: 'playing' };
  }

  function validRound(round) {
    if (!round || !pieces.has(round.pieceId) || !['playing', 'won', 'lost'].includes(round.status)) return false;
    if (!Array.isArray(round.guesses) || round.guesses.length > MAX_GUESSES) return false;
    if (new Set(round.guesses).size !== round.guesses.length || !round.guesses.every(id => Object.hasOwn(COMPOSER_MAP, id))) return false;

    const target = pieces.get(round.pieceId).composerId;
    if (round.status === 'won') return round.guesses.indexOf(target) === round.guesses.length - 1 && round.guesses.length > 0;
    return !round.guesses.includes(target) && (round.status === 'lost' || round.guesses.length < MAX_GUESSES);
  }

  function dailyPieceId(day) {
    // Preserve published puzzles through the UTC day of the selection change.
    if (day <= Date.UTC(2026, 11, 5) / dayMs) {
      const slot = ((day * 37 + 17) % 100 + 100) % 100 + 1;
      return 'q' + String(slot).padStart(3, '0');
    }
    // One Baroque day per six-day block. Vary its position, then walk each
    // pool without repeats (37 is coprime to both pool sizes, 28 and 81).
    const offset = day - Date.UTC(2026, 11, 6) / dayMs;
    const block = Math.floor(offset / 6);
    const position = offset % 6;
    const baroquePosition = ((Math.imul(block + 1, 2654435761) >>> 0) >>> 16) % 6;
    const baroque = position === baroquePosition;
    const pool = CURATED_PIECES.filter(piece =>
      (COMPOSER_MAP[piece.composerId].period === 'Baroque') === baroque);
    const index = baroque ? block : block * 5 + position - Number(position > baroquePosition);
    return pool[(index * 37 + 17) % pool.length].id;
  }

  function daily(now = Date.now()) {
    const day = Math.floor(now / dayMs);
    const date = new Date(day * dayMs).toISOString().slice(0, 10);
    const pieceId = dailyPieceId(day);
    const key = dayKey(day);
    const saved = read(key);
    const round = validRound(saved) && saved.pieceId === pieceId ? saved : newRound(pieceId);
    return { mode: 'daily', day, date, key, index: 0, rounds: [round] };
  }

  function setlist(restart = false) {
    const key = 'cadenza_setlist_v1';
    const saved = restart ? null : read(key);
    if (Array.isArray(saved?.rounds) && saved.rounds.length === setlistLengths.length &&
        saved.rounds.every(validRound) && Number.isInteger(saved.index) &&
        saved.index >= 0 && saved.index < setlistLengths.length &&
        saved.rounds.every((round, index) => index === saved.index || (round.status === 'playing') === (index > saved.index))) {
      return { mode: 'setlist', key, index: saved.index, rounds: saved.rounds };
    }

    let pool = CURATED_PIECES.slice();
    const rounds = setlistLengths.map(() => {
      const piece = drawPiece(pool);
      pool = pool.filter(candidate => candidate.composerId !== piece.composerId);
      return newRound(piece.id);
    });
    const run = { mode: 'setlist', key, index: 0, rounds };
    persist(run);
    return run;
  }

  function currentPiece(run) {
    const piece = pieces.get(run.rounds[run.index].pieceId);
    return run.mode === 'daily' ? piece : { ...piece, excerptDuration: setlistLengths[run.index] };
  }

  function totals(run) {
    let solved = 0;
    let points = 0;
    for (const round of run.rounds) {
      if (round.status !== 'won') continue;
      solved += 1;
      points += MAX_GUESSES + 1 - round.guesses.length;
    }
    return { solved, points, maximum: run.rounds.length * MAX_GUESSES };
  }

  function complete(run) {
    return run.rounds.every(round => round.status !== 'playing');
  }

  function bestSetlist() {
    const score = read(statsKey);
    return Number.isInteger(score) && score >= 0 && score <= setlistLengths.length * MAX_GUESSES ? score : 0;
  }

  function persist(run) {
    if (run.mode === 'daily') {
      write(run.key, run.rounds[0]);
      return;
    }
    write(run.key, { index: run.index, rounds: run.rounds });
    if (complete(run)) write(statsKey, Math.max(bestSetlist(), totals(run).points));
  }

  function dailyStreak(run) {
    const today = run.rounds[0].status;
    if (today === 'lost') return 0;
    let streak = today === 'won' ? 1 : 0;
    for (let day = run.day - 1; read(dayKey(day))?.status === 'won'; day -= 1) streak += 1;
    return streak;
  }

  globalThis.CadenzaModes = {
    drawPiece, daily, setlist, currentPiece, totals, complete, persist, bestSetlist, dailyStreak
  };
})();
