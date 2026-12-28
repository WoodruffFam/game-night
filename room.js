/* ===== Woodruff Game Night — Shared Firebase Room Engine (room.js) =====
 * Load AFTER:
 *   <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
 *   <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-database-compat.js"></script>
 *   <script src="judge-qr.js"></script>  (optional on phones; used for TV join QR)
 */
(function (global) {
  'use strict';

  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyDUBu4Ed6L5JP-OiEMxRbeWMDBSp8RejOA",
    authDomain: "woodruff-game-night.firebaseapp.com",
    databaseURL: "https://woodruff-game-night-default-rtdb.firebaseio.com",
    projectId: "woodruff-game-night",
    storageBucket: "woodruff-game-night.firebasestorage.app",
    messagingSenderId: "296709934454",
    appId: "1:296709934454:web:d2391ad839c0e772697e57"
  };

  var SITE_BASE = "https://woodrufffam.github.io/game-night/";
  var SAFE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // 24 letters, avoids I/O confusion
  var SESSION_KEY = "wgn_player_session_v1";

  var _db = null;

  function ensureDb() {
    if (_db) return _db;
    if (typeof firebase === "undefined" || !firebase.database) {
      throw new Error("Firebase SDK not loaded. Include firebase-app-compat.js and firebase-database-compat.js before room.js.");
    }
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    _db = firebase.database();
    return _db;
  }

  function randomCode() {
    var code = "";
    for (var i = 0; i < 4; i++) {
      code += SAFE_LETTERS.charAt(Math.floor(Math.random() * SAFE_LETTERS.length));
    }
    return code;
  }

  function cleanCode(raw) {
    return String(raw || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  }

  function makeId(prefix) {
    return (prefix || "p") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function getSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(obj) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(obj));
    } catch (e) {}
  }

  function clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function roomRef(code) {
    var c = cleanCode(code);
    if (!/^[A-Z]{4}$/.test(c)) throw new Error("Room code must be 4 letters (A–Z).");
    return ensureDb().ref("rooms/" + c);
  }

  function joinUrl(code) {
    return SITE_BASE + "play.html?room=" + encodeURIComponent(cleanCode(code));
  }

  function qrSvg(url, px) {
    var size = px || 220;
    if (typeof qrcode === "function") {
      try {
        var q = qrcode(0, "L");
        q.addData(url);
        q.make();
        return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true })
          .replace("<svg ", '<svg width="' + size + '" height="' + size + '" style="background:#fff;border-radius:12px;max-width:100%;height:auto;" ');
      } catch (e) {}
    }
    return '<div style="padding:16px;color:#111;font-weight:800;font-size:0.9rem;text-align:center;">Open:<br>' + url + '</div>';
  }

  var Room = {
    config: FIREBASE_CONFIG,
    siteBase: SITE_BASE,
    cleanCode: cleanCode,
    joinUrl: joinUrl,
    qrSvg: qrSvg,
    getSession: getSession,
    clearSession: clearSession,

    createRoom: function (gameType, extra) {
      var db = ensureDb();
      function tryCreate(attemptsLeft) {
        var code = randomCode();
        var ref = db.ref("rooms/" + code);
        return ref.once("value").then(function (snap) {
          var existing = snap.val();
          // Reuse if missing or older than 12 hours
          var stale = !existing || !existing.createdAt || (Date.now() - existing.createdAt > 12 * 3600 * 1000);
          if (stale) {
            var init = Object.assign({
              code: code,
              game: gameType || "quip_clash",
              phase: "LOBBY",
              round: 0,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              players: {},
              answers: {},
              votes: {},
              prompt: null,
              kidChoices: [],
              voteOptions: [],
              timerEndsAt: 0
            }, extra || {});
            return ref.set(init).then(function () {
              return { code: code, ref: ref, url: joinUrl(code) };
            });
          }
          if (attemptsLeft <= 0) {
            return Promise.reject(new Error("Could not find a free room code. Try again."));
          }
          return tryCreate(attemptsLeft - 1);
        });
      }
      return tryCreate(6);
    },

    joinRoom: function (rawCode, rawName, opts) {
      var code = cleanCode(rawCode);
      var name = String(rawName || "").trim().slice(0, 20);
      if (!/^[A-Z]{4}$/.test(code)) return Promise.reject(new Error("Enter a 4-letter room code."));
      if (!name) return Promise.reject(new Error("Enter your name first."));

      var ref = roomRef(code);
      return ref.once("value").then(function (snap) {
        var data = snap.val();
        if (!data) throw new Error("Room " + code + " was not found. Check the code on the TV.");

        var prev = getSession();
        var playerId = (prev && prev.roomCode === code && prev.playerId) ? prev.playerId : makeId("p");
        var kidAssist = !!(opts && opts.kidAssist);

        var playerRef = ref.child("players/" + playerId);
        return playerRef.once("value").then(function (pSnap) {
          var existingScore = (pSnap.val() && typeof pSnap.val().score === "number") ? pSnap.val().score : 0;
          var prevTeam = (pSnap.val() && pSnap.val().team) || (opts && opts.team) || "";
          var playerData = {
            id: playerId,
            name: name,
            score: existingScore,
            kidAssist: kidAssist,
            team: prevTeam,
            joinedAt: Date.now()
          };
          return playerRef.set(playerData).then(function () {
            saveSession({ roomCode: code, playerId: playerId, name: name, kidAssist: kidAssist });
            return { code: code, playerId: playerId, name: name, kidAssist: kidAssist, room: data };
          });
        });
      });
    },

    setPhase: function (code, phase, payload) {
      var update = Object.assign({
        phase: phase,
        updatedAt: Date.now()
      }, payload || {});
      return roomRef(code).update(update);
    },

    clearRoundInputs: function (code, roundKey) {
      var updates = { updatedAt: Date.now() };
      updates["answers/" + roundKey] = null;
      updates["votes/" + roundKey] = null;
      return roomRef(code).update(updates);
    },

    submitAnswer: function (code, roundKey, playerId, text) {
      var clean = String(text || "").trim().slice(0, 120);
      if (!clean) return Promise.reject(new Error("Type or tap an answer first."));
      return roomRef(code).child("answers/" + roundKey + "/" + playerId).set({
        text: clean,
        ts: Date.now()
      });
    },

    submitDrawing: function (code, roundKey, playerId, dataUrl) {
      var img = String(dataUrl || "");
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(img)) {
        return Promise.reject(new Error("Drawing is empty or too large."));
      }
      if (img.length > 90000) {
        return Promise.reject(new Error("Drawing is empty or too large."));
      }
      return roomRef(code).child("drawings/" + roundKey + "/" + playerId).set({
        img: img,
        ts: Date.now()
      });
    },

    submitVote: function (code, roundKey, playerId, choiceId) {
      return roomRef(code).child("votes/" + roundKey + "/" + playerId).set({
        choiceId: choiceId,
        ts: Date.now()
      });
    },

    updateScores: function (code, scoreMap) {
      var updates = { updatedAt: Date.now() };
      Object.keys(scoreMap || {}).forEach(function (pid) {
        updates["players/" + pid + "/score"] = scoreMap[pid];
      });
      return roomRef(code).update(updates);
    },

    onRoomChange: function (code, cb) {
      var ref = roomRef(code);
      var handler = function (snap) { cb(snap.val()); };
      ref.on("value", handler);
      return function unsubscribe() { ref.off("value", handler); };
    },

    leaveRoom: function (code, playerId) {
      if (!code || !playerId) return Promise.resolve();
      return roomRef(code).child("players/" + playerId).remove();
    },

    closeRoom: function (code) {
      return roomRef(code).remove();
    },

    setPlayerTeam: function (code, playerId, team) {
      return roomRef(code).child("players/" + playerId + "/team").set(String(team || ""));
    },

    openBuzz: function (code, buzzId, payload) {
      var buzz = Object.assign({
        id: String(buzzId || Date.now()),
        open: true,
        winnerId: null,
        winnerName: null,
        winnerTeam: null,
        ts: 0
      }, payload || {});
      return roomRef(code).update({
        phase: "BUZZ",
        buzz: buzz,
        updatedAt: Date.now(),
        timerEndsAt: 0
      });
    },

    lockBuzz: function (code) {
      return roomRef(code).child("buzz/open").set(false);
    },

    buzz: function (code, playerId) {
      var ref = roomRef(code).child("buzz");
      return ref.transaction(function (cur) {
        if (!cur || cur.open !== true || cur.winnerId) return;
        cur.winnerId = playerId;
        cur.ts = Date.now();
        return cur;
      }).then(function (result) {
        var val = result.snapshot && result.snapshot.val();
        return { won: !!(result.committed && val && val.winnerId === playerId), buzz: val };
      });
    },

    setBuzzWinner: function (code, playerId) {
      return roomRef(code).child("buzz").update({
        open: false,
        winnerId: playerId || null,
        ts: Date.now()
      });
    },

    clearAnswer: function (code) {
      return roomRef(code).update({
        answer: null,
        wager: null,
        fjAnswers: null,
        updatedAt: Date.now()
      });
    },

    openAnswer: function (code, payload) {
      var update = Object.assign({
        phase: "BUZZ_ANSWER",
        answer: null,
        updatedAt: Date.now()
      }, payload || {});
      return roomRef(code).update(update);
    },

    submitBuzzAnswer: function (code, playerId, text, extra) {
      var clean = String(text || "").trim().slice(0, 120);
      if (!clean) return Promise.reject(new Error("Type an answer first."));
      var ref = roomRef(code);
      return ref.once("value").then(function (snap) {
        var room = snap.val();
        if (!room) throw new Error("Room closed.");
        var phase = room.phase;
        if (phase !== "BUZZ_ANSWER" && phase !== "DD_ANSWER" && phase !== "FJ_ANSWER") {
          throw new Error("Answers are locked.");
        }
        if ((phase === "BUZZ_ANSWER" || phase === "DD_ANSWER") && (!room.buzz || room.buzz.winnerId !== playerId)) {
          throw new Error("Only the player who buzzed can answer.");
        }
        var payload = { player: playerId, text: clean, ts: Date.now() };
        if (extra && extra.wager != null && extra.wager !== "") payload.wager = Number(extra.wager);
        if (phase === "FJ_ANSWER") {
          if (room.fjAnswers && room.fjAnswers[playerId]) throw new Error("Answer already sent.");
          return ref.child("fjAnswers/" + playerId).set(payload);
        }
        if (room.answer && room.answer.ts) throw new Error("Answer already sent.");
        return ref.child("answer").set(payload);
      });
    },

    submitWager: function (code, playerId, wager) {
      var n = Number(wager);
      if (!Number.isFinite(n)) return Promise.reject(new Error("Enter a whole-dollar wager."));
      var ref = roomRef(code);
      return ref.once("value").then(function (snap) {
        var room = snap.val();
        if (!room) throw new Error("Room closed.");
        if (room.phase !== "DD_WAGER" && room.phase !== "FJ_WAGER") throw new Error("Wagers are locked.");
        var payload = { player: playerId, wager: Math.round(n), ts: Date.now() };
        if (room.phase === "FJ_WAGER") return ref.child("fjWagers/" + playerId).set(payload);
        if (!room.buzz || room.buzz.winnerId !== playerId) throw new Error("Only the Daily Double player can wager.");
        return ref.child("wager").set(payload);
      });
    }
  };

  global.Room = Room;
})(window);