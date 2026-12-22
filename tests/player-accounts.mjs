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
  assert.equal((await profile(session)).rating,1200);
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
  sql.exec('DROP TABLE challenge_messages');
  const chat = (token,data) => call(challenge,id+'/chat',{token,data});
  const message = {body:'hello',clientId:crypto.randomUUID()};
  assert.equal((await chat(host,message)).status,200);
  assert.equal((await chat(host,message)).status,200);
  const received = (await (await chat(guest)).json()).messages;
  assert.equal(received.length,1);
  assert.equal(received[0].body,'hello');
  assert.equal(received[0].mine,false);
  assert.equal((await chat(crypto.randomUUID())).status,403);
  sql.prepare("UPDATE challenge_rounds SET piece_id='q109' WHERE challenge_id=? AND round_no=1").run(id);
  for (let round=1;round<=5;round++) {
    const pieceId=(await (await call(challenge,id,{token:host})).json()).pieceId;
    const composerId=globalThis.CadenzaCatalog.CURATED_PIECES.find(p=>p.id===pieceId).composerId;
    await call(challenge,id+'/guess',{token:host,data:{round,turn:1,composerId}});
    if (round === 1) {
      const view = await (await call(challenge,id,{token:guest})).json();
      assert.deepEqual(view.opponent.guesses,[]);
      const title = guess => call(challenge,id+'/title',{token:host,data:{round,title:guess}});
      assert.equal((await title('Symphony No. 8')).status,422);
      assert.equal((await (await title('Symphony No. 9')).json()).titleBonus,'earned');
    }
    if (round === 2) {
      const title = () => call(challenge,id+'/title',{token:host,data:{round,title:'Not this title'}});
      for (let i=0;i<3;i++) assert.equal((await title()).status,422);
      const state = await (await call(challenge,id,{token:host})).json();
      assert.equal(state.titleRemaining,0);
      assert.equal(state.titleBonus,'exhausted');
      assert.equal((await call(challenge,id+'/title',{token:host,data:{round,title:globalThis.CadenzaCatalog.CURATED_PIECES.find(p=>p.id===pieceId).title}})).status,409);
    }
    const result=await (await call(challenge,id+'/forfeit',{token:guest,data:{round}})).json();
    if (round === 1) {
      assert.equal(result.history[0].opponentTitles,undefined);
      assert.equal(result.history[0].opponentGuesses,undefined);
      assert.deepEqual(result.opponent.guesses,[]);
      const solved = await (await call(challenge,id,{token:host})).json();
      assert.deepEqual(solved.history[0].myTitles,['Symphony No. 8','Symphony No. 9']);
    }
    if (round<5) await call(challenge,id+'/next',{token:guest,data:{round}});
    else {
      assert.equal(result.result,'loss');
      assert.deepEqual(result.elo,{rating:1184,delta:-16,opponent:1216});
    }
  }
  const replay = await (await call(challenge,id,{token:host})).json();
  assert.deepEqual(replay.elo,{rating:1216,delta:16,opponent:1184});
  assert.equal((await profile(session)).rating,1216);
  assert.equal((await profile(session)).friends[0].rating,1184);
  const rematch = (token,data,cookie) => call(challenge,id+'/rematch',{token,data,cookie});
  const nextHost = crypto.randomUUID(), nextGuest = crypto.randomUUID();
  assert.equal((await rematch(crypto.randomUUID())).status,403);
  assert.equal((await (await rematch(host,{token:nextHost},session)).json()).nextRoom,null);
  assert.equal((await (await rematch(guest)).json()).invited,true);
  await rematch(host,{cancel:true});
  assert.equal((await (await rematch(guest)).json()).invited,false);
  await rematch(guest,{token:nextGuest},bob);
  const {nextRoom} = await (await rematch(host,{token:nextHost},session)).json();
  assert.ok(nextRoom && nextRoom !== id);
  assert.equal((await (await rematch(guest,{token:nextGuest},bob)).json()).nextRoom,nextRoom);
  assert.equal((await call(challenge,nextRoom,{token:host})).status,403);
  for (const token of [nextHost,nextGuest]) {
    const fresh = await (await call(challenge,nextRoom,{token})).json();
    assert.equal(fresh.round,1);
    assert.deepEqual(fresh.tally,{you:0,opponent:0});
    assert.ok(fresh.opponent);
  }
  assert.equal((await call(challenge,nextRoom+'/rematch',{token:nextHost,data:{token:host}})).status,409);
  assert.equal((await profile(session)).friends[0].wins,1);
  assert.equal((await profile(bob)).friends[0].played,1);
  assert.equal((await profile(bob)).friends[0].wins,0);
  const stats = async (cookie,handle) => (await call(account,'player',{cookie,search:'?handle='+handle})).json();
  const aliceStats = await stats(session,'Alice');
  assert.equal(aliceStats.peak,1216);
  assert.equal(aliceStats.wins,1);
  assert.equal(aliceStats.self,true);
  assert.equal((await stats(session,'Bob')).peak,1200);
  assert.deepEqual((await stats(null,'Bob')).recent,[{rating:1184,delta:-16,result:'L'}]);
  assert.equal((await call(account,'archive')).status,401);
  const archive = async cookie => (await call(account,'archive',{cookie})).json();
  assert.deepEqual((await archive(session)).rows,[{room:id,handle:'Bob',rating:1216,delta:16,result:'Win'}]);
  const casual = crypto.randomUUID();
  const createCasual = async (room,mode) => (await call(challenge,'create',{token:host,cookie:session,data:{id:room,friend:'Bob',casual:mode}})).json();
  assert.equal((await createCasual(casual,true)).casual,true);
  assert.equal((await createCasual(casual,false)).casual,true);
  const preview = async room => (await call(challenge,room+'/preview',{token:crypto.randomUUID()})).json();
  assert.deepEqual(await preview(casual),{mode:'casual'});
  assert.deepEqual(await preview(id),{mode:'rated'});
  assert.equal((await profile(bob)).invites[0].casual,1);
  const joined = await (await call(challenge,casual+'/join',{token:guest,cookie:bob,method:'POST'})).json();
  assert.equal(joined.ranked,false);
  for (let round=1;round<=5;round++) {
    for (const token of [host,guest]) await call(challenge,casual+'/forfeit',{token,data:{round}});
    if (round<5) await call(challenge,casual+'/next',{token:guest,data:{round}});
  }
  await call(challenge,casual+'/rematch',{token:host,cookie:session,data:{token:nextHost}});
  const repeat = await (await call(challenge,casual+'/rematch',{token:guest,cookie:bob,data:{token:nextGuest}})).json();
  assert.equal((await (await call(challenge,repeat.nextRoom,{token:nextHost})).json()).casual,true);
  assert.equal((await archive(bob)).rows.length,1);
  assert.equal((await stats(session,'Alice')).played,1);
  const draws = sql.prepare('SELECT piece_id FROM challenge_rounds').all();
  assert.equal(new Set(draws.map(row => row.piece_id)).size, draws.length);
  // A guest match still plays normally and cannot enter either leaderboard.
  const guestRoom = crypto.randomUUID();
  assert.equal((await call(challenge,'create',{token:host,data:{id:guestRoom}})).status,200);
  assert.deepEqual(await preview(guestRoom),{mode:'guest'});
  assert.equal((await call(challenge,guestRoom+'/join',{token:guest,cookie:bob,method:'POST'})).status,200);
  for (let round=1; round<=5; round++) {
    for (const token of [host,guest]) await call(challenge,guestRoom+'/forfeit',{token,data:{round}});
    if (round<5) await call(challenge,guestRoom+'/next',{token:host,data:{round}});
  }
  assert.equal((await (await call(challenge,guestRoom,{token:guest})).json()).elo,null);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM elo_history').get().n,2);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM ranked_matches').get().n,1);
  sql.exec('DELETE FROM challenges');
  assert.equal((await archive(session)).rows[0].room,null);
  const board=async (cookie,scope) => (await call(account,'standings',{cookie,search:'?scope='+scope})).json();
  const ranks=(await board(session,'friends')).rows;
  assert.deepEqual(ranks.map(p=>[p.rating,p.place]),[[1216,1],[1184,2]]);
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
  const password = 'Concert piano 9';
  assert.equal((await call(account,'register',{data:{handle,password:'short'}})).status,400);
  const registration = await call(account,'register',{data:{handle,password}});
  assert.equal(registration.status,200);
  assert.deepEqual(await registration.json(),{});
  const cookie = registration.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await profile(cookie)).handle,handle);
  assert.equal((await call(account,'register',{data:{handle:'clara',password}})).status,409);
  assert.equal((await call(account,'register',{data:{handle:'Alice',password}})).status,409);
  await call(account,'logout',{cookie,data:{}});
  assert.equal((await profile(cookie)).handle,null);
  assert.equal((await call(account,'password',{data:{handle,password:'incorrect'}})).status,401);
  assert.equal((await call(account,'password',{data:{handle:'Alice',password}})).status,401);
  const again = await call(account,'password',{data:{handle:'clara',password}});
  assert.equal(again.status,200);
  const signedIn = again.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await profile(signedIn)).handle,handle);
  assert.equal((await friend(signedIn,'request','Bob')).status,200);
  assert.equal((await friend(bob,'accept',handle)).status,200);
  assert.equal((await profile(signedIn)).friends[0].accepted,1);
  const direct = crypto.randomUUID();
  const create = (friend,room) => call(challenge,'create',{cookie:signedIn,token:host,data:{id:room,friend}});
  assert.equal((await create('Alice',crypto.randomUUID())).status,403);
  assert.equal((await (await create('Bob',direct)).json()).invited,'Bob');
  assert.equal((await profile(bob)).invites[0].room,direct);
  assert.equal((await call(challenge,direct+'/join',{method:'POST',token:guest})).status,403);
  assert.equal((await call(challenge,direct+'/join',{method:'POST',token:guest,cookie:bob})).status,200);
  assert.equal((await profile(bob)).invites.length,0);
  const live = await (await call(challenge,direct,{token:guest})).json();
  const catalog = globalThis.CadenzaCatalog;
  const target = catalog.CURATED_PIECES.find(p=>p.id===live.pieceId).composerId;
  const wrong = target === 'bach' ? 'mozart' : 'bach';
  await call(challenge,direct+'/guess',{token:host,data:{round:1,turn:1,composerId:wrong}});
  const visible = async () => (await (await call(challenge,direct,{token:guest})).json()).opponent.guesses;
  assert.deepEqual(await visible(),[]);
  await call(challenge,direct+'/guess',{token:host,data:{round:1,turn:2,composerId:target}});
  assert.deepEqual(await visible(),[]);
  await call(challenge,direct+'/guess',{token:guest,data:{round:1,turn:1,composerId:target}});
  assert.deepEqual(await visible(),[catalog.COMPOSER_MAP[wrong].name,catalog.COMPOSER_MAP[target].name]);
  await call(challenge,direct+'/next',{token:guest,data:{round:1}});
  const fresh = await (await call(challenge,direct,{token:guest})).json();
  assert.deepEqual(fresh.opponent.guesses,[]);
  assert.equal(fresh.history[0].opponentGuesses.length,2);
  const second = catalog.CURATED_PIECES.find(p=>p.id===fresh.pieceId).composerId;
  await call(challenge,direct+'/guess',{token:host,data:{round:2,turn:1,composerId:second === 'bach' ? 'mozart' : 'bach'}});
  assert.deepEqual(await visible(),[]);
  await call(challenge,direct+'/guess',{token:guest,data:{round:2,turn:1,composerId:second}});
  assert.equal((await visible()).length,1);
  const declined = crypto.randomUUID();
  await create('Bob',declined);
  await call(account,'cancel-invite',{cookie:bob,data:{room:declined}});
  assert.equal((await call(challenge,declined,{token:host})).status,404);
  const settings = data => call(account,'settings',{cookie:signedIn,data:{owner:handle,...data}});
  assert.equal((await settings({action:'rename',handle:'bob'})).status,409);
  assert.equal((await settings({action:'rename',handle:'Clare'})).status,200);
  assert.equal((await profile(bob)).friends[0].handle,'Clare');
  const signIn = password => call(account,'password',{data:{handle:'Clare',password}});
  const other = (await signIn(password)).headers.get('Set-Cookie').split(';')[0];
  assert.equal((await settings({owner:'Clare',action:'sign-out-others'})).status,200);
  assert.equal((await profile(other)).handle,null);
  const change = current => settings({owner:'Clare',action:'password',current,password:'another phrase'});
  assert.equal((await change('incorrect')).status,401);
  assert.equal((await change(password)).status,200);
  assert.equal((await signIn(password)).status,401);
  assert.equal((await signIn('another phrase')).status,200);
  const legacy = crypto.randomUUID();
  sql.prepare("UPDATE player_codes SET digest=? WHERE account_id=(SELECT id FROM accounts WHERE handle='Clare')").run(await digest('cadenza-code:'+legacy));
  assert.equal((await signIn(legacy)).status,200);
  assert.equal((await change(legacy)).status,200);
  assert.equal((await signIn(legacy)).status,401);
  for(let i=0;i<12;i++) await call(account,'password',{data:{handle:'absent',password}});
  assert.equal((await call(account,'password',{data:{handle:'ABSENT',password}})).status,429);
  sql.close();
});
