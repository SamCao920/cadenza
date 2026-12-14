(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const panel = byId('players');
  const scope = byId('ranking-scope');
  const status = byId('players-status');
  const login = byId('player-login');
  const input = byId('friend-name');
  const localForm = byId('local-login');
  const passwordInput = byId('local-password');
  let owner = '';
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
    delete status.dataset.success;
    status.textContent = '';
    try { await action(); } catch (error) { status.textContent = error.message; }
    finally { controls.inert = false; busy = false; }
  }

  let friends = [];
  let invitations = [];
  function showInvites(list) {
    invitations = list;
    const count = list.filter(i => !i.outgoing).length;
    byId('friends-view').textContent = count ? 'Friends (' + count + ')' : 'Friends';
    const avatar = byId('account-button');
    avatar.classList.toggle('has-invite', count > 0);
    if (owner) avatar.setAttribute('aria-label', owner + ', player account' + (count ? ', challenge waiting' : ''));
    showFriends(friends);
  }
  async function checkInvites() {
    if (!owner || busy || document.hidden) return;
    const user = owner;
    try {
      const result = await api('invites');
      if (user === owner && !busy && JSON.stringify(result.invites) !== JSON.stringify(invitations)) {
        showInvites(result.invites);
      }
    } catch {} // The account menu also refreshes on open.
  }
  setInterval(checkInvites,15000);
  document.addEventListener('visibilitychange',checkInvites);
  document.addEventListener('cadenza-invites-changed',checkInvites);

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
      if (friend.accepted) {
        const invite = invitations.find(i => i.handle === friend.handle);
        const play = document.createElement('button');
        play.className = 'friend-play';
        play.textContent = !invite ? 'Challenge' : invite.outgoing ? 'Reopen' : 'Join game';
        play.addEventListener('click', () => document.dispatchEvent(new CustomEvent('cadenza-friend-game',
          {detail:{friend:friend.handle, invite}})));
        row.append(play);
        if (invite) {
          const cancel = document.createElement('button');
          cancel.textContent = invite.outgoing ? 'Cancel invite' : 'Decline';
          cancel.addEventListener('click', () => run(async () => {
            await api('cancel-invite',{room:invite.room});
            await refresh();
          }));
          row.append(cancel);
          target.append(row);
          continue;
        }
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

  function setView(view) {
    for (const button of panel.querySelectorAll('.player-views button')) {
      const selected = button.id === view + '-view';
      byId(button.getAttribute('aria-controls')).hidden = !selected;
      button.setAttribute('aria-pressed', String(selected));
    }
    byId('players-refresh').parentElement.hidden = view === 'settings';
    status.textContent = '';
    resetSettings();
  }

  async function updateProfile() {
    const profile = await api('profile');
    byId('player-name').textContent = profile.handle || 'Playing as a guest';
    localForm.hidden = Boolean(profile.handle);
    owner = profile.handle || '';
    byId('settings-view').hidden = !owner;
    passwordForm.hidden = profile.provider !== 'password';
    byId('rename-note').textContent = profile.provider === 'github'
      ? 'You sign in with GitHub. Changing this name affects only Cadenza.'
      : 'Your friends and leaderboard will see this name. Use it to sign in.';
    resetSettings();
    login.hidden = Boolean(profile.handle) || !profile.loginAvailable;
    const invite = new URL(location.href).searchParams.get('challenge');
    login.href = '/api/account/login' + (invite ? '?challenge=' + encodeURIComponent(invite) : '');
    const initial = byId('account-initial');
    initial.textContent = profile.handle?.charAt(0).toUpperCase() || '';
    initial.hidden = !profile.handle;
    byId('account-button').querySelector('svg').style.display = profile.handle ? 'none' : '';
    byId('account-button').setAttribute('aria-label', profile.handle ? profile.handle + ', player account' : 'Open player account');
    byId('player-logout').hidden = byId('friends-view').hidden = !profile.handle;
    if (!profile.handle) setView('rankings');
    scope.options[1].disabled = !profile.handle;
    if (!profile.handle) scope.value = 'global';
    friends = profile.friends;
    showInvites(profile.invites || []);
  }

  async function refresh() {
    await updateProfile();
    await showBoard();
  }

  function switchLogin(create) {
    registering = create;
    passwordInput.value = '';
    passwordInput.minLength = create ? 12 : 1;
    passwordInput.autocomplete = create ? 'new-password' : 'current-password';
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
      await api(registering ? 'register' : 'password', { handle, password: passwordInput.value });
      localForm.reset();
      switchLogin(false);
      await refresh();
    });
  });

  const nameInput = byId('settings-name');
  const passwordForm = byId('password-form');
  function resetSettings() {
    nameInput.value = owner;
    nameInput.form.querySelector('button').disabled = true;
    passwordForm.reset();
    byId('password-owner').value = owner;
  }
  function success(message) {
    status.dataset.success = '';
    status.textContent = message;
  }
  nameInput.addEventListener('input', () => {
    nameInput.form.querySelector('button').disabled = nameInput.value.trim() === owner;
  });
  nameInput.form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      await api('settings', {action:'rename', owner, handle:nameInput.value.trim()});
      await refresh();
      success('Username updated.');
    });
  });
  passwordForm.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      await api('settings', {action:'password', owner, current:byId('current-password').value,
        password:byId('new-password').value});
      passwordForm.reset();
      success('Password updated. Other devices signed out.');
    });
  });
  byId('logout-others').addEventListener('click', () => {
    if (!confirm('Sign out on all other devices? You’ll stay signed in here.')) return;
    run(async () => {
      await api('settings', {action:'sign-out-others', owner});
      success('Other devices signed out.');
    });
  });
  const initialProfile = updateProfile().catch(() => {});
  panel.addEventListener('toggle', async event => {
    if (event.newState !== 'open') {
      passwordInput.value = '';
      resetSettings();
      return;
    }
    await initialProfile;
    if (panel.matches(':popover-open')) run(async () => {
      await refresh();
      if (invitations.some(i => !i.outgoing)) setView('friends');
    });
  });
  byId('settings-view').addEventListener('click', () => setView('settings'));
  byId('friends-view').addEventListener('click', () => setView('friends'));
  byId('rankings-view').addEventListener('click', () => setView('rankings'));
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
