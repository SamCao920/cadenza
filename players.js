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
  let currentView = 'login';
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

  let viewedPlayer = '';
  let returnView = 'rankings';
  let older = null;
  function playerLink(name) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'player-link';
    button.textContent = name;
    button.setAttribute('aria-label', 'View profile of ' + name);
    button.addEventListener('click', () => run(async () => {
      returnView = currentView;
      setView('profile');
      viewedPlayer = name;
      await showPlayer();
    }));
    return button;
  }

  function signed(value) {
    return value > 0 ? '+' + value : String(value);
  }

  function plotRatings(results) {
    byId('rating-trend').hidden = !results.length;
    if (!results.length) return;
    const start = results[0].rating - results[0].delta;
    const values = [start,...results.map(game => game.rating)];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const middle = (min+max)/2;
    const points = values.map((value,i) => [6 + 328*i/results.length,45-(value-middle)*72/Math.max(32,max-min)]);
    byId('rating-line').setAttribute('points',points.map(p=>p.join(',')).join(' '));
    byId('rating-dot').setAttribute('cx',points.at(-1)[0]);
    byId('rating-dot').setAttribute('cy',points.at(-1)[1]);
    byId('rating-caption').textContent = (results.length === 1 ? 'Last match' : 'Last ' + results.length + ' matches')
      + ' · ' + start + ' → ' + values.at(-1) + ' Elo';
    const form = byId('profile-form');
    form.replaceChildren();
    for (const game of results.slice(-10)) {
      const mark = document.createElement('span');
      mark.dataset.outcome = game.result;
      mark.textContent = game.result;
      mark.title = ({W:'Win',D:'Draw',L:'Loss'})[game.result] + ' · ' + game.rating + ' Elo (' + signed(game.delta) + ')';
      mark.setAttribute('aria-label',mark.title);
      form.append(mark);
    }
  }

  async function showArchive(cursor) {
    const {rows,next} = await api('archive' + (cursor ? '?before=' + cursor : ''));
    for (const game of rows) {
      const row = document.createElement('li');
      const result = document.createElement('strong');
      result.textContent = game.result;
      const name = document.createElement('span');
      name.textContent = game.handle;
      const rating = document.createElement('span');
      rating.textContent = game.rating + ' (' + signed(game.delta) + ')';
      row.append(result,name,rating);
      let canReview = false;
      try { canReview = game.room && localStorage.getItem('cadenza_challenge_' + game.room); } catch {}
      if (canReview) {
        const link = document.createElement('a');
        const url = new URL(location.href);
        url.searchParams.set('challenge',game.room);
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = 'Review';
        link.setAttribute('aria-label','Review match against ' + game.handle + ' in a new tab');
        row.append(link);
      }
      byId('archive-list').append(row);
    }
    older = next;
    byId('archive-more').hidden = !older;
    byId('archive').hidden = !byId('archive-list').childElementCount;
  }

  async function showPlayer() {
    byId('profile-back').hidden = !viewedPlayer;
    byId('profile-back').textContent = returnView === 'friends' ? 'Back to friends' : 'Back to leaderboard';
    byId('profile-name').textContent = '';
    byId('profile-summary').textContent = '';
    byId('rating-trend').hidden = byId('archive').hidden = true;
    byId('archive-list').replaceChildren();
    const info = await api('player' + (viewedPlayer ? '?handle=' + encodeURIComponent(viewedPlayer) : ''));
    const {played,wins,draws,peak,rating} = info;
    byId('profile-name').textContent = (info.self ? 'Peak rating' : info.handle) + ' · ' + (info.self ? peak : rating) + ' Elo';
    byId('profile-summary').textContent = !played ? 'No ranked matches yet.' :
      (info.self ? '' : 'Peak ' + peak + ' · ') + wins + 'W · ' + (played-wins-draws) + 'L · ' + draws + 'D · ' +
      Math.round(100*wins/played) + '% wins';
    plotRatings(info.recent);
    if (info.self && played) await showArchive();
    panel.scrollTop = 0;
  }

  byId('profile-view').addEventListener('click', () => run(async () => {
    setView('profile');
    viewedPlayer = '';
    await showPlayer();
  }));
  byId('archive-more').addEventListener('click', () => run(() => showArchive(older)));
  byId('profile-back').addEventListener('click', () => setView(returnView));

  function showFriends(list) {
    const target = byId('friends-list');
    target.replaceChildren();
    byId('friends-empty').hidden = list.length > 0;
    for (const friend of list) {
      const row = document.createElement('li');
      const identity = document.createElement('div');
      identity.className = 'friend-identity';
      identity.append(playerLink(friend.handle));
      const invite = friend.accepted && invitations.find(i => i.handle === friend.handle);
      if (invite || !friend.accepted) {
        const note = document.createElement('small');
        note.textContent = invite ? (invite.outgoing ? 'Challenge sent' : 'Invited you to play')
          : friend.outgoing ? 'Request sent' : 'Friend request';
        if (invite) note.textContent += invite.casual ? ' · Casual' : ' · Rated';
        identity.append(note);
      }
      if (friend.accepted && Number.isInteger(friend.rating)) {
        const rating = document.createElement('small');
        rating.textContent = friend.rating + ' Elo';
        identity.append(rating);
      }
      if (friend.played) {
        const record = document.createElement('small');
        const losses = friend.played - friend.wins - friend.draws;
        record.textContent = friend.wins + 'W · ' + losses + 'L · ' + friend.draws + 'D';
        record.title = 'Your wins, losses and draws against ' + friend.handle;
        identity.append(record);
      }
      row.append(identity);
      function button(label, action) {
        const b = document.createElement('button');
        b.className = action === 'accept' ? 'friend-play' : 'friend-action';
        b.textContent = label;
        b.addEventListener('click', () => run(async () => {
          if (friend.accepted && !confirm('Remove ' + friend.handle + ' from your friends?')) return;
          await api('friends', { action, handle: friend.handle });
          await refresh();
        }));
        row.append(b);
      }
      if (friend.accepted) {
        const play = document.createElement('button');
        play.className = 'friend-play';
        play.textContent = !invite ? 'Challenge' : invite.outgoing ? 'Reopen' : 'Join game';
        play.addEventListener('click', () => document.dispatchEvent(new CustomEvent('cadenza-friend-game',
          {detail:{friend:friend.handle, invite}})));
        row.append(play);
        if (invite) {
          const cancel = document.createElement('button');
          cancel.className = 'friend-action';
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
      row.classList.toggle('my-standing', player.handle === owner);
      const losses = player.played - player.wins - player.draws;
      for (const value of [player.place,player.handle,player.rating,player.wins,player.draws,losses,player.played]) {
        const cell = row.insertCell();
        cell.append(row.cells.length === 2 ? playerLink(player.handle) : String(value));
      }
    }
    byId('ranking-empty').textContent = rows.length ? '' : 'No ranked matches yet.';
  }

  function setView(view) {
    for (const button of panel.querySelectorAll('.player-views button')) {
      const selected = button.id === view + '-view';
      byId(button.getAttribute('aria-controls')).hidden = !selected;
      button.setAttribute('aria-pressed', String(selected));
    }
    currentView = view;
    byId('players-refresh').parentElement.hidden = view === 'settings' || view === 'login';
    if (view !== 'login') passwordInput.value = '';
    byId('password-settings').open = false;
    status.textContent = '';
    resetSettings();
  }

  async function updateProfile() {
    const profile = await api('profile');
    byId('account-heading').textContent = profile.handle || 'Player account';
    const rating = byId('account-elo');
    rating.hidden = !Number.isInteger(profile.rating);
    rating.textContent = rating.hidden ? '' : profile.rating + ' Elo';
    byId('login-view').hidden = Boolean(profile.handle);
    byId('create-link').hidden = new URL(location.href).searchParams.has('challenge');
    owner = profile.handle || '';
    byId('profile-view').hidden = byId('settings-view').hidden = !owner;
    if (!owner) byId('archive-list').replaceChildren();
    byId('password-settings').hidden = profile.provider !== 'password';
    byId('rename-note').textContent = profile.provider === 'github'
      ? 'This changes your Cadenza name only. You’ll still sign in with GitHub.'
      : 'Use this name to sign in. It’s visible to friends and on the leaderboard.';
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
    if (owner && currentView === 'login') setView('friends');
    if (!owner && currentView !== 'rankings') setView('login');
    scope.options[1].disabled = !profile.handle;
    if (!profile.handle) scope.value = 'global';
    friends = profile.friends;
    showInvites(profile.invites || []);
  }

  async function refresh() {
    await updateProfile();
    if (currentView === 'rankings') await showBoard();
    if (currentView === 'profile') await showPlayer();
  }

  function switchLogin(create) {
    registering = create;
    passwordInput.value = '';
    passwordInput.minLength = create ? 12 : 1;
    passwordInput.autocomplete = create ? 'new-password' : 'current-password';
    byId('register-note').hidden = !create;
    byId('login-view').textContent = create ? 'Create account' : 'Sign in';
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
      byId('password-settings').open = false;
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
  byId('game-type').addEventListener('change', event => {
    byId('mode-explanation').textContent = event.target.value === 'casual'
      ? 'Play without changing either rating.' : 'Both players must sign in for Elo to count.';
  });
  const create = byId('challenge-create');
  create.addEventListener('click', event => {
    if (!owner || new URL(location.href).searchParams.has('challenge')) return;
    event.stopImmediatePropagation();
    setView('friends');
    panel.showPopover();
  }, {capture:true});
  byId('create-link').addEventListener('click', () => {
    panel.hidePopover();
    document.dispatchEvent(new Event('cadenza-create-link'));
  });
  const initialProfile = updateProfile().catch(() => {});
  panel.addEventListener('toggle', async event => {
    if (event.newState !== 'open') {
      passwordInput.value = '';
      if (currentView === 'profile' && viewedPlayer) setView(returnView);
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
  byId('login-view').addEventListener('click', () => setView('login'));
  byId('rankings-view').addEventListener('click', () => {
    setView('rankings');
    run(showBoard);
  });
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
