import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { onRequest as account } from '../functions/api/account/[[route]].js';
import { onRequest as challenge } from '../functions/api/challenges/[[route]].js';
import { digest } from '../lib/account-session.js';

test('accounts, mutual friendships and durable ranked match results', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON');
  for (const f of readdirSync('db/migrations').sort()) sql.exec(readFileSync('db/migrations/' + f, 'utf8'));
  function prepare(query, args = []) {
    const stmt = sql.prepare(query);
    return {
      bind: (...values) => prepare(query, values),
      all: () => ({ results: stmt.all(...args) }), first: () => stmt.get(...args), run: () => stmt.run(...args)
    };
  }
  const env = { CHALLENGE_DB: { prepare, batch: stmts => stmts.map(stmt => stmt.all()) },
    GITHUB_CLIENT_ID: 'client-id', GITHUB_CLIENT_SECRET: 'secret' };
  const origin = 'https://cadenza.example';
  function call(handler, path, { token, cookie, data, method, search = '', requestOrigin = origin } = {}) {
    return handler({ env, params: { route: path.split('/') }, request: new Request(origin + '/' + path + search, {
      method: method || (data === undefined ? 'GET' : 'POST'),
      headers: { Origin: requestOrigin, Cookie: cookie || '', Authorization: 'Bearer ' + token, 'X-Cadenza-UI': 'test' },
      body: data === undefined ? undefined : JSON.stringify(data)
    }) });
  }
  const login = await call(account, 'login');
  const authUrl = new URL(login.headers.get('Location'));
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
  const stateCookie = login.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await call(account, 'callback', { cookie: stateCookie, search: '?state=wrong' })).status, 400);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => Response.json(String(url).includes('access_token') ? { access_token: 'provider' } : { id: 1, login: 'Alice' });
  let session;
  try {
    const result = await call(account, 'callback', { cookie: stateCookie,
      search: '?code=test&state=' + authUrl.searchParams.get('state') });
    assert.equal(result.status,303);
    session = result.headers.getSetCookie().find(c => c.startsWith('__Host-cadenza=')).split(';')[0];
  } finally { globalThis.fetch = originalFetch; }
  const bob = '__Host-cadenza=bob-session';
  sql.exec("INSERT INTO accounts VALUES(2,'Bob')");
  sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await digest('bob-session'),2,Date.now()+60000);
  const profile = async cookie => (await call(account,'profile',{cookie})).json();
  assert.equal((await profile(session)).handle,'Alice');
  const friend = (cookie,action,handle) => call(account,'friends',{cookie,data:{action,handle}});
  assert.equal((await friend(session,'request','bob')).status,200);
  assert.equal((await profile(bob)).friends[0].outgoing,0);
  await friend(session,'accept','Bob');
  assert.equal((await profile(bob)).friends[0].accepted,0);
  await friend(bob,'accept','Alice');
  assert.equal((await profile(bob)).friends[0].accepted,1);
  const id=crypto.randomUUID(), host=crypto.randomUUID(), guest=crypto.randomUUID();
  assert.equal((await call(challenge,'create',{token:host,cookie:session,data:{id}})).status,200);
  assert.equal((await call(challenge,id+'/join',{token:guest,cookie:bob,method:'POST'})).status,200);
  sql.prepare("UPDATE challenge_rounds SET piece_id='q109' WHERE challenge_id=? AND round_no=1").run(id);
  for (let round=1;round<=5;round++) {
    const pieceId=(await (await call(challenge,id,{token:host})).json()).pieceId;
    const composerId=globalThis.CadenzaCatalog.CURATED_PIECES.find(p=>p.id===pieceId).composerId;
    await call(challenge,id+'/guess',{token:host,data:{round,turn:1,composerId}});
    if (round === 1) {
      const title = guess => call(challenge,id+'/title',{token:host,data:{round,title:guess}});
      assert.equal((await title('Symphony No. 8')).status,422);
      assert.equal((await (await title('Symphony No. 9')).json()).titleBonus,'earned');
    }
    const result=await (await call(challenge,id+'/forfeit',{token:guest,data:{round}})).json();
    if (round<5) await call(challenge,id+'/next',{token:guest,data:{round}});
    else assert.equal(result.result,'loss');
  }
  await call(challenge,id,{token:host});
  // A guest match still plays normally and cannot enter either leaderboard.
  const guestRoom = crypto.randomUUID();
  assert.equal((await call(challenge,'create',{token:host,data:{id:guestRoom}})).status,200);
  assert.equal((await call(challenge,guestRoom+'/join',{token:guest,cookie:bob,method:'POST'})).status,200);
  for (let round=1; round<=5; round++) {
    for (const token of [host,guest]) await call(challenge,guestRoom+'/forfeit',{token,data:{round}});
    if (round<5) await call(challenge,guestRoom+'/next',{token:host,data:{round}});
  }
  assert.equal(sql.prepare('SELECT count(*) AS n FROM ranked_matches').get().n,1);
  sql.exec('DELETE FROM challenges');
  const board=async (cookie,scope) => (await call(account,'standings',{cookie,search:'?scope='+scope})).json();
  const ranks=(await board(session,'friends')).rows;
  assert.deepEqual(ranks.map(p=>[p.handle,p.wins,p.played]),[['Alice',1,1],['Bob',0,1]]);
  await friend(session,'remove','Bob');
  assert.equal((await board(session,'friends')).rows.length,1);
  assert.equal((await board(null,'global')).rows.length,2);
  assert.equal((await call(account,'logout',{cookie:session,data:{},requestOrigin:'https://elsewhere.example'})).status,403);
  await call(account,'logout',{cookie:session,data:{}});
  assert.equal((await profile(session)).handle,null);
  delete env.GITHUB_CLIENT_ID;
  delete env.GITHUB_CLIENT_SECRET;
  const handle = 'Clara';
  const registration = await call(account,'register',{data:{handle}});
  assert.equal(registration.status,200);
  const {code} = await registration.json();
  const cookie = registration.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await profile(cookie)).handle,handle);
  assert.equal((await call(account,'register',{data:{handle:'clara'}})).status,409);
  assert.equal((await call(account,'register',{data:{handle:'Alice'}})).status,409);
  await call(account,'logout',{cookie,data:{}});
  assert.equal((await profile(cookie)).handle,null);
  assert.equal((await call(account,'code',{data:{handle,code:'incorrect'}})).status,401);
  assert.equal((await call(account,'code',{data:{handle:'Alice',code}})).status,401);
  const again = await call(account,'code',{data:{handle:'clara',code}});
  assert.equal(again.status,200);
  const signedIn = again.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await profile(signedIn)).handle,handle);
  assert.equal((await friend(signedIn,'request','Bob')).status,200);
  assert.equal((await friend(bob,'accept',handle)).status,200);
  assert.equal((await profile(signedIn)).friends[0].accepted,1);
  sql.close();
});
