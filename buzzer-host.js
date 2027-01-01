/* Host helper for optional phone buzzers. Load after room.js and judge-qr.js. */
(function (global) {
  'use strict';

  var state = {
    on: false,
    code: null,
    url: '',
    unsub: null,
    buzzSeq: 0,
    winnerHandler: null,
    answerHandler: null,
    wagerHandler: null,
    timeoutHandler: null,
    lastWinner: null,
    lastAnswerTs: 0,
    lastWagerTs: 0,
    teams: [],
    room: null,
    started: false,
    answerTimer: null,
    reviewTimer: null,
    reviewApply: null,
    hostTick: null,
    hostEndsAt: 0,
    hostTimedOut: false,
    hostOpen: false,
    answerClosed: false
  };

  var ANSWER_KEY = 'wgn_answer_time';

  function joinUrl(code) {
    return new URL('play.html?room=' + encodeURIComponent(code), location.href).href;
  }

  function lobbyHtml(room) {
    var players = Object.values((room && room.players) || {});
    if (!players.length) return '<p style="opacity:.8">Waiting for phones to join…</p>';
    return players.map(function (p) {
      var team = (state.teams.find(function (t) { return String(t.id) === String(p.team); }) || {}).name || 'No team yet';
      return '<div style="margin:6px 0;padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.25);font-weight:800">' +
        String(p.name || 'Player').replace(/[&<>]/g, '') + ' · ' + String(team).replace(/[&<>]/g, '') + '</div>';
    }).join('');
  }

  function ensureUi() {
    if (window.WGN_OFFLINE) return;
    if (document.getElementById('buzz-lobby-screen')) return;
    var screen = document.createElement('div');
    screen.id = 'buzz-lobby-screen';
    screen.setAttribute('data-online-only', '');
    screen.style.cssText = 'display:none;position:fixed;inset:0;z-index:80;background:#020c18;color:#fff;overflow:auto;padding:24px;';
    screen.innerHTML =
      '<div style="max-width:720px;margin:0 auto;text-align:center;">' +
        '<div style="letter-spacing:.14em;font-weight:900;color:#ffc20e;">PHONE BUZZER LOBBY</div>' +
        '<h2 style="font-size:clamp(1.6rem,4vw,2.4rem);margin:8px 0;">Scan to join</h2>' +
        '<div data-buzz-qr style="display:flex;justify-content:center;margin:12px 0;"></div>' +
        '<div style="font-size:clamp(2.4rem,8vw,4.2rem);font-weight:900;letter-spacing:.18em;color:#ffc20e;" data-buzz-code>----</div>' +
        '<p data-buzz-url style="word-break:break-all;font-weight:700;"></p>' +
        '<div data-buzz-lobby style="margin:12px 0 18px;"></div>' +
        '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">' +
          '<button type="button" id="btn-buzz-start-game" style="padding:14px 22px;border:0;border-radius:14px;font-weight:900;background:#ffc20e;color:#17212b;cursor:pointer;">Start Game</button>' +
          '<button type="button" id="btn-buzz-cancel" style="padding:14px 22px;border-radius:14px;font-weight:900;background:#173f55;color:#fff;border:1px solid #326176;cursor:pointer;">Cancel</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(screen);

    var chip = document.createElement('div');
    chip.id = 'buzz-join-chip';
    chip.setAttribute('data-online-only', '');
    chip.style.cssText = 'display:none;position:fixed;right:12px;bottom:12px;z-index:70;gap:8px;align-items:center;';
    chip.innerHTML =
      '<button type="button" id="btn-buzz-chip" style="padding:10px 14px;border-radius:999px;border:1px solid #ffc20e;background:#072033;color:#ffc20e;font-weight:900;cursor:pointer;">📱 Join: ----</button>' +
      '<button type="button" id="btn-buzz-reset" style="padding:10px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:#072033;color:#fff;font-weight:800;cursor:pointer;">Reset Buzzers</button>';
    document.body.appendChild(chip);

    document.getElementById('btn-buzz-chip').addEventListener('click', function () {
      BuzzerHost.showLobby(null);
    });
    document.getElementById('btn-buzz-reset').addEventListener('click', function () {
      if (state.on) BuzzerHost.open();
    });

    var review = document.createElement('div');
    review.id = 'buzz-answer-review';
    review.setAttribute('data-online-only', '');
    review.style.cssText = 'display:none;position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:75;width:min(720px,92vw);background:#071828;color:#fff;border:2px solid #ffc20e;border-radius:18px;padding:18px 20px;text-align:center;box-shadow:0 18px 40px rgba(0,0,0,.45);';
    review.innerHTML =
      '<div style="letter-spacing:.12em;font-weight:900;color:#ffc20e;font-size:.78rem;">PHONE ANSWER</div>' +
      '<div data-review-text style="font-size:clamp(1.6rem,4vw,2.6rem);font-weight:900;margin:8px 0;word-break:break-word;"></div>' +
      '<div data-review-judge style="font-weight:800;margin-bottom:12px;"></div>' +
      '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' +
        '<button type="button" id="btn-buzz-accept" style="padding:10px 16px;border:0;border-radius:12px;font-weight:900;background:#10b981;color:#042016;cursor:pointer;">Accept</button>' +
        '<button type="button" id="btn-buzz-reject" style="padding:10px 16px;border:0;border-radius:12px;font-weight:900;background:#ef4444;color:#fff;cursor:pointer;">Reject</button>' +
      '</div>';
    document.body.appendChild(review);
    document.getElementById('btn-buzz-accept').addEventListener('click', function () { BuzzerHost.finishReview(true); });
    document.getElementById('btn-buzz-reject').addEventListener('click', function () { BuzzerHost.finishReview(false); });

    var host = document.createElement('div');
    host.id = 'buzz-host-panel';
    host.setAttribute('data-online-only', '');
    host.style.cssText = 'display:none;position:fixed;left:50%;bottom:86px;transform:translateX(-50%);z-index:76;width:min(760px,94vw);background:#071828;color:#fff;border:3px solid #ffc20e;border-radius:20px;padding:16px 18px 18px;text-align:center;box-shadow:0 18px 40px rgba(0,0,0,.5);';
    host.innerHTML =
      '<div data-host-name style="font-size:clamp(1.2rem,3vw,1.7rem);font-weight:900;color:#ffc20e;"></div>' +
      '<div data-host-clock style="font-size:clamp(2.4rem,7vw,4.2rem);font-weight:900;line-height:1;margin:6px 0 8px;">30</div>' +
      '<div data-host-status style="font-weight:800;margin-bottom:10px;min-height:1.2em;"></div>' +
      '<form data-host-form autocomplete="off" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">' +
        '<input data-host-input type="text" maxlength="120" placeholder="Type what they said" aria-label="Type what they said" style="flex:1 1 240px;min-width:0;padding:14px 16px;border-radius:12px;border:2px solid #ffc20e;background:#041526;color:#fff;font-size:1.15rem;font-weight:800;">' +
        '<button type="submit" style="padding:14px 18px;border:0;border-radius:12px;font-weight:900;background:#ffc20e;color:#17212b;cursor:pointer;">Check</button>' +
      '</form>' +
      '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:12px;">' +
        '<button type="button" id="btn-host-correct" style="min-width:150px;padding:16px 22px;border:0;border-radius:14px;font-size:1.2rem;font-weight:900;background:#10b981;color:#042016;cursor:pointer;">Correct</button>' +
        '<button type="button" id="btn-host-wrong" style="min-width:150px;padding:16px 22px;border:0;border-radius:14px;font-size:1.2rem;font-weight:900;background:#ef4444;color:#fff;cursor:pointer;">Wrong</button>' +
      '</div>';
    document.body.appendChild(host);
    var input = host.querySelector('[data-host-input]');
    input.addEventListener('keydown', function (e) { e.stopPropagation(); });
    input.addEventListener('keyup', function (e) { e.stopPropagation(); });
    host.querySelector('[data-host-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || !state.hostOpen || state.answerClosed) return;
      var fn = state.hostTyped;
      BuzzerHost.closeHostJudge();
      if (fn) fn(text);
    });
    document.getElementById('btn-host-correct').addEventListener('click', function () {
      if (!state.hostOpen || state.answerClosed) return;
      var fn = state.hostCorrect;
      BuzzerHost.closeHostJudge();
      if (fn) fn();
    });
    document.getElementById('btn-host-wrong').addEventListener('click', function () {
      if (!state.hostOpen || state.answerClosed) return;
      var fn = state.hostWrong;
      BuzzerHost.closeHostJudge();
      if (fn) fn();
    });
  }

  function paintHostClock() {
    var box = document.getElementById('buzz-host-panel');
    if (!box) return;
    var clock = box.querySelector('[data-host-clock]');
    if (state.hostTimedOut) {
      clock.textContent = '0';
      return;
    }
    if (!state.hostEndsAt) {
      clock.textContent = 'No limit';
      return;
    }
    var left = Math.max(0, Math.ceil((state.hostEndsAt - Date.now()) / 1000));
    clock.textContent = String(left);
  }

  function paint() {
    ensureUi();
    var screen = document.getElementById('buzz-lobby-screen');
    screen.querySelector('[data-buzz-code]').textContent = state.code || '----';
    screen.querySelector('[data-buzz-url]').textContent = state.url || '';
    var qr = screen.querySelector('[data-buzz-qr]');
    if (state.url && qr.dataset.url !== state.url) {
      qr.innerHTML = (typeof Room !== 'undefined') ? Room.qrSvg(state.url, 240) : '';
      qr.dataset.url = state.url;
    }
    screen.querySelector('[data-buzz-lobby]').innerHTML = lobbyHtml(state.room);
    var chipBtn = document.getElementById('btn-buzz-chip');
    if (chipBtn) chipBtn.textContent = '📱 Join: ' + (state.code || '----');
  }

  var BuzzerHost = {
    isOn: function () { return state.on; },
    code: function () { return state.code; },
    joinUrl: function () { return state.url; },

    start: function (game, teams) {
      if (typeof Room === 'undefined') return Promise.reject(new Error('Room engine not loaded.'));
      state.teams = teams || [];
      state.on = true;
      state.started = false;
      state.lastWinner = null;
      return Room.createRoom(game, { teams: state.teams, buzz: { open: false, winnerId: null } }).then(function (res) {
        state.code = res.code;
        state.url = joinUrl(res.code);
        if (state.unsub) state.unsub();
        state.unsub = Room.onRoomChange(res.code, function (room) {
          if (!room) return;
          state.room = room;
          paint();
          var buzz = room.buzz || {};
          if (buzz.id && buzz.id !== state.seenBuzzId) {
            state.seenBuzzId = buzz.id;
            state.lastWinner = null;
          }
          if (buzz.winnerId && buzz.winnerId !== state.lastWinner) {
            state.lastWinner = buzz.winnerId;
            var player = (room.players && room.players[buzz.winnerId]) || {};
            if (state.winnerHandler) state.winnerHandler({
              playerId: buzz.winnerId,
              name: player.name || 'Player',
              team: player.team || ''
            });
          }
          var answer = room.answer;
          if (answer && answer.ts && answer.ts !== state.lastAnswerTs) {
            state.lastAnswerTs = answer.ts;
            if (!state.answerClosed) {
              state.answerClosed = true;
              BuzzerHost.clearAnswerTimer();
              BuzzerHost.closeHostJudge();
              if (state.answerHandler) state.answerHandler(answer);
            }
          }
          var wager = room.wager;
          if (wager && wager.ts && wager.ts !== state.lastWagerTs) {
            state.lastWagerTs = wager.ts;
            if (state.wagerHandler) state.wagerHandler(wager);
          }
          if (room.fjAnswers && state.answerHandler && room.phase === 'FJ_ANSWER') {
            Object.keys(room.fjAnswers).forEach(function (pid) {
              var item = room.fjAnswers[pid];
              if (item && item.ts && item.ts !== state['fj_' + pid]) {
                state['fj_' + pid] = item.ts;
                state.answerHandler(item);
              }
            });
          }
          if (room.fjWagers && state.wagerHandler && room.phase === 'FJ_WAGER') {
            Object.keys(room.fjWagers).forEach(function (pid) {
              var item = room.fjWagers[pid];
              if (item && item.ts && item.ts !== state['fjw_' + pid]) {
                state['fjw_' + pid] = item.ts;
                state.wagerHandler(item);
              }
            });
          }
        });
        paint();
        return res;
      });
    },

    showLobby: function (onStart) {
      ensureUi();
      paint();
      var screen = document.getElementById('buzz-lobby-screen');
      var startBtn = document.getElementById('btn-buzz-start-game');
      var cancelBtn = document.getElementById('btn-buzz-cancel');
      screen.style.display = 'block';
      if (state.started) {
        startBtn.textContent = 'Close';
        cancelBtn.style.display = 'none';
        startBtn.onclick = function () { screen.style.display = 'none'; };
      } else {
        startBtn.textContent = 'Start Game';
        cancelBtn.style.display = '';
        startBtn.onclick = function () {
          state.started = true;
          screen.style.display = 'none';
          document.getElementById('buzz-join-chip').style.display = 'flex';
          if (onStart) onStart();
        };
        cancelBtn.onclick = function () {
          screen.style.display = 'none';
          BuzzerHost.close();
        };
      }
    },

    onWinner: function (fn) { state.winnerHandler = fn; },
    onAnswer: function (fn) { state.answerHandler = fn; },
    onWager: function (fn) { state.wagerHandler = fn; },

    room: function () { return state.room; },

    clearAnswerTimer: function () {
      if (state.answerTimer) { clearTimeout(state.answerTimer); state.answerTimer = null; }
    },

    setActor: function (playerId) {
      if (!state.on || !state.code || !playerId) return Promise.resolve();
      return Room.setBuzzWinner(state.code, playerId);
    },

    actorForTeam: function (team) {
      var players = (state.room && state.room.players) || {};
      var ids = Object.keys(players);
      for (var i = 0; i < ids.length; i++) {
        if (String(players[ids[i]].team) === String(team)) return ids[i];
      }
      return null;
    },

    answerChoice: function () {
      try {
        var v = localStorage.getItem(ANSWER_KEY);
        if (v === '15' || v === '30' || v === '60' || v === '0') return Number(v);
      } catch (e) {}
      return 30;
    },

    setAnswerChoice: function (value) {
      var n = Number(value);
      if (n !== 15 && n !== 30 && n !== 60 && n !== 0) n = 30;
      try { localStorage.setItem(ANSWER_KEY, String(n)); } catch (e) {}
      return n;
    },

    secondsFor: function (kind) {
      var choice = BuzzerHost.answerChoice();
      if (choice === 0) return 0;
      if (kind === 'dd') return 45;
      if (kind === 'final') return 60;
      return choice;
    },

    mountAnswerChoice: function (anchor) {
      if (!anchor || document.getElementById('answer-time-select')) return;
      var wrap = document.createElement('label');
      wrap.setAttribute('data-online-only', '');
      wrap.style.cssText = 'display:block;margin-top:8px;font-weight:800;';
      wrap.innerHTML = 'Answer time: <select id="answer-time-select" style="margin-left:6px;padding:6px 8px;border-radius:8px;font-weight:800;">' +
        '<option value="15">15 s</option><option value="30" selected>30 s</option><option value="60">60 s</option><option value="0">No limit</option></select>';
      anchor.appendChild(wrap);
      var sel = document.getElementById('answer-time-select');
      sel.value = String(BuzzerHost.answerChoice());
      sel.addEventListener('change', function () { BuzzerHost.setAnswerChoice(sel.value); });
    },

    beginAnswer: function (opts) {
      if (!state.on || !state.code) return Promise.resolve();
      opts = opts || {};
      BuzzerHost.clearAnswerTimer();
      BuzzerHost.hideReview();
      state.lastAnswerTs = 0;
      state.answerClosed = false;
      var seconds = opts.seconds == null ? BuzzerHost.secondsFor('buzz') : Number(opts.seconds);
      if (!Number.isFinite(seconds) || seconds < 0) seconds = 30;
      var ends = seconds > 0 ? Date.now() + seconds * 1000 : 0;
      var phase = opts.phase || 'BUZZ_ANSWER';
      state.hostEndsAt = ends;
      return Room.openAnswer(state.code, {
        phase: phase,
        timerEndsAt: ends,
        answerPrompt: opts.prompt || '',
        wagerMin: opts.wagerMin == null ? null : opts.wagerMin,
        wagerMax: opts.wagerMax == null ? null : opts.wagerMax,
        answer: null
      }).then(function () {
        paintHostClock();
        if (!seconds) return;
        state.answerTimer = setTimeout(function () {
          state.answerTimer = null;
          var room = state.room || {};
          if (phase === 'FJ_ANSWER') {
            if (state.timeoutHandler) state.timeoutHandler();
            return;
          }
          if (room.answer && room.answer.ts) return;
          if (state.answerClosed) return;
          if (state.timeoutHandler) state.timeoutHandler();
        }, seconds * 1000 + 250);
      });
    },

    showHostJudge: function (opts) {
      if (!state.on) return;
      ensureUi();
      opts = opts || {};
      state.hostOpen = true;
      state.hostTimedOut = false;
      state.answerClosed = false;
      state.hostTyped = opts.onTyped || null;
      state.hostCorrect = opts.onCorrect || null;
      state.hostWrong = opts.onWrong || null;
      var box = document.getElementById('buzz-host-panel');
      box.querySelector('[data-host-name]').textContent = (opts.name || 'Player') + ' buzzed in';
      box.querySelector('[data-host-status]').textContent = 'Host can type the spoken answer, or tap Correct or Wrong.';
      box.querySelector('[data-host-input]').value = '';
      box.style.display = 'block';
      paintHostClock();
      if (state.hostTick) clearInterval(state.hostTick);
      state.hostTick = setInterval(paintHostClock, 250);
      setTimeout(function () {
        var input = box.querySelector('[data-host-input]');
        if (input && state.hostOpen) {
          input.focus();
          try { input.focus({ preventScroll: true }); } catch (e) {}
        }
      }, 40);
    },

    hostDecides: function () {
      var box = document.getElementById('buzz-host-panel');
      if (!box || !state.hostOpen) return;
      box.querySelector('[data-host-status]').textContent = "Time's up - host decides";
      state.hostTimedOut = true;
      state.hostEndsAt = 0;
      box.querySelector('[data-host-clock]').textContent = '0';
    },

    closeHostJudge: function () {
      state.hostOpen = false;
      state.hostTyped = null;
      state.hostCorrect = null;
      state.hostWrong = null;
      if (state.hostTick) { clearInterval(state.hostTick); state.hostTick = null; }
      var box = document.getElementById('buzz-host-panel');
      if (box) box.style.display = 'none';
    },

    closeAnswer: function () {
      state.answerClosed = true;
      BuzzerHost.clearAnswerTimer();
      BuzzerHost.closeHostJudge();
      if (!state.on || !state.code) return Promise.resolve();
      return Room.setPhase(state.code, 'BUZZ_WAIT', { timerEndsAt: 0 });
    },

    onTimeout: function (fn) { state.timeoutHandler = fn; },

    beginWager: function (opts) {
      if (!state.on || !state.code) return Promise.resolve();
      opts = opts || {};
      state.lastWagerTs = 0;
      return Room.setPhase(state.code, opts.phase || 'DD_WAGER', {
        timerEndsAt: Date.now() + (Number(opts.seconds) || 20) * 1000,
        wagerMin: opts.wagerMin,
        wagerMax: opts.wagerMax,
        wagerHint: opts.hint || '',
        wager: null,
        answer: null
      });
    },

    showReview: function (text, autoCorrect, applyFn) {
      ensureUi();
      BuzzerHost.hideReview();
      var box = document.getElementById('buzz-answer-review');
      box.querySelector('[data-review-text]').textContent = text || '(blank)';
      box.querySelector('[data-review-judge]').textContent = autoCorrect ? 'Auto-judge: Correct' : 'Auto-judge: Wrong';
      box.style.display = 'block';
      state.reviewApply = applyFn;
      state.reviewAuto = !!autoCorrect;
      state.reviewTimer = setTimeout(function () {
        BuzzerHost.finishReview(state.reviewAuto);
      }, 3000);
    },

    finishReview: function (correct) {
      var apply = state.reviewApply;
      BuzzerHost.hideReview();
      if (apply) apply(!!correct);
    },

    hideReview: function () {
      if (state.reviewTimer) { clearTimeout(state.reviewTimer); state.reviewTimer = null; }
      state.reviewApply = null;
      var box = document.getElementById('buzz-answer-review');
      if (box) box.style.display = 'none';
    },

    reviewing: function () { return !!state.reviewApply; },

    open: function () {
      if (!state.on || !state.code) return Promise.resolve();
      BuzzerHost.clearAnswerTimer();
      BuzzerHost.hideReview();
      BuzzerHost.closeHostJudge();
      state.answerClosed = false;
      state.buzzSeq += 1;
      state.lastAnswerTs = 0;
      return Room.clearAnswer(state.code).then(function () {
        return Room.openBuzz(state.code, 'b' + state.buzzSeq);
      });
    },

    lock: function () {
      if (!state.on || !state.code) return Promise.resolve();
      return Room.lockBuzz(state.code).then(function () {
        return Room.setPhase(state.code, 'BUZZ_WAIT', { timerEndsAt: 0, answer: null });
      });
    },

    close: function () {
      var code = state.code;
      if (state.unsub) { state.unsub(); state.unsub = null; }
      BuzzerHost.clearAnswerTimer();
      BuzzerHost.hideReview();
      BuzzerHost.closeHostJudge();
      state.on = false;
      state.code = null;
      state.url = '';
      state.room = null;
      state.started = false;
      state.lastWinner = null;
      var screen = document.getElementById('buzz-lobby-screen');
      var chip = document.getElementById('buzz-join-chip');
      if (screen) screen.style.display = 'none';
      if (chip) chip.style.display = 'none';
      if (code) return Room.closeRoom(code).catch(function () {});
      return Promise.resolve();
    }
  };

  function levenshtein(a, b) {
    a = String(a || '');
    b = String(b || '');
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = [];
    for (var j = 0; j <= b.length; j++) prev[j] = j;
    for (var i = 1; i <= a.length; i++) {
      var cur = [i];
      for (var k = 1; k <= b.length; k++) {
        var cost = a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1;
        cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + cost);
      }
      prev = cur;
    }
    return prev[b.length];
  }

  function typoBudget(len) {
    if (len < 4) return 0;
    return Math.max(1, Math.round(len / 5));
  }

  BuzzerHost.normalizeLoose = function (str) {
    return String(str || '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(?:(?:what|who|where|when|which)\s+(?:is|are|was|were)\s+)/, '')
      .replace(/^(?:a|an|the)\s+/, '')
      .trim();
  };

  BuzzerHost.compact = function (str) {
    return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  };

  BuzzerHost.fuzzyEquals = function (guess, candidate) {
    var g = BuzzerHost.normalizeLoose(guess);
    var c = BuzzerHost.normalizeLoose(candidate);
    if (!g || !c) return false;
    if (g === c) return true;
    var gp = g.replace(/s\b/g, '');
    var cp = c.replace(/s\b/g, '');
    if (gp && gp === cp) return true;
    var dist = levenshtein(g, c);
    return dist <= typoBudget(Math.max(g.length, c.length));
  };

  BuzzerHost.fuzzyAny = function (guess, candidates) {
    return (candidates || []).some(function (cand) {
      return String(cand || '').split('/').some(function (part) {
        return BuzzerHost.fuzzyEquals(guess, part);
      });
    });
  };

  global.BuzzerHost = BuzzerHost;
})(window);
