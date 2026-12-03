(function () {
  'use strict';

  const roomIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const storagePrefix = 'cadenza_challenge_';

  globalThis.mountCadenzaChallenges = function ({ onRoom, onLeave }) {
    const heading = document.getElementById('challenge-heading');
    const modes = document.getElementById('game-modes');
    const modeStatus = document.getElementById('mode-status');
    const status = document.getElementById('challenge-status');
    const error = document.getElementById('challenge-error');
    const create = document.getElementById('challenge-create');
    const join = document.getElementById('challenge-join');
    const leave = document.getElementById('challenge-leave');
    const share = document.getElementById('challenge-share');
    const invite = document.getElementById('challenge-link');
    const copy = document.getElementById('challenge-copy');
    const gameScreen = document.querySelectorAll('[data-game-screen]');
    const tokens = new Map();
    const requestedId = new URL(location.href).searchParams.get('challenge');
    let id = roomIdPattern.test(requestedId || '') ? requestedId : null;
    let room = null;
    let busy = false;
    let refreshing = false;
    let revision = 0;
    let pendingCreation = null;
    let unavailable = false;

    function urlFor(challengeId) {
      const url = new URL(location.href);
      if (challengeId) url.searchParams.set('challenge', challengeId);
      else url.searchParams.delete('challenge');
      return url;
    }

    function tokenFor(challengeId, allowCreate = false) {
      if (tokens.has(challengeId)) return tokens.get(challengeId);
      let token;
      try { token = localStorage.getItem(storagePrefix + challengeId); } catch (_) {}
      if (roomIdPattern.test(token || '')) return token;
      if (!allowCreate) return null;
      token = crypto.randomUUID();
      tokens.set(challengeId, token);
      try { localStorage.setItem(storagePrefix + challengeId, token); } catch (_) {}
      return token;
    }

    async function request(route, token, method = 'GET', data) {
      let response;
      try {
        response = await fetch(new URL('api/challenges/' + route, location.href), {
          method,
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: data === undefined ? undefined : JSON.stringify(data),
          signal: AbortSignal.timeout(10000)
        });
      } catch (_) {
        throw new Error('Could not reach multiplayer. Check your connection and try again.');
      }

      if (!response.headers.get('Content-Type')?.includes('application/json')) {
        throw new Error('Multiplayer requires the Cloudflare Pages deployment.');
      }
      const result = await response.json();
      if (!response.ok) {
        const problem = new Error(result.error || 'Multiplayer is unavailable. Try again shortly.');
        problem.status = response.status;
        throw problem;
      }
      return result;
    }

    function summary() {
      if (!room) return id && !unavailable ? 'You’ve been invited to identify the same excerpt in six guesses.' : '';
      if (room.result) {
        const outcome = { win: 'You win.', loss: 'Your opponent wins.', draw: 'It’s a draw.' }[room.result];
        const score = (playerStatus, count) => playerStatus === 'won' ? 'solved in ' + count : 'didn’t solve';
        return outcome + ' You ' + score(room.you.status, room.you.guesses.length) + ' · Opponent ' +
          score(room.opponent.status, room.opponent.guessCount) + '.';
      }
      if (!room.opponent) return 'Send the invite link to a friend. You can play while you wait.';
      if (room.you.status !== 'playing') return 'Your round is recorded. Waiting for your opponent to finish.';
      if (room.opponent.status === 'finished') return 'Your opponent finished. Solve the excerpt to see the result.';
      return 'Opponent joined. Fewest guesses wins.';
    }

    function render() {
      heading.hidden = !id;
      modes.hidden = modeStatus.hidden = Boolean(id);
      create.hidden = Boolean(id && !room?.result && !unavailable);
      create.textContent = id ? 'New challenge' : 'Challenge a friend';
      join.hidden = !id || Boolean(room) || unavailable;
      leave.hidden = !id;
      create.disabled = join.disabled = leave.disabled = busy;
      share.hidden = !room || Boolean(room.opponent) || unavailable;
      if (!share.hidden) invite.value = urlFor(id).href;
      status.textContent = summary();
      gameScreen.forEach(section => { section.hidden = Boolean(id && !room && !unavailable); });
    }

    function accept(nextRoom, animate = false) {
      id = nextRoom.id;
      room = nextRoom;
      unavailable = false;
      onRoom(room, animate);
      render();
    }

    function closeUnavailableRoom() {
      unavailable = true;
      room = null;
      onLeave();
    }

    async function refresh() {
      if (!id || busy || refreshing || unavailable || room?.result || document.hidden) return;
      const token = tokenFor(id);
      if (!token) return;
      const version = revision;
      refreshing = true;
      try {
        const nextRoom = await request(id, token);
        if (version === revision) {
          error.textContent = '';
          accept(nextRoom);
        }
      } catch (problem) {
        if (version !== revision || (!room && problem.status === 403)) return;
        if (problem.status === 404) closeUnavailableRoom();
        error.textContent = problem.message;
        render();
      } finally {
        refreshing = false;
      }
    }

    async function act(action) {
      if (busy) return;
      revision += 1;
      busy = true;
      error.textContent = '';
      render();
      try {
        await action();
      } catch (problem) {
        error.textContent = problem.message;
        if (id && (problem.status === 404 || (!room && problem.status === 409))) closeUnavailableRoom();
        if (problem.status === 409 && room) {
          try { accept(await request(id, tokenFor(id))); } catch (_) {}
        }
      } finally {
        busy = false;
        render();
      }
    }

    function requireSecureConnection() {
      if (!['http:', 'https:'].includes(location.protocol) || !globalThis.crypto?.randomUUID) {
        throw new Error('Open the hosted game or a localhost preview to play multiplayer.');
      }
    }

    create.addEventListener('click', () => act(async () => {
      requireSecureConnection();
      pendingCreation ||= crypto.randomUUID();
      const nextRoom = await request('create', tokenFor(pendingCreation, true), 'POST', { id: pendingCreation });
      pendingCreation = null;
      history.replaceState(null, '', urlFor(nextRoom.id));
      accept(nextRoom);
    }));

    join.addEventListener('click', () => act(async () => {
      requireSecureConnection();
      accept(await request(id + '/join', tokenFor(id, true), 'POST'));
    }));

    leave.addEventListener('click', () => {
      revision += 1;
      id = null;
      room = null;
      unavailable = false;
      error.textContent = '';
      history.replaceState(null, '', urlFor(null));
      onLeave();
      render();
    });

    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(invite.value);
        copy.textContent = 'Copied';
        setTimeout(() => { copy.textContent = 'Copy invite'; }, 1600);
      } catch (_) {
        invite.select();
        error.textContent = 'Copy the selected invite link.';
      }
    });

    if (requestedId && !id) error.textContent = 'This challenge link is invalid.';
    render();
    window.setInterval(refresh, 8000);
    document.addEventListener('visibilitychange', refresh);
    refresh();

    return {
      submitGuess(composerId) {
        if (!room || unavailable || room.you.status !== 'playing') return;
        return act(async () => {
          const turn = room.you.guesses.length + 1;
          accept(await request(id + '/guess', tokenFor(id), 'POST', { composerId, turn }), true);
        });
      },
      forfeit() {
        if (!room || unavailable || room.you.status !== 'playing') return;
        return act(async () => {
          accept(await request(id + '/forfeit', tokenFor(id), 'POST'));
        });
      }
    };
  };
})();
