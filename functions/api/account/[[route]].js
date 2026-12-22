import { initialRating, ratingSql, syncRatings } from '../../../lib/elo.js';
import { cancelInvite, pendingInvites } from '../../../lib/invitations.js';
import { allowAttempt, passwordHash, validPassword, verifyPassword } from '../../../lib/player-password.js';
import { cookieValue, currentAccount, digest } from '../../../lib/account-session.js';

const day = 86400000;
const cookie = (key, value, seconds) => `${key}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message, status) => json({ error: message }, status);

function redirect(to, cookies) {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 303, headers });
}

async function login(request, env, url, callback) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return fail('GitHub sign-in has not been configured.', 503);
  const redirectUri = url.origin + '/api/account/callback';
  const stateCookie = '__Host-cadenza-login';
  if (!callback) {
    const state = crypto.randomUUID();
    const verifier = crypto.randomUUID() + crypto.randomUUID();
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(hash))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
    const invite = url.searchParams.get('challenge') || '';
    const params = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: redirectUri,
      state, code_challenge: challenge, code_challenge_method: 'S256', scope: '' });
    return redirect('https://github.com/login/oauth/authorize?' + params,
      [cookie(stateCookie, [state, verifier, /^[0-9a-f-]{36}$/.test(invite) ? invite : ''].join('.'), 600)]);
  }
  const [state, verifier, invite] = (cookieValue(request, stateCookie) || '').split('.');
  if (!state || !verifier || state !== url.searchParams.get('state')) return fail('Sign-in expired. Return to the game and try again.', 400);
  const home = invite ? '/?challenge=' + encodeURIComponent(invite) : '/';
  const clear = cookie(stateCookie, '', 0);
  if (!url.searchParams.get('code')) return redirect(home, [clear]);
  const exchange = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST', headers: { Accept: 'application/json' },
    body: new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET,
      code: url.searchParams.get('code'), code_verifier: verifier, redirect_uri: redirectUri })
  });
  const grant = await exchange.json();
  if (!exchange.ok || !grant.access_token) return fail('Sign-in failed. Return to Cadenza and try again.', 401);
  const profile = await fetch('https://api.github.com/user', { headers: { Authorization: 'Bearer ' + grant.access_token, 'User-Agent': 'Cadenza' } });
  if (!profile.ok) return fail('Could not load your GitHub profile.', 502);
  const { id, login: handle } = await profile.json();
  if (!Number.isSafeInteger(id) || typeof handle !== 'string') return fail('Invalid profile.', 502);
  const token = crypto.randomUUID() + crypto.randomUUID();
  const db = env.CHALLENGE_DB;
  await db.batch([
    db.prepare('INSERT INTO accounts(id,handle) VALUES(?,?) ON CONFLICT DO NOTHING').bind(id,handle),
    // A GitHub username can be renamed and later reused. Preserve existing Cadenza handles.
    db.prepare('INSERT INTO accounts(id,handle) VALUES(?,?) ON CONFLICT(id) DO NOTHING').bind(id,handle+'#'+id),
    db.prepare('DELETE FROM sessions WHERE expires<=?').bind(Date.now()),
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await digest(token),id,Date.now()+30*day)
  ]);
  return redirect(home, [clear, cookie('__Host-cadenza',token,30*86400)]);
}

const validHandle = name => typeof name === 'string' && /^[a-z0-9_-]{3,24}$/i.test(name);
const invalidHandle = () => fail('Use 3–24 letters, numbers, hyphens or underscores.', 400);
const invalidPassword = () => fail('Use a password of 12–128 characters.',400);
const slowDown = () => fail('Too many attempts. Try again in five minutes.',429);
const taken = error => /UNIQUE constraint failed: accounts.handle/i.test(error.message);

// Local accounts use negative IDs so GitHub identities stay independent.
async function localLogin(db, request, route, data) {
  const handle = typeof data?.handle === 'string' ? data.handle.trim() : '';
  if (!validHandle(handle)) return invalidHandle();
  const registering = route === 'register';
  if (registering && !validPassword(data.password)) return invalidPassword();
  if (!await allowAttempt(db,request,handle)) return slowDown();
  const statements = [];
  let id;
  if (registering) {
    await db.prepare(`CREATE TABLE IF NOT EXISTS player_codes (
      account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      digest TEXT NOT NULL UNIQUE
    )`).run();
    id = -parseInt(crypto.randomUUID().replaceAll('-', '').slice(0, 13), 16) || -1;
    statements.push(db.prepare('INSERT INTO accounts(id,handle) VALUES(?,?)').bind(id,handle),
      db.prepare('INSERT INTO player_codes(account_id,digest) VALUES(?,?)').bind(id,await passwordHash(data.password)));
  } else {
    const account = await db.prepare('SELECT id FROM accounts WHERE handle=? AND id<0').bind(handle).first();
    const record = account && await db.prepare('SELECT digest FROM player_codes WHERE account_id=?').bind(account.id).first();
    if (!await verifyPassword(data.password,record?.digest)) return fail('Check your username and password.',401);
    id = account.id;
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  statements.push(db.prepare('DELETE FROM sessions WHERE expires<=?').bind(Date.now()),
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await digest(token),id,Date.now()+30*day));
  try {
    await db.batch(statements);
  } catch (error) {
    if (registering && taken(error)) return fail('That name is taken. Choose another.',409);
    throw error;
  }
  const response = json({});
  response.headers.append('Set-Cookie',cookie('__Host-cadenza',token,30*86400));
  return response;
}

async function settings(db, request, user, data) {
  if (data?.owner !== user.handle) return fail('Account changed. Reopen your profile.',409);
  if (data.action === 'rename') {
    if (!validHandle(data.handle)) return invalidHandle();
    try {
      await db.prepare('UPDATE accounts SET handle=? WHERE id=?').bind(data.handle,user.id).run();
    } catch (error) {
      if (taken(error)) return fail('That name is taken. Choose another.',409);
      throw error;
    }
    return json({handle:data.handle});
  }
  const revoke = db.prepare('DELETE FROM sessions WHERE account_id=? AND digest<>?')
    .bind(user.id,await digest(cookieValue(request,'__Host-cadenza')));
  if (data.action === 'sign-out-others') {
    await revoke.run();
    return json({});
  }
  if (data.action !== 'password' || user.id >= 0) return fail('Invalid account change.',400);
  if (!validPassword(data.password)) return invalidPassword();
  if (!await allowAttempt(db,request,user.handle)) return slowDown();
  const record = await db.prepare('SELECT digest FROM player_codes WHERE account_id=?').bind(user.id).first();
  if (!await verifyPassword(data.current,record?.digest)) return fail('Check your current password.',401);
  const [change] = await db.batch([
    db.prepare('UPDATE player_codes SET digest=? WHERE account_id=? AND digest=? RETURNING account_id')
      .bind(await passwordHash(data.password),user.id,record.digest), revoke
  ]);
  if (!change.results.length) return fail('Password changed. Sign in again.',409);
  return json({});
}

async function friends(db, me) {
  const {results} = await db.prepare(`WITH games AS (
      SELECT CASE WHEN host=? THEN guest ELSE host END AS rival, winner
      FROM ranked_matches WHERE host=? OR guest=?
    )
    SELECT a.handle, ${ratingSql('a.id')} AS rating, f.accepted, f.sender=? AS outgoing, count(g.rival) AS played,
      sum(g.winner IS ?) AS wins, count(g.rival)-count(g.winner) AS draws
    FROM friendships f JOIN accounts a ON a.id=CASE WHEN low=? THEN high ELSE low END
    LEFT JOIN games g ON g.rival=a.id AND f.accepted=1
    WHERE low=? OR high=? GROUP BY a.id ORDER BY accepted, a.handle`).bind(me,me,me,me,me,me,me,me).all();
  return results;
}

async function changeFriend(db, me, data) {
  if (typeof data?.handle !== 'string' || !['request','accept','remove'].includes(data.action)) return fail('Invalid friend request.',400);
  const other = await db.prepare('SELECT id FROM accounts WHERE handle=?').bind(data.handle.trim()).first();
  if (!other) return fail('No player has that Cadenza name.',404);
  if (other.id === me) return fail('Choose another player.',400);
  const pair = [Math.min(me,other.id),Math.max(me,other.id)];
  if (data.action === 'request') {
    await db.prepare(`INSERT INTO friendships(low,high,sender) VALUES(?,?,?)
      ON CONFLICT(low,high) DO UPDATE SET accepted=1 WHERE sender<>excluded.sender`).bind(...pair,me).run();
  } else if (data.action === 'accept') {
    await db.prepare('UPDATE friendships SET accepted=1 WHERE low=? AND high=? AND sender<>?').bind(...pair,me).run();
  } else {
    for (const invite of await pendingInvites(db,me)) {
      if (invite.handle.toLowerCase() === data.handle.trim().toLowerCase()) await cancelInvite(db,me,invite.room);
    }
    await db.prepare('DELETE FROM friendships WHERE low=? AND high=?').bind(...pair).run();
  }
  return json({friends:await friends(db,me)});
}

async function standings(db, me, onlyFriends) {
  const filter = onlyFriends ? `WHERE a.id=? OR EXISTS (SELECT 1 FROM friendships f
    WHERE f.accepted=1 AND f.low=min(a.id,?) AND f.high=max(a.id,?))` : '';
  const stmt = db.prepare(`WITH games(player,winner) AS (
    SELECT host,winner FROM ranked_matches UNION ALL SELECT guest,winner FROM ranked_matches
  ), totals AS (SELECT a.handle, ${ratingSql('a.id')} AS rating, count(*) AS played, sum(g.winner IS a.id) AS wins,
    sum(g.winner IS NULL) AS draws FROM games g JOIN accounts a ON a.id=g.player
    ${filter} GROUP BY a.id)
    SELECT *, rank() OVER (ORDER BY rating DESC) AS place FROM totals
    ORDER BY rating DESC, handle LIMIT 50`);
  return (await (onlyFriends ? stmt.bind(me,me,me) : stmt).all()).results;
}

async function playerStats(db, user, url) {
  const handle = url.searchParams.get('handle') || user?.handle;
  if (!handle) return fail('Choose a player.',400);
  const player = await db.prepare('SELECT id,handle FROM accounts WHERE handle=?').bind(handle).first();
  if (!player) return fail('Player not found.',404);
  await syncRatings(db);
  const [summary,recent] = await db.batch([
    db.prepare(`SELECT count(*) AS played, max(e.rating) AS peak,
      coalesce(sum(m.winner=e.account_id),0) AS wins, count(*)-count(m.winner) AS draws
      FROM elo_history e JOIN ranked_matches m ON m.room=e.room WHERE e.account_id=?`).bind(player.id),
    db.prepare(`SELECT e.rating, e.delta,
      CASE WHEN m.winner IS NULL THEN 'D' WHEN m.winner=e.account_id THEN 'W' ELSE 'L' END AS result
      FROM elo_history e JOIN ranked_matches m ON m.room=e.room
      WHERE e.account_id=? ORDER BY e.seq DESC LIMIT 30`).bind(player.id)
  ]);
  const totals = summary.results[0];
  return json({handle:player.handle, self:user?.id===player.id, ...totals,
    peak:Math.max(initialRating,totals.peak), rating:recent.results[0]?.rating ?? initialRating, recent:recent.results.reverse()});
}

async function archive(db, user, url) {
  if (!user) return fail('Sign in to see your match history.',401);
  const before = Number(url.searchParams.get('before') ?? Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before) || before<1) return fail('Invalid history page.',400);
  await syncRatings(db);
  const {results} = await db.prepare(`SELECT e.seq,e.rating,e.delta,a.handle,
      CASE WHEN m.winner IS NULL THEN 'Draw' WHEN m.winner=e.account_id THEN 'Win' ELSE 'Loss' END AS result,
      CASE WHEN c.expires_at>? THEN c.id END AS room
    FROM elo_history e JOIN ranked_matches m ON m.room=e.room
    JOIN accounts a ON a.id=CASE WHEN m.host=e.account_id THEN m.guest ELSE m.host END
    LEFT JOIN challenges c ON c.id=e.room
    WHERE e.account_id=? AND e.seq<? ORDER BY e.seq DESC LIMIT 11`)
    .bind(Date.now(),user.id,before).all();
  const next = results.length>10 ? results[9].seq : null;
  return json({rows:results.slice(0,10).map(({seq,...row})=>row),next});
}

export async function onRequest({request,env,params}) {
  const [route,...rest] = params.route || [];
  const url = new URL(request.url);
  const db = env.CHALLENGE_DB;
  if (!db) return fail('Accounts require the hosted multiplayer game.',503);
  if (rest.length) return fail('Unknown route.',404);
  const post = request.method === 'POST';
  if (post && request.headers.get('Origin') !== url.origin) return fail('Open Cadenza to make this change.',403);
  try {
    if (request.method === 'GET' && ['login','callback'].includes(route)) return await login(request,env,url,route==='callback');
    const user = await currentAccount(request,db);
    if (request.method === 'GET' && route === 'player') return await playerStats(db,user,url);
    if (request.method === 'GET' && route === 'archive') return await archive(db,user,url);
    if (request.method === 'GET' && route === 'invites') return json({invites:user ? await pendingInvites(db,user.id) : []});
    if ((request.method === 'GET' && (route === 'standings' || (route === 'profile' && user))) ||
        (post && route === 'friends' && user)) await syncRatings(db);
    if (request.method === 'GET' && route === 'profile') return json({handle:user?.handle || null,
      rating:user ? (await db.prepare(`SELECT ${ratingSql('?')} AS rating`).bind(user.id).first()).rating : null,
      invites:user ? await pendingInvites(db,user.id) : [],
      provider:user ? (user.id < 0 ? "password" : "github") : null,
      loginAvailable:Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET), friends:user ? await friends(db,user.id) : []});
    if (request.method === 'GET' && route === 'standings') {
      const onlyFriends = url.searchParams.get('scope') === 'friends';
      if (onlyFriends && !user) return fail('Sign in to view friends.',401);
      return json({rows:await standings(db,user?.id,onlyFriends)});
    }
    if (post && ['register','password'].includes(route)) {
      if (user) return fail('Sign out before switching accounts.',409);
      let data;
      try { data = await request.json(); } catch { return fail('Invalid request.',400); }
      return await localLogin(db,request,route,data);
    }
    if (!post || !['logout','friends','settings','cancel-invite'].includes(route)) return fail('Unknown route.',404);
    if (!user) return fail('Sign in first.',401);
    if (route === 'logout') {
      await db.prepare('DELETE FROM sessions WHERE digest=?').bind(await digest(cookieValue(request,'__Host-cadenza'))).run();
      const res=json({});res.headers.append('Set-Cookie',cookie('__Host-cadenza','',0));return res;
    }
    let data;
    try { data=await request.json(); } catch { return fail('Invalid request.',400); }
    if (route === 'cancel-invite' && typeof data?.room === 'string') {
      await cancelInvite(db,user.id,data.room);
      return json({});
    }
    if (route === "settings") return await settings(db,request,user,data);
    return await changeFriend(db,user.id,data);
  } catch (error) {
    console.error('Account request failed',error.name);
    return fail('Player services are temporarily unavailable.',503);
  }
}
