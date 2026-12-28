/* Back to Menu helpers and single-file offline downloads. */
(function () {
  'use strict';

  var LIVE_HOME = 'https://woodrufffam.github.io/game-night/index.html';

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

  function mountButtons() {
    applyOfflineMode();
    var host = document.querySelector('[data-wgn-menu]');
    if (!host || host.dataset.ready) return;
    host.dataset.ready = '1';
    var menuStyle = 'display:inline-flex;align-items:center;justify-content:center;margin:8px 6px;padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(7,30,54,.85);color:#fff;font-weight:800;text-decoration:none;cursor:pointer;';
    var already = Array.from(document.querySelectorAll('a,button')).some(function (el) {
      return /Back to Menu/.test(el.textContent || '');
    });
    if (!already) {
      var menu = document.createElement('a');
      menu.href = isOffline() ? LIVE_HOME : 'index.html';
      menu.textContent = 'Back to Menu';
      menu.className = host.getAttribute('data-menu-class') || 'wgn-menu-btn';
      menu.style.cssText = menuStyle;
      menu.setAttribute('data-wgn-back', '1');
      menu.addEventListener('click', function () {
        if (window.BuzzerHost && BuzzerHost.isOn()) BuzzerHost.close();
      });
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
