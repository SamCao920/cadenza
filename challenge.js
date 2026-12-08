(function () {
  'use strict';

  const roomIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const storagePrefix = 'cadenza_challenge_';

  globalThis.mountCadenzaChallenges = function ({ onRoom, onLeave, pieces, audio, copyScore }) {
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
    const next = document.getElementById('challenge-next');
    const bonus = document.getElementById('title-bonus-form');
    const answer = document.getElementById('piece-title');
    const titleFeedback = document.getElementById('title-feedback');
    const submitTitle = document.getElementById('submit-title');
    const final = document.getElementById('match-final');
    const title = document.getElementById('match-title');
    const again = document.getElementById('match-again');
    const gameScreen = document.querySelectorAll('[data-game-screen]');
    const completed = document.getElementById('completed-rounds');
    const replayStatus = document.getElementById('replay-status');
    let replayButton = null;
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
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Cadenza-UI': 'title-input' },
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
      if (!room) return id && !unavailable ? 'Join to hear the same excerpt on your own device.' : '';
      if (room.result) return '';
      if (room.titleBonus === 'waiting') return 'Composer solved. Share your invite to open the title bonus when your opponent joins.';
      if (room.titleBonus === 'open') return 'Composer solved. Name the piece before your opponent solves the composer.';
      if (room.titleBonus === 'earned' && !room.roundResult) return 'Correct title. You earned a bonus point.';
      if (!room.opponent) return 'Send your friend the link. Each of you can play and replay the excerpt on your own device.';
      if (room.roundResult) {
        const last = room.history.at(-1);
        const outcome = { win: 'You won this round.', loss: 'Your opponent won this round.', draw: 'Round drawn.' };
        const guesses = n => n === null ? 'unsolved' : n + (n === 1 ? ' guess' : ' guesses');
        return outcome[last.result] + ' You: ' + guesses(last.you) + ' · Opponent: ' + guesses(last.opponent) + '.' +
          (last.bonus ? (last.bonus === 'you' ? ' You earned' : ' Your opponent earned') + ' the title bonus (+1).' : '');
      }
      if (room.you.status !== 'playing') return 'Your round is in. Waiting for your opponent to finish.';
      if (room.opponent.status === 'finished') return 'Your opponent has finished. Your turn.';
      return 'Fewest guesses wins the round. Name the piece before your opponent solves for a bonus point.';
    }

    function resetReplay() {
      if (replayButton) {
        audio.stop();
        replayButton.textContent = 'Play excerpt';
        replayButton.setAttribute('aria-pressed', 'false');
        replayButton = null;
      }
      replayStatus.textContent = '';
    }

    function toggleReplay(button, piece) {
      const wasActive = button === replayButton;
      resetReplay();
      if (wasActive) return;
      replayButton = button;
      button.textContent = 'Stop';
      button.setAttribute('aria-pressed', 'true');
      function update() {
        if (button !== replayButton) return;
        if (audio.isLoading) replayStatus.textContent = 'Loading ' + piece.title + '…';
        else if (audio.isPlaying) replayStatus.textContent = 'Playing ' + piece.title;
        else {
          resetReplay();
          if (audio.errorMsg) replayStatus.textContent = 'Recording unavailable. Try playing the excerpt again.';
        }
      }
      audio.playPiece(piece, update, update);
    }

    function renderHistory(body, allowReplay) {
      body.replaceChildren();
      room.history.forEach((r, i) => {
        const row = body.insertRow();
        const recording = row.insertCell();
        recording.textContent = (i + 1) + '. ' + r.composer;
        const piece = pieces[r.pieceId];
        if (piece) {
          const work = document.createElement('span');
          work.className = 'work-title';
          work.textContent = piece.title;
          recording.appendChild(work);
          if (allowReplay) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'replay';
            button.textContent = 'Play excerpt';
            button.setAttribute('aria-label', 'Replay round ' + (i + 1) + ', ' + piece.title);
            button.setAttribute('aria-pressed', 'false');
            button.addEventListener('click', () => toggleReplay(button, piece));
            recording.appendChild(button);
          }
        }
        for (const side of ['you', 'opponent']) {
          row.insertCell().textContent = (r[side] ?? 'Unsolved') + (r.bonus === side ? ' (+1 title)' : '');
        }
        row.insertCell().textContent = { win: 'Won', loss: 'Lost', draw: 'Draw' }[r.result];
      });
    }

    function renderFinal() {
      const { result, tally, total } = room;
      const sweep = total === 5 && room.history.every(r => r.result === 'loss');
      const reviews = {
        win: ['Victory', 'Take a bow.', 'The encore is yours. Your opponent will be in the practice room.'],
        loss: ['Defeat', sweep ? 'A clean sweep.' : 'No encore.',
          sweep ? 'Five curtain calls for your opponent. Thank you for turning the pages.'
            : 'Your opponent took the curtain call. You can start stacking the chairs.'],
        draw: ['Draw', 'Share the bow.', 'The score is level. Both names stay on the program.']
      };
      const [verdict, headline, review] = reviews[result];
      final.dataset.result = result;
      document.getElementById('match-verdict').textContent = verdict;
      title.textContent = headline;
      document.getElementById('match-review').textContent = review;
      document.getElementById('match-score').textContent = 'You ' + tally.you + ' : ' + tally.opponent + ' Opponent';
      renderHistory(document.getElementById('match-history'), true);
    }

    function render() {
      const isFinal = Boolean(room?.result);
      completed.hidden = isFinal || !room?.history.length;
      heading.hidden = !id;
      heading.textContent = room && !isFinal
        ? 'Round ' + room.round + ' of ' + room.total + ' · You ' + room.tally.you + ' : ' + room.tally.opponent + ' Opponent'
        : 'Friend challenge';
      modes.hidden = modeStatus.hidden = Boolean(id);
      create.hidden = Boolean(id && !unavailable);
      create.textContent = id ? 'New challenge' : 'Challenge a friend';
      join.hidden = !id || Boolean(room) || unavailable;
      leave.hidden = !id;
      next.hidden = !room?.roundResult || isFinal;
      next.textContent = next.hidden ? 'Next round' : 'Start round ' + (room.round + 1);
      again.disabled = next.disabled = create.disabled = join.disabled = leave.disabled = busy;
      bonus.hidden = room?.titleBonus !== 'open';
      submitTitle.disabled = busy;
      final.hidden = !isFinal;
      share.hidden = !room || Boolean(room.opponent) || unavailable;
      if (!share.hidden) invite.value = urlFor(id).href;
      status.textContent = summary();
      gameScreen.forEach(section => {
        section.hidden = isFinal || Boolean(id && !room && !unavailable)
          || (section.id === 'guess-input-section' && !bonus.hidden);
      });
    }

    function accept(nextRoom, animate = false) {
      const bonusOpened = nextRoom.titleBonus === 'open' && room?.titleBonus !== 'open';
      const showFinal = nextRoom.result && (!room?.result || room.id !== nextRoom.id);
      const advanced = room?.id === nextRoom.id && room.round !== nextRoom.round;
      if (nextRoom.id !== room?.id || advanced || nextRoom.titleBonus !== 'open') {
        answer.value = '';
        titleFeedback.textContent = '';
      }
      const historyChanged = nextRoom.id !== room?.id || nextRoom.history.length !== room?.history.length;
      if (nextRoom.id !== room?.id) {
        resetReplay();
        completed.open = false;
      }
      id = nextRoom.id;
      room = nextRoom;
      unavailable = false;
      onRoom(room, animate);
      if (showFinal) renderFinal();
      else if (historyChanged && !room.result) {
        document.getElementById('completed-label').textContent = 'Completed rounds (' + room.history.length + ')';
        renderHistory(document.getElementById('completed-history'), false);
      }
      render();
      if (showFinal) title.focus();
      else if (bonusOpened) answer.focus();
      else if (advanced) {
        heading.tabIndex = -1;
        heading.focus();
      }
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
        if (problem.status === 422 && !bonus.hidden) titleFeedback.textContent = problem.message;
        else error.textContent = problem.message;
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

    bonus.addEventListener('submit', event => {
      event.preventDefault();
      if (room?.titleBonus !== 'open' || !answer.value.trim()) return;
      titleFeedback.textContent = '';
      act(async () => {
        accept(await request(id + '/title', tokenFor(id), 'POST', { round: room.round, title: answer.value.trim() }));
      });
    });

    document.getElementById('match-copy').addEventListener('click', () => {
      if (!room?.result) return;
      const outcomes = { win: 'W', loss: 'L', draw: 'D' };
      const result = { win: 'Victory', loss: 'Defeat', draw: 'Draw' }[room.result];
      const bonuses = side => room.history.filter(r => r.bonus === side).length;
      copyScore([
        'Cadenza · ' + result + ' · ' + room.tally.you + '–' + room.tally.opponent,
        'Rounds: ' + room.history.map(r => outcomes[r.result]).join(' '),
        'Title bonuses: ' + bonuses('you') + '–' + bonuses('opponent')
      ].join('\n'));
    });

    again.addEventListener('click', () => create.click());
    next.addEventListener('click', () => act(async () => {
      accept(await request(id + '/next', tokenFor(id), 'POST', { round: room.round }));
    }));

    join.addEventListener('click', () => act(async () => {
      requireSecureConnection();
      accept(await request(id + '/join', tokenFor(id, true), 'POST'));
    }));

    leave.addEventListener('click', () => {
      resetReplay();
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
          accept(await request(id + '/guess', tokenFor(id), 'POST', { composerId, turn, round: room.round }), true);
        });
      },
      forfeit() {
        if (!room || unavailable || room.you.status !== 'playing') return;
        return act(async () => {
          accept(await request(id + '/forfeit', tokenFor(id), 'POST', { round: room.round }));
        });
      }
    };
  };
})();
