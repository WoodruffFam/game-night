/* Shared host timer for Quip Clash, Fib Finder, and Draw & Guess. */
(function (global) {
  'use strict';

  var KEY = 'wgn_phone_pace';
  var pendingContinue = null;

  function pace() {
    try {
      var v = localStorage.getItem(KEY);
      if (v === 'normal' || v === 'long' || v === 'none') return v;
    } catch (e) {}
    return 'normal';
  }

  function setPace(value) {
    var v = value === 'long' || value === 'none' ? value : 'normal';
    try { localStorage.setItem(KEY, v); } catch (e) {}
    return v;
  }

  function ms(baseSeconds) {
    var p = pace();
    if (p === 'none') return 0;
    var sec = Number(baseSeconds) || 0;
    if (p === 'long') sec *= 2;
    return sec * 1000;
  }

  function endsAt(baseSeconds) {
    var wait = ms(baseSeconds);
    return wait ? Date.now() + wait : 0;
  }

  function mount(anchor) {
    if (!anchor || document.getElementById('phone-pace-select')) return;
    var wrap = document.createElement('label');
    wrap.style.cssText = 'display:block;margin:12px 0;font-weight:800;';
    wrap.innerHTML = 'Round timers: <select id="phone-pace-select" style="margin-left:6px;padding:6px 8px;border-radius:8px;font-weight:800;">' +
      '<option value="normal">Normal</option><option value="long">Long (2x)</option><option value="none">No limit</option></select>';
    anchor.appendChild(wrap);
    var sel = document.getElementById('phone-pace-select');
    sel.value = pace();
    sel.addEventListener('change', function () { setPace(sel.value); });
  }

  function ensurePanel() {
    if (document.getElementById('phone-host-panel')) return;
    var box = document.createElement('div');
    box.id = 'phone-host-panel';
    box.style.cssText = 'display:none;position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:74;width:min(760px,94vw);background:#071828;color:#fff;border:3px solid #ffc20e;border-radius:18px;padding:14px 16px;text-align:center;box-shadow:0 16px 36px rgba(0,0,0,.45);';
    box.innerHTML =
      '<div data-phone-status style="font-weight:900;font-size:1.15rem;margin-bottom:8px;"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:8px;">' +
        '<select data-phone-player style="padding:8px;border-radius:8px;font-weight:800;"></select>' +
        '<input data-phone-text type="text" maxlength="120" placeholder="Type what they said" style="flex:1 1 200px;padding:8px 10px;border-radius:8px;border:2px solid #ffc20e;background:#041526;color:#fff;font-weight:800;">' +
        '<button type="button" data-phone-send style="padding:8px 12px;border:0;border-radius:8px;font-weight:900;background:#ffc20e;color:#17212b;cursor:pointer;">Enter for player</button>' +
      '</div>' +
      '<button type="button" data-phone-continue style="padding:12px 18px;border:0;border-radius:12px;font-weight:900;background:#10b981;color:#042016;cursor:pointer;">Everyone\'s done / Continue</button>';
    document.body.appendChild(box);
    box.querySelector('[data-phone-text]').addEventListener('keydown', function (e) { e.stopPropagation(); });
    box.querySelector('[data-phone-continue]').addEventListener('click', function () {
      var fn = pendingContinue;
      hide();
      if (fn) fn();
    });
    box.querySelector('[data-phone-send]').addEventListener('click', function () {
      var sel = box.querySelector('[data-phone-player]');
      var input = box.querySelector('[data-phone-text]');
      var text = input.value.trim();
      if (!sel.value || !text || typeof Room === 'undefined') return;
      Room.submitAnswer(box.dataset.code, box.dataset.round, sel.value, text).then(function () {
        input.value = '';
      }).catch(function (err) { alert(err.message || 'Could not save that answer.'); });
    });
  }

  function show(opts) {
    ensurePanel();
    opts = opts || {};
    pendingContinue = opts.onContinue || null;
    var box = document.getElementById('phone-host-panel');
    box.dataset.code = opts.code || '';
    box.dataset.round = opts.roundKey || '';
    box.querySelector('[data-phone-status]').textContent = opts.status || 'Host can enter a spoken answer, or continue when everyone is done.';
    var sel = box.querySelector('[data-phone-player]');
    var players = opts.players || [];
    sel.innerHTML = players.map(function (p) {
      return '<option value="' + String(p.id).replace(/"/g, '') + '">' + String(p.name || 'Player').replace(/[&<>]/g, '') + '</option>';
    }).join('');
    var typing = opts.typing !== false && players.length;
    sel.style.display = typing ? '' : 'none';
    box.querySelector('[data-phone-text]').style.display = typing ? '' : 'none';
    box.querySelector('[data-phone-send]').style.display = typing ? '' : 'none';
    box.style.display = 'block';
  }

  function timeUp(opts) {
    opts = opts || {};
    opts.status = "Time's up";
    show(opts);
  }

  function hide() {
    pendingContinue = null;
    var box = document.getElementById('phone-host-panel');
    if (box) box.style.display = 'none';
  }

  global.PhoneRound = { pace: pace, setPace: setPace, ms: ms, endsAt: endsAt, mount: mount, show: show, timeUp: timeUp, hide: hide };
})(window);
