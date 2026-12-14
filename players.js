(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const panel = byId('players');
  const scope = byId('ranking-scope');
  const status = byId('players-status');
  const login = byId('player-login');
  const input = byId('friend-name');
  const localForm = byId('local-login');
  const codeInput = byId('local-code');
  const savedCode = byId('new-code');
  let registering = false;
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
    const controls = byId('player-controls');
    controls.inert = true;
    status.textContent = '';
    try { await action(); } catch (error) { status.textContent = error.message; }
    finally { controls.inert = false; busy = false; }
  }

  function showFriends(list) {
    const target = byId('friends-list');
    target.replaceChildren();
    byId('friends-empty').hidden = list.length > 0;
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

  function setView(friends) {
    byId('friends-panel').hidden = !friends;
    byId('ranking-panel').hidden = friends;
    byId('friends-view').setAttribute('aria-pressed', String(friends));
    byId('rankings-view').setAttribute('aria-pressed', String(!friends));
  }

  async function updateProfile() {
    const profile = await api('profile');
    byId('player-name').textContent = profile.handle || 'Playing as a guest';
    localForm.hidden = Boolean(profile.handle);
    if (!profile.handle || savedCode.dataset.owner !== profile.handle) clearCode();
    login.hidden = Boolean(profile.handle) || !profile.loginAvailable;
    const invite = new URL(location.href).searchParams.get('challenge');
    login.href = '/api/account/login' + (invite ? '?challenge=' + encodeURIComponent(invite) : '');
    const initial = byId('account-initial');
    initial.textContent = profile.handle?.charAt(0).toUpperCase() || '';
    initial.hidden = !profile.handle;
    byId('account-button').querySelector('svg').style.display = profile.handle ? 'none' : '';
    byId('account-button').setAttribute('aria-label', profile.handle ? profile.handle + ', player account' : 'Open player account');
    byId('player-logout').hidden = byId('friends-view').hidden = !profile.handle;
    if (!profile.handle) setView(false);
    scope.options[1].disabled = !profile.handle;
    if (!profile.handle) scope.value = 'global';
    showFriends(profile.friends);
  }

  async function refresh() {
    await updateProfile();
    await showBoard();
  }

  function clearCode() {
    savedCode.value = '';
    delete savedCode.dataset.owner;
    byId('save-code').hidden = true;
    byId('copy-code').textContent = 'Copy code';
  }

  function switchLogin(create) {
    registering = create;
    codeInput.disabled = create;
    codeInput.value = '';
    byId('code-label').hidden = create;
    byId('register-note').hidden = !create;
    byId('local-submit').textContent = create ? 'Create account' : 'Sign in';
    byId('local-switch').textContent = create ? 'Back to sign in' : 'Create account';
    status.textContent = '';
  }

  byId('local-switch').addEventListener('click', () => switchLogin(!registering));
  localForm.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const handle = byId('local-name').value.trim();
      const result = await api(registering ? 'register' : 'code', { handle, code: codeInput.value });
      if (result.code) {
        savedCode.value = result.code;
        savedCode.dataset.owner = handle;
        byId('save-code').hidden = false;
      }
      localForm.reset();
      switchLogin(false);
      await refresh();
    });
  });
  byId('copy-code').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(savedCode.value);
      byId('copy-code').textContent = 'Copied';
    } catch {
      savedCode.select();
      status.textContent = 'Copy the selected code.';
    }
  });
  byId('dismiss-code').addEventListener('click', clearCode);
  const initialProfile = updateProfile().catch(() => {});
  panel.addEventListener('toggle', async event => {
    if (event.newState !== 'open') return;
    await initialProfile;
    if (panel.matches(':popover-open')) run(refresh);
  });
  byId('friends-view').addEventListener('click', () => setView(true));
  byId('rankings-view').addEventListener('click', () => setView(false));
  byId('players-refresh').addEventListener('click', () => run(refresh));
  scope.addEventListener('change', () => run(showBoard));
  byId('player-logout').addEventListener('click', () => run(async () => {
    if (savedCode.value && !confirm('Have you saved your sign-in code? You will need it to return.')) return;
    await api('logout', {});
    clearCode();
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
