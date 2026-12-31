/* Back to Menu helpers and single-file offline downloads. */
(function () {
  'use strict';

  if (window.__wgnMenuBoot) return;
  window.__wgnMenuBoot = true;

  var LIVE_HOME = 'https://woodrufffam.github.io/game-night/index.html';
  var unloadGuards = [];
  var nativeAdd = window.addEventListener.bind(window);

  window.addEventListener = function (type, fn, opts) {
    if (type === 'beforeunload' && typeof fn === 'function') unloadGuards.push(fn);
    return nativeAdd(type, fn, opts);
  };

  function isOffline() {
    return window.WGN_OFFLINE === true || location.protocol === 'file:';
  }

  function applyOfflineMode() {
    if (!isOffline()) return;
    window.WGN_OFFLINE = true;
    document.querySelectorAll('[data-online-only]').forEach(function (el) { el.style.display = 'none'; });
    document.querySelectorAll('a[href="index.html"]').forEach(function (a) { a.href = LIVE_HOME; });
    if (typeof JudgeQR === 'undefined') {
      window.JudgeQR = { svg: function () { return ''; } };
    }
  }

  function stripOnline(html) {
    return html
      .replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+"><\/script>\s*/g, '')
      .replace(/<script src="room\.js"><\/script>\s*/g, '')
      .replace(/<script src="judge-qr\.js"><\/script>\s*/g, '')
      .replace(/<script src="buzzer-host\.js"><\/script>\s*/g, '');
  }

  function downloadOffline(filename) {
    var page = location.href.split('#')[0].split('?')[0];
    return fetch(page).then(function (res) { return res.text(); }).then(function (html) {
      return fetch('menu-offline.js').then(function (res) { return res.text(); }).then(function (helper) {
        html = stripOnline(html);
        var close = '<' + '/script>';
        html = html.replace('<script src="menu-offline.js">' + close, '<script>' + helper + close);
        html = html.replace(/<head([^>]*)>/i, '<head$1><script>window.WGN_OFFLINE=true;<\/script>');
        html = html.replace(/href="index\.html"/g, 'href="' + LIVE_HOME + '"');
        var blob = new Blob([html], { type: 'text/html' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename || 'game-offline.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      });
    });
  }

  function injectMenuStyle() {
    if (document.getElementById('wgn-menu-style')) return;
    var style = document.createElement('style');
    style.id = 'wgn-menu-style';
    style.textContent =
      'a[data-wgn-back],a[data-wgn-back]:link,a[data-wgn-back]:visited,a[data-wgn-back]:hover,a[data-wgn-back]:active,a[data-wgn-back]:focus,a[data-wgn-back]:focus-visible{' +
      'display:inline-flex!important;align-items:center!important;justify-content:center!important;' +
      'min-height:44px!important;min-width:44px!important;padding:10px 16px!important;margin:0!important;' +
      'border-radius:999px!important;border:2px solid #ffc20e!important;background:#072033!important;' +
      'color:#ffffff!important;font-weight:800!important;font-size:0.95rem!important;line-height:1.1!important;' +
      'text-decoration:none!important;box-shadow:0 2px 0 #041018!important;cursor:pointer!important;' +
      'white-space:nowrap!important;flex:0 0 auto!important;}' +
      'a[data-wgn-back]:hover,a[data-wgn-back]:focus-visible{background:#0d3a52!important;border-color:#ffe08a!important;color:#ffffff!important;}' +
      'a[data-wgn-back]:focus-visible{outline:3px solid #ffc20e!important;outline-offset:2px!important;}' +
      '@media (max-width:700px){header{flex-wrap:wrap!important;}a[data-wgn-back]{align-self:flex-start!important;}}' +
      '#wgn-leave-modal{position:fixed;inset:0;z-index:200;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(2,10,18,.72);}' +
      '#wgn-leave-modal.open{display:flex;}' +
      '#wgn-leave-card{width:min(420px,100%);background:#072238;color:#fff;border:2px solid #ffc20e;border-radius:18px;padding:22px;text-align:center;box-shadow:0 18px 40px rgba(0,0,0,.45);}' +
      '#wgn-leave-card h2{margin:0 0 8px;font-size:1.25rem;color:#ffc20e;}' +
      '#wgn-leave-card p{margin:0 0 16px;font-weight:700;}' +
      '#wgn-leave-card .wgn-leave-actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;}' +
      '#wgn-leave-card button{min-height:44px;padding:10px 18px;border-radius:999px;font-weight:800;cursor:pointer;}' +
      '#wgn-leave-go{border:0;background:#ffc20e;color:#17212b;}' +
      '#wgn-leave-stay{border:1px solid rgba(255,255,255,.35);background:#173f55;color:#fff;}';
    document.head.appendChild(style);
  }

  function gameHasProgress() {
    var prompted = false;
    var fake = {
      preventDefault: function () { prompted = true; },
      returnValue: ''
    };
    unloadGuards.forEach(function (fn) {
      try { fn.call(window, fake); } catch (err) {}
    });
    return prompted;
  }

  function leaveToMenu(href) {
    window.WGN_LEAVING = true;
    try {
      if (window.BuzzerHost && BuzzerHost.isOn()) BuzzerHost.close();
    } catch (err) {}
    location.href = href;
  }

  function ensureLeaveModal() {
    if (document.getElementById('wgn-leave-modal')) return;
    var modal = document.createElement('div');
    modal.id = 'wgn-leave-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML =
      '<div id="wgn-leave-card">' +
        '<h2>Leave this game?</h2>' +
        '<p>Scores will be lost.</p>' +
        '<div class="wgn-leave-actions">' +
          '<button type="button" id="wgn-leave-go">Leave</button>' +
          '<button type="button" id="wgn-leave-stay">Stay</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    document.getElementById('wgn-leave-stay').addEventListener('click', function () {
      modal.classList.remove('open');
    });
    modal.addEventListener('click', function (e) {
      if (e.target === modal) modal.classList.remove('open');
    });
  }

  function askThenLeave(href) {
    ensureLeaveModal();
    var modal = document.getElementById('wgn-leave-modal');
    modal.classList.add('open');
    var go = document.getElementById('wgn-leave-go');
    go.onclick = function () {
      modal.classList.remove('open');
      leaveToMenu(href);
    };
  }

  function keepMenuReachable() {
    var link = document.querySelector('a[data-wgn-back]');
    if (!link) return;
    var node = link.parentElement;
    var hidden = false;
    while (node && node !== document.body) {
      var cs = window.getComputedStyle(node);
      if (cs.display === 'none' || cs.visibility === 'hidden') { hidden = true; break; }
      node = node.parentElement;
    }
    if (!hidden) return;
    var bar = document.querySelector('header .top-actions, .topbar .top-actions, header, .topbar');
    if (bar && !bar.contains(link)) bar.appendChild(link);
  }

  function bindLeaveLink(link) {
    if (isOffline()) link.href = LIVE_HOME;
    if (!link.dataset.wgnBound) {
      link.dataset.wgnBound = '1';
      link.addEventListener('click', function (e) {
        e.preventDefault();
        var href = link.href;
        if (gameHasProgress()) askThenLeave(href);
        else leaveToMenu(href);
      });
    }
  }

  function decorateMenuLink(menu) {
    menu.setAttribute('data-wgn-back', '1');
    menu.classList.add('wgn-menu-btn');
    if (menu.hasAttribute('onclick')) menu.removeAttribute('onclick');
    menu.textContent = '← Back to Menu';
    menu.style.removeProperty('color');
    bindLeaveLink(menu);
  }

  function mountButtons() {
    applyOfflineMode();
    injectMenuStyle();
    var links = Array.from(document.querySelectorAll('a')).filter(function (el) {
      return /Back to Menu/.test(el.textContent || '') || el.getAttribute('data-wgn-back') === '1';
    });
    links.forEach(decorateMenuLink);
    document.querySelectorAll('a[data-wgn-exit]').forEach(bindLeaveLink);
    keepMenuReachable();
    if (!window.__wgnMenuWatch) {
      window.__wgnMenuWatch = new MutationObserver(function () { keepMenuReachable(); });
      window.__wgnMenuWatch.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class', 'style', 'hidden'] });
    }

    var host = document.querySelector('[data-wgn-menu]');
    if (!host || host.dataset.ready) return;
    host.dataset.ready = '1';
    var menuStyle = 'display:inline-flex;align-items:center;justify-content:center;margin:8px 6px;padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(7,30,54,.85);color:#fff;font-weight:800;text-decoration:none;cursor:pointer;';
    if (!links.length) {
      var menu = document.createElement('a');
      menu.href = isOffline() ? LIVE_HOME : 'index.html';
      menu.textContent = '← Back to Menu';
      decorateMenuLink(menu);
      host.appendChild(menu);
    }
    var offlineName = host.getAttribute('data-offline');
    if (offlineName && !isOffline()) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Download offline copy';
      btn.className = host.getAttribute('data-menu-class') || 'wgn-menu-btn';
      btn.style.cssText = menuStyle;
      btn.addEventListener('click', function () {
        btn.disabled = true;
        downloadOffline(offlineName).catch(function () {
          btn.disabled = false;
          alert('Could not build the offline copy. Stay online and try again.');
        }).then(function () { btn.disabled = false; });
      });
      host.appendChild(btn);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountButtons);
  else mountButtons();

  window.WGNDownloadOffline = downloadOffline;
})();
