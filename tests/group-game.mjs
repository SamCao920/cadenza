import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/challenges/[[route]].js';

function setup() {
  const sql = new DatabaseSync(':memory:');
  function prepare(query, args = []) {
    const stmt = sql.prepare(query);
    return {
      bind: (...values) => prepare(query, values), first: () => stmt.get(...args),
      all: () => ({ results: stmt.all(...args) }), run: () => stmt.run(...args)
    };
  }
  const tokens = Array.from({length:6}, () => crypto.randomUUID());
  const id = 'g-' + crypto.randomUUID();
  return async (seat, action, data, status = 200) => {
    const route = action === 'create' ? ['create'] : action ? [id,action] : [id];
    const method = !action || action === 'preview' || (action === 'chat' && !data) ? 'GET' : 'POST';
    const request = new Request('https://example.com/' + route.join('/'), {
      method, headers: { Authorization: 'Bearer ' + tokens[seat], 'X-Cadenza-UI': 'test' },
      body: JSON.stringify(action === 'create' ? {id} : data)
    });
    const res = await onRequest({request, params:{route}, env:{CHALLENGE_DB:{prepare}}});
    const result = await res.json();
    assert.equal(res.status,status,action + ' ' + result.error);
    assert.ok(!JSON.stringify(result).includes('"hash"'));
    return result;
  };
}

test('five simultaneous seats, private guesses, chat, bonuses and final scores', async () => {
  const call = setup();
  assert.equal((await call(0,'create')).lobby,true);
  await call(0,'start',undefined,409);
  await call(5,undefined,undefined,403);
  assert.equal((await call(5,'preview')).mode,'group');
  await Promise.all([1,2,3,4].map(i => call(i,'join')));
  assert.equal((await call(2,'join')).standings.length,5);
  await call(5,'join',undefined,409);
  await call(1,'start',undefined,409);
  await call(2,'chat',{body:'hello',clientId:crypto.randomUUID()});
  assert.equal((await call(0,'chat')).messages[0].body,'hello');
  let state = await call(0,'start');
  const used = new Set();
  for (let round = 1; round <= 5; round++) {
    const piece = globalThis.CadenzaCatalog.CURATED_PIECES.find(p => p.id === state.pieceId);
    used.add(piece.composerId);
    assert.equal((await call(4)).pieceId,piece.id);
    const correct = {round,turn:1,composerId:piece.composerId};
    assert.equal((await call(0,'guess',correct)).titleBonus,'open');
    assert.deepEqual((await call(1)).standings[0].guesses,[]);
    if (round === 1) {
      for (let i=0; i<3; i++) await call(0,'title',{round,title:'wrong'},422);
      await call(0,'title',{round,title:piece.title},409);
    } else await call(0,'title',{round,title:piece.title});
    assert.equal((await call(1,'guess',correct)).standings[0].guesses.length,1);
    await call(0,'next',{round},409);
    await Promise.all([2,3,4].map(i => call(i,'forfeit',{round})));
    assert.deepEqual((await call(4)).history.at(-1).others,[]);
    state = round < 5 ? await call(0,'next',{round}) : await call(0);
  }
  assert.equal(used.size,5);
  assert.equal(state.result,'win');
  assert.deepEqual(state.standings.map(p => p.score),[9,5,0,0,0]);
  assert.equal(state.elo,null);
  assert.equal((await call(1)).result,'loss');
});

test('host handoff, early start and leaving a group', async () => {
  const call = setup();
  await call(0,'create');
  await call(1,'join');
  await call(2,'join');
  await call(0,'leave');
  assert.equal((await call(1)).host,true);
  await call(1,'start');
  await call(3,'join',undefined,409);
  await call(2,'leave');
  assert.equal((await call(1)).result,'win');
});

test('only a finished player can close a stalled round after three minutes', async t => {
  const call = setup();
  await call(0,'create');
  await call(1,'join');
  await call(2,'join');
  await call(0,'start');
  await call(1,'forfeit',{round:1});
  await call(1,'close',{round:1},409);
  const later = Date.now() + 181000;
  t.mock.method(Date,'now',() => later);
  await call(2,'close',{round:1},409);
  assert.equal((await call(1)).canClose,true);
  assert.equal((await call(1,'close',{round:1})).roundResult,true);
  assert.equal((await call(2,'next',{round:1})).you.status,'playing');
});
