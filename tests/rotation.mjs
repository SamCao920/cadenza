import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import '../catalog.js';

const { CURATED_PIECES: pool } = globalThis.CadenzaCatalog;
const script = readFileSync('modes.js', 'utf8');
function reload(localStorage) {
  const context = { CadenzaCatalog: globalThis.CadenzaCatalog, localStorage };
  runInNewContext(script, context);
  return context.CadenzaModes;
}

test('solo and setlists share a 60-recording cooldown across reloads and changing IDs', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const recent = [];
  function check(piece) {
    assert.ok(!recent.includes(piece.commonsFile));
    recent.unshift(piece.commonsFile);
    recent.splice(60);
  }
  for (let i = 0; i < 100; i++) {
    const modes = reload(storage);
    check(modes.drawPiece(pool.map((piece, j) => ({ ...piece, id: String(i+j) }))));
    const run = modes.setlist(true);
    for (const round of run.rounds) check(pool.find(p => p.id === round.pieceId));
    assert.equal(JSON.stringify(reload(storage).setlist()), JSON.stringify(run));
    assert.equal(modes.daily(1234).rounds[0].pieceId, reload(storage).daily(5678).rounds[0].pieceId);
  }
});

test('storage failures keep session rotation and a tiny pool recycles the oldest file', () => {
  const modes = reload({ getItem: () => '[]', setItem() { throw Error('quota'); } });
  const picks = Array.from({ length: 4 }, () => modes.drawPiece(pool.slice(0, 3)));
  assert.equal(new Set(picks.slice(0, 3)).size, 3);
  assert.equal(picks[3], picks[0]);
});
