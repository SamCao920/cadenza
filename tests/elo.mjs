import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { eloChange, ratingSql, syncRatings } from '../lib/elo.js';

test('equal opponents, draws and upsets', () => {
  assert.equal(eloChange(1200,1200,1),16);
  assert.equal(eloChange(1200,1200,0.5),0);
  assert.equal(eloChange(1200,1200,0),-16);
  assert.equal(eloChange(1000,1400,1),29);
  assert.equal(eloChange(1400,1000,1),3);
  assert.equal(eloChange(1000,1400,0.5),13);
  assert.equal(eloChange(1400,1000,0.5),-13);
});

test('historical backfill, overlapping syncs and stable per-match ratings', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE accounts(id INTEGER PRIMARY KEY);
    INSERT INTO accounts VALUES(1),(2),(3);
    CREATE TABLE ranked_matches(room TEXT PRIMARY KEY,host INTEGER,guest INTEGER,winner INTEGER);`);
  function prepare(query, args = []) {
    const stmt = sql.prepare(query);
    return {
      bind: (...values) => prepare(query,values),
      all: () => ({results:stmt.all(...args)}),
      run: () => stmt.run(...args)
    };
  }
  const db = {prepare};
  const add = sql.prepare('INSERT INTO ranked_matches VALUES(?,?,?,?)');
  const ratings = () => sql.prepare(`SELECT ${ratingSql('a.id')} AS rating FROM accounts a ORDER BY a.id`).all().map(r=>r.rating);
  add.run('z',1,2,1);
  add.run('a',2,1,null);
  await syncRatings(db);
  assert.deepEqual(ratings(),[1215,1185,1200]);
  add.run('third',3,1,3);
  await Promise.all([syncRatings(db),syncRatings(db)]);
  assert.deepEqual(ratings(),[1198,1185,1217]);
  for (let i=0;i<205;i++) add.run('older'+i,1,3,i%2?1:3);
  await Promise.all([syncRatings(db),syncRatings(db)]);
  await syncRatings(db);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM elo_history').get().n,416);
  assert.equal(sql.prepare("SELECT rating FROM elo_history WHERE room='z' AND account_id=1").get().rating,1216);
  assert.equal(ratings().reduce((a,b)=>a+b),3600);
  sql.close();
});
