(function () {
  'use strict';

  const roomIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const storagePrefix = 'cadenza_challenge_';

  globalThis.mountCadenzaChallenges = function ({ onRoom, onLeave, onStopExcerpt, pieces, audio, copyScore }) {
    const heading = document.getElementById('challenge-heading');
    const modes = document.getElementById('game-modes');
    const modeStatus = document.getElementById('mode-status');
    const status = document.getElementById('challenge-status');
    const error = document.getElementById('challenge-error');
    const create = document.getElementById('challenge-create');
    const groupCreate = document.getElementById('group-create');
    const start = document.getElementById('group-start');
    const closeRound = document.getElementById('group-close');
    const scores = document.getElementById('group-scores');
    const casual = () => document.getElementById('game-type').value === 'casual';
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
    let id = roomIdPattern.test(requestedId?.replace(/^g-/, '') || '') ? requestedId : null;
    let room = null;
    let busy = false;
    let refreshing = false;
    let revision = 0;
    let pendingCreation = null;
    let unavailable = false;
    let inviteMode = '';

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

    const chatPanel = document.getElementById('challenge-chat');
    const chatLog = document.getElementById('chat-log');
    const chatInput = document.getElementById('chat-input');
    const chatSend = document.getElementById('chat-send');
    const chatStatus = document.getElementById('chat-status');
    let chatSession = null;
    const unread = document.getElementById('chat-unread');
    function markRead(session) {
      session.unread = 0;
      unread.textContent = '';
      try { localStorage.setItem(session.readKey,String(session.last)); } catch {}
    }

    function renderChat() {
      const roomId = room?.id;
      chatPanel.hidden = !roomId;
      if (roomId === chatSession?.id) return;
      chatSession = null;
      unread.textContent = '';
      if (roomId) {
        const readKey = 'cadenza_chat_read_' + roomId;
        let seen = 0;
        try { seen = Number(localStorage.getItem(readKey)) || 0; } catch {}
        chatSession = {id:roomId, last:0, unread:0, seen, readKey};
      }
      chatPanel.open = false;
      chatLog.replaceChildren();
      chatInput.value = chatStatus.textContent = '';
      chatSend.disabled = false;
    }

    async function updateChat(send = false) {
      const session = chatSession;
      if (!session || document.hidden || (send && !chatPanel.open)) return;
      const body = chatInput.value.trim();
      if (send ? (!body || session.sending) : session.reading) return;
      const flag = send ? 'sending' : 'reading';
      session[flag] = true;
      if (send) {
        chatSend.disabled = true;
        if (session.pending?.body !== body) session.pending = { body, clientId: crypto.randomUUID() };
      }
      try {
        const { messages } = await request(session.id + '/chat', tokenFor(session.id),
          send ? 'POST' : 'GET', send ? session.pending : undefined);
        if (session !== chatSession) return;
        if (send) {
          if (chatInput.value.trim() === body) chatInput.value = '';
          session.pending = null;
        }
        const atBottom = chatLog.scrollHeight - chatLog.clientHeight - chatLog.scrollTop < 8;
        for (const message of messages) {
          if (message.id <= session.last) continue;
          const row = document.createElement('p');
          const label = document.createElement('strong');
          row.classList.toggle('mine', message.mine);
          label.textContent = message.mine ? 'You' : message.name || 'Opponent';
          row.append(label, message.body);
          chatLog.append(row);
          if (!message.mine && message.id > session.seen) session.unread++;
          session.last = message.id;
          if (chatLog.childElementCount > 50) chatLog.firstElementChild.remove();
        }
        if (chatPanel.open) markRead(session);
        else if (session.unread) unread.textContent = session.unread + ' new';
        if (atBottom || send) chatLog.scrollTop = chatLog.scrollHeight;
        if (send || !session.pending) chatStatus.textContent = session.last ? '' : 'No messages yet.';
      } catch (problem) {
        if (session === chatSession) chatStatus.textContent = send ? 'Message not confirmed. Press Send to retry.' : problem.message;
      } finally {
        session[flag] = false;
        if (send && session === chatSession) chatSend.disabled = false;
      }
    }

    chatPanel.addEventListener('toggle', () => {
      if (chatPanel.open && chatSession) {
        markRead(chatSession);
        chatLog.scrollTop = chatLog.scrollHeight;
        updateChat();
      }
    });
    document.getElementById('chat-form').addEventListener('submit', event => {
      event.preventDefault();
      updateChat(true);
    });
    window.setInterval(() => updateChat(), 4000);
    document.addEventListener('visibilitychange', () => updateChat());

    function summary() {
      if (!room) {
        if (!id || unavailable) return '';
        if (inviteMode === 'group') return 'Casual group game for up to five players. Join the lobby to play.';
        if (inviteMode === 'rated') return 'Rated challenge. Joining while signed in counts toward Elo.';
        if (inviteMode === 'casual') return 'Casual challenge. Your rating won’t change.';
        if (inviteMode === 'guest') return 'Guest challenge. Your rating won’t change.';
        return 'Checking challenge…';
      }
      if (room.result) return '';
      if (room.group) {
        if (room.lobby) return room.host ? 'Copy the link for up to four friends. Start when everyone is here.' : 'Waiting for the host to start.';
        if (room.roundResult) {
          const last = room.history.at(-1);
          return (last.winners.length ? 'Round point · ' + last.winners.join(', ') : 'Nobody solved this round.') +
            (last.titleWinner ? ' · Title bonus for ' + last.titleWinner : '');
        }
        if (room.titleBonus === 'open') return 'Name the piece before someone else solves the composer.';
        if (room.titleBonus === 'earned') return 'You earned the title bonus. Waiting for the group.';
        if (room.you.status !== 'playing') return 'Waiting for the remaining players.';
        return 'Fewest guesses wins. Solve first for a chance at the title bonus.';
      }
      if (room.invited && !room.opponent) return 'Challenge sent. Waiting for ' + room.invited + ' to join.';
      if (room.titleBonus === 'exhausted') return 'No title guesses left. Waiting for your opponent.';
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
      if (room.opponent.status === 'finished') return 'Your opponent has finished.';
      return 'Win by using fewer guesses. Solve first for a chance at a title bonus.';
    }

    const listen = document.getElementById('listen-after-round');
    const full = document.getElementById('full-audio');
    const listenError = document.getElementById('listen-error');
    let listeningRound = '';
    let loadId = 0;

    function stopFull() {
      loadId++;
      full.pause();
      full.removeAttribute('src');
      full.load();
      full.hidden = true;
      listenError.textContent = '';
    }

    async function listenToRecording(resume) {
      const piece = pieces[room?.pieceId];
      if (!piece || !room.roundResult) return;
      const position = resume && audio.lastPiece === piece.id ? audio.audioEl?.currentTime || 0 : 0;
      resetReplay();
      audio.stop();
      onStopExcerpt();
      stopFull();
      const version = loadId;
      full.volume = audio.volume;
      full.muted = audio.isMuted;
      full.hidden = false;
      try {
        const {urls} = audio.urlCache[piece.id] || await audio.resolvePieceUrls(piece);
        for (const url of urls) {
          if (version !== loadId) return;
          full.src = url;
          full.onloadedmetadata = () => {
            if (version === loadId && position < full.duration) full.currentTime = position;
          };
          try { await full.play(); return; }
          catch (err) {
            if (err.name === 'NotAllowedError') return; // Native controls remain available.
          }
        }
      } catch {}
      if (version === loadId) listenError.textContent = 'Recording unavailable. Try again.';
    }

    document.getElementById('continue-piece').addEventListener('click', () => listenToRecording(true));
    document.getElementById('restart-piece').addEventListener('click', () => listenToRecording(false));
    for (const key of ['btn-play','btn-replay']) {
      document.getElementById(key).addEventListener('click', () => { if (!full.hidden) stopFull(); });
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
      if (!full.hidden) stopFull();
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
          const guesses = document.createElement('details');
          const summary = document.createElement('summary');
          summary.textContent = r.opponentGuesses || r.others?.length ? 'Compare guesses' : 'Your guesses';
          guesses.append(summary);
          function addList(label, composers, titles) {
            const line = document.createElement('p');
            const name = document.createElement('strong');
            name.textContent = label;
            line.append(name, ' ', composers?.join(', ') || 'No composer guesses.');
            if (titles?.length) line.append(document.createElement('br'), 'Titles: ' + titles.join(' · '));
            guesses.append(line);
          }
          addList('You', r.myGuesses, r.myTitles);
          if (r.opponentGuesses) addList('Opponent', r.opponentGuesses, r.opponentTitles);
          for (const other of r.others || []) addList(other.name, other.guesses, other.titles);
          recording.appendChild(guesses);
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
        if (room.group) {
          row.insertCell().textContent = r.you ?? 'Unsolved';
          row.insertCell().textContent = r.winners.join(', ') || 'None';
          row.insertCell().textContent = r.titleWinner || 'None';
          return;
        }
        for (const side of ['you', 'opponent']) {
          row.insertCell().textContent = (r[side] ?? 'Unsolved') + (r.bonus === side ? ' (+1 title)' : '');
        }
        row.insertCell().textContent = { win: 'Won', loss: 'Lost', draw: 'Draw' }[r.result];
      });
    }

    const rematch = document.getElementById('match-rematch');
    const rematchStatus = document.getElementById('rematch-status');
    let rematchState = {};
    let pollingRematch = false;

    function displayRematch(state) {
      rematchState = state;
      rematch.textContent = state.nextRoom ? 'Open rematch' : state.voted ? 'Cancel request'
        : state.invited ? 'Accept rematch' : 'Rematch';
      rematchStatus.textContent = state.nextRoom ? 'Your rematch is ready.'
        : state.voted ? 'Waiting for your opponent to accept.'
        : state.invited ? 'Your opponent wants a rematch.' : '';
    }

    async function openRematch(target) {
      const freshToken = tokenFor('rematch_' + id);
      if (!freshToken) throw new Error('Open the rematch on the device where you accepted it.');
      const game = await request(target,freshToken);
      tokens.set(target,freshToken);
      try { localStorage.setItem(storagePrefix + target,freshToken); } catch {}
      history.replaceState(null,'',urlFor(target));
      accept(game);
    }

    async function checkRematch() {
      if (room?.group || !room?.result || busy || document.hidden || pollingRematch || rematchState.nextRoom) return;
      const version = revision;
      pollingRematch = true;
      try {
        const state = await request(id + '/rematch',tokenFor(id));
        if (revision !== version || !room?.result) return;
        const waiting = rematchState.voted;
        displayRematch(state);
        if (state.nextRoom && waiting) await act(() => openRematch(state.nextRoom));
      } catch {
        if (revision === version) rematchStatus.textContent = 'Couldn’t check for a rematch. Retrying…';
      } finally { pollingRematch = false; }
    }
    window.setInterval(checkRematch,5000);
    document.addEventListener('visibilitychange',checkRematch);
    rematch.addEventListener('click', () => act(async () => {
      if (!room?.result) return;
      if (rematchState.nextRoom) return openRematch(rematchState.nextRoom);
      const data = rematchState.voted ? {cancel:true} : {token:tokenFor('rematch_' + id,true)};
      const state = await request(id + '/rematch',tokenFor(id),'POST',data);
      displayRematch(state);
      if (state.nextRoom) await openRematch(state.nextRoom);
    }));

    function renderFinal() {
      displayRematch({});
      rematch.hidden = !!room.group;
      checkRematch();
      const { result, tally } = room;
      final.dataset.result = result;
      title.textContent = {win:'You won', loss:'Your opponent won', draw:'Match drawn'}[result];
      if (room.group) title.textContent = room.leaders.length > 1 ? 'Tie for first' : result === 'win' ? 'You won' : room.leaders[0] + ' won';
      document.getElementById('match-score').textContent = room.group ? groupScore() : 'You ' + tally.you + '  ·  Opponent ' + tally.opponent;
      const rating = document.getElementById('match-elo');
      const elo = room.elo;
      const signed = n => (n > 0 ? '+' : '') + n;
      if (elo) {
        const line = (label, after, change) => {
          const span = document.createElement('span');
          span.textContent = label + ' ' + (after - change) + ' → ' + after + ' (' + signed(change) + ')';
          return span;
        };
        rating.replaceChildren(line('Your Elo',elo.rating,elo.delta), line('Opponent',elo.opponent,-elo.delta));
      } else {
        rating.textContent = room.casual ? 'Casual match. No Elo change.' : 'Unranked match. No Elo change.';
      }
      renderHistory(document.getElementById('match-history'), true);
    }

    function groupScore() {
      return room.standings.filter(p => !p.left).sort((a,b) => b.score - a.score)
        .map(p => p.name + ' ' + p.score).join(' · ');
    }

    function renderGroup() {
      groupCreate.hidden = create.hidden;
      closeRound.hidden = !room?.canClose;
      closeRound.disabled = busy;
      start.hidden = !room?.lobby || !room.host;
      start.disabled = busy || (room?.standings?.length || 0) < 2;
      groupCreate.disabled = busy;
      scores.hidden = !room?.group || !!room.result;
      chatInput.placeholder = room?.group ? 'Message the group' : 'Message your opponent';
      chatInput.setAttribute('aria-label', chatInput.placeholder);
      for (const table of document.querySelectorAll('.round-table')) {
        table.classList.toggle('group-table', !!room?.group);
        const cells = table.tHead.rows[0].cells;
        cells[2].textContent = room?.group ? 'Round point' : 'Opponent';
        cells[3].textContent = room?.group ? 'Title bonus' : 'Result';
      }
      if (scores.hidden) return;
      scores.replaceChildren(...room.standings.map((player,i) => {
        const item = document.createElement('li');
        const name = document.createElement('strong');
        name.textContent = player.name + (player.mine ? ' (you)' : '');
        item.append(name, player.left ? 'Left' : room.lobby ? (i ? 'Ready' : 'Host') :
          player.score + (player.score === 1 ? ' point' : ' points') + (player.finished ? ' · Done' : ''));
        return item;
      }));
    }

    function render() {
      renderChat();
      const isFinal = Boolean(room?.result);
      completed.hidden = isFinal || !room?.history.length;
      document.getElementById('round-heading').hidden = !id;
      document.getElementById('match-type').textContent = room?.casual ? 'Casual' : room?.opponent && !isFinal
        ? (room.ranked ? 'Rated' : 'Unranked') : '';
      heading.textContent = room?.lobby ? 'Group game · ' + room.standings.length + '/5' : room && !isFinal ? 'Round ' + room.round + ' of ' + room.total : 'Friend challenge';
      document.getElementById('match-line').hidden = !room || isFinal || !!room.group;
      document.getElementById('match-points').textContent = room?.tally ? room.tally.you + ' : ' + room.tally.opponent : '';
      modes.hidden = modeStatus.hidden = Boolean(id);
      create.hidden = Boolean(id && !unavailable);
      renderGroup();
      create.textContent = id ? 'New challenge' : 'Challenge a friend';
      join.hidden = !id || Boolean(room) || unavailable;
      leave.hidden = !id;
      next.hidden = !room?.roundResult || isFinal;
      next.textContent = next.hidden ? 'Next round' : 'Start round ' + (room.round + 1);
      rematch.disabled = again.disabled = next.disabled = create.disabled = join.disabled = leave.disabled = busy;
      if (!room && id && !inviteMode) join.disabled = true;
      bonus.hidden = room?.titleBonus !== 'open';
      submitTitle.disabled = busy;
      document.getElementById('title-remaining').textContent = bonus.hidden ? '' :
        room.titleRemaining + (room.titleRemaining === 1 ? ' title guess left' : ' title guesses left');
      const key = room?.roundResult ? room.id + '/' + room.round : '';
      if (key !== listeningRound) {
        stopFull();
        listeningRound = key;
      }
      listen.hidden = !key;
      final.hidden = !isFinal;
      share.hidden = room?.group ? !room.lobby || room.standings.length >= 5 : !room || Boolean(room.invited) || Boolean(room.opponent) || unavailable;
      if (!share.hidden) invite.value = urlFor(id).href;
      status.textContent = summary();
      const guesses = document.getElementById('opponent-guesses');
      const names = room?.you.status === 'won' ? room.opponent?.guesses || [] : [];
      const titles = room?.you.status === 'won' && room.roundResult ? room.history.at(-1)?.opponentTitles : null;
      guesses.hidden = !names.length && !titles?.length;
      const line = 'Opponent’s guesses: ' + names.join(', ') + (titles?.length ? ' · Titles: ' + titles.join(' · ') : '');
      if (guesses.textContent !== line) guesses.textContent = line;
      if (room?.group) {
        const lines = room.standings.filter(p => p.guesses.length).map(p => p.name + ' · ' + p.guesses.join(', '));
        guesses.hidden = !lines.length;
        guesses.textContent = lines.join('\n');
      }
      gameScreen.forEach(section => {
        section.hidden = isFinal || !!room?.lobby || Boolean(id && !room && !unavailable)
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
      if (room.lobby) {
        onLeave();
        audio.stop();
      } else onRoom(room, animate);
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
      if (!token && inviteMode) return;
      const version = revision;
      refreshing = true;
      try {
        if (!token) {
          const preview = await request(id + '/preview',crypto.randomUUID());
          if (version === revision) {
            inviteMode = preview.mode;
            error.textContent = '';
            render();
          }
          return;
        }
        const nextRoom = await request(id, token);
        if (version === revision) {
          error.textContent = '';
          accept(nextRoom);
        }
      } catch (problem) {
        if (version !== revision) return;
        if (!room && problem.status === 403) {
          if (!inviteMode) {
            try {
              const preview = await request(id + '/preview',crypto.randomUUID());
              if (version === revision) { inviteMode = preview.mode; render(); }
            } catch { if (version === revision) error.textContent = 'Could not check the challenge. Retrying…'; }
          }
          return;
        }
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
        if ([409,422].includes(problem.status) && room) {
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

    document.addEventListener('cadenza-friend-game', event => {
      const {friend, invite} = event.detail;
      if (busy || (id && id !== invite?.room && !room?.result && !confirm('Leave this game for another challenge?'))) return;
      document.getElementById('players').hidePopover();
      act(async () => {
        requireSecureConnection();
        const target = invite?.room || crypto.randomUUID();
        const token = tokenFor(target,!invite?.outgoing);
        if (!token) throw new Error('Reopen this game on the device where you sent the invite.');
        const game = !invite ? await request('create',token,'POST',{id:target,friend,casual:casual()})
          : invite.outgoing ? await request(target,token) : await request(target+'/join',token,'POST');
        history.replaceState(null,'',urlFor(game.id));
        accept(game);
        document.dispatchEvent(new Event('cadenza-invites-changed'));
      });
    });

    closeRound.addEventListener('click', () => act(async () => {
      if (confirm('End the round for everyone? Unfinished players will score zero.')) {
        accept(await request(id + '/close', tokenFor(id), 'POST', {round:room.round}));
      }
    }));
    start.addEventListener('click', () => act(async () => {
      accept(await request(id + '/start', tokenFor(id), 'POST'));
    }));
    groupCreate.addEventListener('click', () => act(async () => {
      requireSecureConnection();
      const target = 'g-' + crypto.randomUUID();
      const game = await request('create',tokenFor(target,true),'POST',{id:target});
      history.replaceState(null,'',urlFor(target));
      accept(game);
    }));
    const createLink = () => act(async () => {
      requireSecureConnection();
      pendingCreation ||= crypto.randomUUID();
      const nextRoom = await request('create', tokenFor(pendingCreation, true), 'POST', { id: pendingCreation, casual:casual() });
      pendingCreation = null;
      history.replaceState(null, '', urlFor(nextRoom.id));
      accept(nextRoom);
    });
    create.addEventListener('click', createLink);
    document.addEventListener('cadenza-create-link', createLink);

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
      if (room.group) return copyScore('Cadenza · ' + groupScore());
      const outcomes = { win: 'W', loss: 'L', draw: 'D' };
      const result = { win: 'Victory', loss: 'Defeat', draw: 'Draw' }[room.result];
      const bonuses = side => room.history.filter(r => r.bonus === side).length;
      copyScore([
        'Cadenza · ' + result + ' · ' + room.tally.you + '–' + room.tally.opponent,
        'Rounds: ' + room.history.map(r => outcomes[r.result]).join(' '),
        'Title bonuses: ' + bonuses('you') + '–' + bonuses('opponent')
      ].join('\n'));
    });

    again.addEventListener('click', () => room.group ? groupCreate.click() : create.click());
    next.addEventListener('click', () => act(async () => {
      accept(await request(id + '/next', tokenFor(id), 'POST', { round: room.round }));
    }));

    join.addEventListener('click', () => act(async () => {
      requireSecureConnection();
      accept(await request(id + '/join', tokenFor(id, true), 'POST'));
    }));

    leave.addEventListener('click', () => act(async () => {
      if (room?.group && !room.result) {
        if (!room.lobby && !confirm('Leave this match? You’ll forfeit your remaining rounds.')) return;
        await request(id + '/leave', tokenFor(id), 'POST');
      }
      inviteMode = '';
      resetReplay();
      revision += 1;
      id = null;
      room = null;
      unavailable = false;
      error.textContent = '';
      history.replaceState(null, '', urlFor(null));
      onLeave();
      render();
    }));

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
    window.setInterval(() => { if (room?.group) refresh(); }, 2500);
    window.setInterval(() => { if (!room?.group) refresh(); }, 8000);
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
