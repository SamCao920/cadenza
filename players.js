(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const panel = byId('players');
  const scope = byId('ranking-scope');
  const status = byId('players-status');
  const login = byId('player-login');
  const input = byId('friend-name');
  let busy = false;

  async function api(route, data) {
    const response = await fetch('/api/account/' + route, data === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
    if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Player accounts are available on the hosted multiplayer game.');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not reach player services.');
    return result;
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    const controls = panel.querySelector('summary + div');
    controls.inert = true;
    status.textContent = '';
    try { await action(); } catch (error) { status.textContent = error.message; }
    finally { controls.inert = false; busy = false; }
  }

  function showFriends(list) {
    const target = byId('friends-list');
    target.replaceChildren();
    for (const friend of list) {
      const row = document.createElement('li');
      row.append(friend.handle + (friend.accepted ? ' ' : friend.outgoing ? ' · Request sent ' : ' · Incoming request '));
      function button(label, action) {
        const b = document.createElement('button');
        b.className = 'underline ml-2';
        b.textContent = label;
        b.addEventListener('click', () => run(async () => {
          await api('friends', { action, handle: friend.handle });
          await refresh();
        }));
        row.append(b);
      }
      if (!friend.accepted && !friend.outgoing) button('Accept', 'accept');
      button(friend.accepted ? 'Remove' : friend.outgoing ? 'Cancel' : 'Decline', 'remove');
      target.append(row);
    }
  }

  async function showBoard() {
    const {rows} = await api('standings?scope=' + scope.value);
    const table = byId('ranking-rows');
    table.replaceChildren();
    for (const player of rows) {
      const row = table.insertRow();
      for (const field of ['place','handle','wins','draws','played']) row.insertCell().textContent = player[field];
    }
    byId('ranking-empty').textContent = rows.length ? '' : 'No ranked matches yet.';
  }

  async function refresh() {
    const profile = await api('profile');
    byId('player-name').textContent = profile.handle || (profile.loginAvailable ? 'Playing as a guest' : 'Sign-in is unavailable.');
    login.hidden = Boolean(profile.handle) || !profile.loginAvailable;
    const invite = new URL(location.href).searchParams.get('challenge');
    login.href = '/api/account/login' + (invite ? '?challenge=' + encodeURIComponent(invite) : '');
    byId('player-logout').hidden = byId('friends-panel').hidden = !profile.handle;
    scope.options[1].disabled = !profile.handle;
    if (!profile.handle) scope.value = 'global';
    showFriends(profile.friends);
    await showBoard();
  }

  panel.addEventListener('toggle', () => { if (panel.open) run(refresh); });
  byId('players-refresh').addEventListener('click', () => run(refresh));
  scope.addEventListener('change', () => run(showBoard));
  byId('player-logout').addEventListener('click', () => run(async () => {
    await api('logout', {});
    await refresh();
  }));
  byId('friend-form').addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      await api('friends', { action: 'request', handle: input.value });
      input.value = '';
      await refresh();
    });
  });
})();
