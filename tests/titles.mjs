import test from 'node:test';
import assert from 'node:assert/strict';
import '../catalog.js';
import { matchesPieceTitle } from '../lib/piece-titles.js';

test('match full titles and identifying short titles without accepting other works', () => {
  const pieces = globalThis.CadenzaCatalog.CURATED_PIECES;
  for (const piece of pieces) assert(matchesPieceTitle(piece, piece.title), piece.title);
  const ninth = pieces.find(p => p.id === 'q109');
  for (const guess of ['Symphony No. 9', 'Symphony #9', 'Dvořák’s 9th Symphony', 'New World Symphony', 'Opus 95', 'Symphony 9 by Dvorak']) {
    assert(matchesPieceTitle(ninth, guess), guess);
  }
  for (const guess of ['Symphony No. 8','Symphony','9','Op. 96','Cello Concerto','']) {
    assert(!matchesPieceTitle(ninth, guess), guess);
  }
  for (const piece of pieces.filter(p => p.composerId === 'dvorak' && p !== ninth)) {
    assert(!matchesPieceTitle(piece, 'Symphony No. 9'));
  }
  assert(matchesPieceTitle(pieces.find(p => p.id === 'q091'), 'String Quartet 12'));
});
