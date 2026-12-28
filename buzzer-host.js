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
    lastWinner: null,
    teams: [],
    room: null,
    started: false
  };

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
          if (buzz.winnerId && buzz.winnerId !== state.lastWinner) {
            state.lastWinner = buzz.winnerId;
            var player = (room.players && room.players[buzz.winnerId]) || {};
            if (state.winnerHandler) state.winnerHandler({
              playerId: buzz.winnerId,
              name: player.name || 'Player',
              team: player.team || ''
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

    open: function () {
      if (!state.on || !state.code) return Promise.resolve();
      state.buzzSeq += 1;
      state.lastWinner = null;
      return Room.openBuzz(state.code, 'b' + state.buzzSeq);
    },

    lock: function () {
      if (!state.on || !state.code) return Promise.resolve();
      return Room.lockBuzz(state.code).then(function () {
        return Room.setPhase(state.code, 'BUZZ_WAIT', { timerEndsAt: 0 });
      });
    },

    close: function () {
      var code = state.code;
      if (state.unsub) { state.unsub(); state.unsub = null; }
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

  global.BuzzerHost = BuzzerHost;
})(window);
