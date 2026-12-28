/* Host helper for optional phone buzzers. Load after room.js and judge-qr.js. */
(function (global) {
  'use strict';

  var state = {
    on: false,
    code: null,
    unsub: null,
    buzzSeq: 0,
    winnerHandler: null,
    lastWinner: null,
    teams: []
  };

  function ensureScriptsReady() {
    return typeof Room !== 'undefined';
  }

  function lobbyHtml(room) {
    var players = Object.values((room && room.players) || {});
    if (!players.length) return '<span style="opacity:.75">Waiting for phones to join…</span>';
    return players.map(function (p) {
      var team = (state.teams.find(function (t) { return String(t.id) === String(p.team); }) || {}).name || 'No team yet';
      return '<span style="display:inline-block;margin:4px;padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.25)">' +
        String(p.name || 'Player').replace(/[&<>]/g, '') + ' · ' + String(team).replace(/[&<>]/g, '') + '</span>';
    }).join('');
  }

  var BuzzerHost = {
    isOn: function () { return state.on; },
    code: function () { return state.code; },

    start: function (game, teams, mount) {
      if (!ensureScriptsReady()) return Promise.reject(new Error('Room engine not loaded.'));
      state.teams = teams || [];
      state.on = true;
      state.lastWinner = null;
      return Room.createRoom(game, { teams: state.teams, buzz: { open: false, winnerId: null } }).then(function (res) {
        state.code = res.code;
        if (state.unsub) state.unsub();
        state.unsub = Room.onRoomChange(res.code, function (room) {
          if (!room) return;
          if (mount) {
            var codeEl = mount.querySelector('[data-buzz-code]');
            var qrEl = mount.querySelector('[data-buzz-qr]');
            var listEl = mount.querySelector('[data-buzz-lobby]');
            if (codeEl) codeEl.textContent = res.code;
            if (qrEl && !qrEl.dataset.ready) {
              qrEl.innerHTML = Room.qrSvg(res.url, 180);
              qrEl.dataset.ready = '1';
            }
            if (listEl) listEl.innerHTML = lobbyHtml(room);
          }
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
        return res;
      });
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
      state.lastWinner = null;
      if (code) return Room.closeRoom(code).catch(function () {});
      return Promise.resolve();
    }
  };

  global.BuzzerHost = BuzzerHost;
})(window);
