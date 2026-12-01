/* PS4 Store: lists apps from catalog.json sources and installs them with webOS's own services.
 *
 * catalog.json:
 *   { "name": "My apps", "apps": [ { "id", "title", "version", "description", "category",
 *       "author", "icon": "url", "ipk": "url", "size": bytes } ] }
 * Relative "icon" and "ipk" addresses are read from the catalog's own location.
 */
(function () {
  'use strict';
  var AM = 'luna://com.webos.service.applicationmanager/';
  var AIS = 'luna://com.webos.appInstallService/';
  var DL = 'luna://com.webos.service.downloadmanager/';
  var DL_DIR = '/media/internal/downloads';
  var BUILTIN = 'catalog.json';
  var HOMEBREW = 'https://repo.webosbrew.org/api/apps.json';
  var SOURCES_KEY = 'ps4store.sources';
  /* Homebrew Channel apps that only make sense on an LG TV (they patch LG's own system). */
  var HOMEBREW_SKIP = ['org.webosbrew.hbchannel', 'org.webosbrew.safeupdate', 'com.pirate.refresh',
    'com.open.hidden.menu', 'ui30'];

  var catalogApps = [];        // merged apps from every source
  var sourceInfo = {};         // url -> {name, count, error}
  var installed = {};          // id -> app info from webOS
  var busy = {};               // id -> true while installing or removing
  var category = 'All';
  var current = null;          // app shown in the detail sheet

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* ---------- sources ---------- */
  function userSources() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(SOURCES_KEY)); } catch (e) {}
    return Array.isArray(saved) ? saved : [HOMEBREW];     // first start: Homebrew Channel is on
  }
  function saveSources(list) { try { localStorage.setItem(SOURCES_KEY, JSON.stringify(list)); } catch (e) {} }
  function allSources() { return [BUILTIN].concat(userSources()); }

  function absolute(url, base) { try { return new URL(url, base).href; } catch (e) { return url; } }

  function getJSON(url) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('GET', url + (url.indexOf('file:') === 0 ? '' : (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now()));
      x.timeout = 15000;
      x.onload = function () {
        if (x.status && (x.status < 200 || x.status >= 300)) return reject(new Error('HTTP ' + x.status));
        try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(new Error('not a valid catalog')); }
      };
      x.onerror = function () { reject(new Error('could not reach it')); };
      x.ontimeout = function () { reject(new Error('timed out')); };
      x.send();
    });
  }

  /* The webOS Homebrew Channel catalog (repo.webosbrew.org) in this store's format. Native apps
   * are built for LG's ARM chips and root apps patch LG's system, so only plain web apps are kept. */
  function fromHomebrew(cat) {
    var apps = [];
    cat.packages.forEach(function (p) {
      var m = p.manifest || {};
      if (m.type !== 'web' || m.rootRequired === true || !m.ipkUrl || /_arm/i.test(m.ipkUrl)) return;
      if (HOMEBREW_SKIP.indexOf(p.id) >= 0) return;
      var owner = (m.sourceUrl || '').match(/github\.com\/([^/]+)/);
      apps.push({
        id: p.id, title: p.title || m.title, version: m.version,
        description: p.shortDescription || m.appDescription || '', category: 'Homebrew',
        author: owner ? owner[1] : '', icon: p.iconUri || m.iconUri, ipk: m.ipkUrl,
        size: m.ipkSize, sha256: m.ipkHash && m.ipkHash.sha256, sourceUrl: m.sourceUrl
      });
    });
    return { name: 'webOS Homebrew Channel', apps: apps };
  }

  function loadCatalogs() {
    var byId = {};
    return Promise.all(allSources().map(function (src) {
      var url = absolute(src, location.href);
      return getJSON(url).then(function (cat) {
        if (Array.isArray(cat.packages)) cat = fromHomebrew(cat);
        var apps = Array.isArray(cat.apps) ? cat.apps : [];
        sourceInfo[src] = { name: cat.name || src, count: apps.length };
        apps.forEach(function (a) {
          if (!a || !a.id || !a.ipk || !a.version) return;
          var app = Object.assign({}, a, {
            icon: a.icon ? absolute(a.icon, url) : 'icon.png',
            ipk: absolute(a.ipk, url),
            source: cat.name || src
          });
          if (!byId[a.id] || newer(app.version, byId[a.id].version)) byId[a.id] = app;
        });
      }).catch(function (e) { sourceInfo[src] = { name: src, error: e.message }; });
    })).then(function () {
      catalogApps = Object.keys(byId).map(function (k) { return byId[k]; })
        .sort(function (a, b) { return a.title.localeCompare(b.title); });
    });
  }

  /* ---------- installed apps ---------- */
  function loadInstalled() {
    return Luna.once(AM + 'listApps', {}).then(function (r) {
      installed = {};
      (r.apps || []).forEach(function (a) { installed[a.id] = a; });
    }).catch(function () {});
  }

  function newer(a, b) {
    var x = String(a).split('.'), y = String(b).split('.');
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var p = parseInt(x[i] || 0, 10), q = parseInt(y[i] || 0, 10);
      if (p !== q) return p > q;
    }
    return false;
  }
  function removable(info) { return !!info && /^\/media\//.test(info.folderPath || ''); }
  function stateOf(app) {
    var have = installed[app.id];
    if (!have) return 'new';
    return newer(app.version, have.version) ? 'update' : 'installed';
  }

  /* ---------- views ---------- */
  function renderCategories() {
    var cats = ['All'];
    catalogApps.forEach(function (a) { var c = a.category || 'Other'; if (cats.indexOf(c) < 0) cats.push(c); });
    var box = $('cats'); box.innerHTML = '';
    cats.forEach(function (c) {
      var b = el('button', 'chip' + (c === category ? ' active' : ''), c);
      b.onclick = function () { category = c; renderCategories(); renderGrid(); };
      box.appendChild(b);
    });
  }

  function badge(app) {
    var s = stateOf(app);
    if (s === 'installed') return el('span', 'badge ok', 'Installed');
    if (s === 'update') return el('span', 'badge update', 'Update');
    return null;
  }

  function renderGrid() {
    var q = $('search').value.trim().toLowerCase();
    var grid = $('grid'); grid.innerHTML = '';
    var shown = catalogApps.filter(function (a) {
      if (category !== 'All' && (a.category || 'Other') !== category) return false;
      return !q || (a.title + ' ' + (a.description || '') + ' ' + (a.author || '')).toLowerCase().indexOf(q) >= 0;
    });
    shown.forEach(function (a) {
      var card = el('button', 'card');
      var img = el('img'); img.src = a.icon; img.onerror = function () { img.src = 'icon.png'; };
      var body = el('div');
      var h = el('h3', null, a.title);
      var meta = el('div', 'meta', (a.category || 'Other') + ' · v' + a.version);
      var b = badge(a); if (b) meta.appendChild(b);
      body.appendChild(h); body.appendChild(meta); body.appendChild(el('p', null, a.description || ''));
      card.appendChild(img); card.appendChild(body);
      card.onclick = function () { openDetail(a); };
      grid.appendChild(card);
    });
    $('empty').classList.toggle('hidden', shown.length > 0);
    if (!catalogApps.length) $('empty').textContent = 'No apps yet. Check your sources.';
  }

  function renderInstalled() {
    var box = $('installed-list'); box.innerHTML = '';
    var ids = Object.keys(installed).filter(function (id) { return removable(installed[id]); });
    if (!ids.length) { box.appendChild(el('p', 'note', 'Apps you install from the store appear here.')); return; }
    ids.sort().forEach(function (id) {
      var info = installed[id];
      var fromStore = catalogApps.filter(function (a) { return a.id === id; })[0];
      var row = el('div', 'row');
      var img = el('img'); img.src = fromStore ? fromStore.icon : 'file://' + info.folderPath + '/' + (info.icon || 'icon.png');
      img.onerror = function () { img.src = 'icon.png'; };
      var mid = el('div', 'grow');
      mid.appendChild(el('h3', null, info.title || id));
      mid.appendChild(el('div', 'meta', 'v' + info.version + (fromStore && newer(fromStore.version, info.version) ? ' · update to v' + fromStore.version + ' available' : '')));
      row.appendChild(img); row.appendChild(mid);
      if (fromStore && newer(fromStore.version, info.version)) row.appendChild(button('Update', 'primary', function () { install(fromStore); }));
      row.appendChild(button('Open', '', function () { launch(id); }));
      row.appendChild(button('Remove', 'danger', function () { remove(id, info.title || id); }));
      box.appendChild(row);
    });
  }

  function renderSources() {
    var box = $('source-list'); box.innerHTML = '';
    allSources().forEach(function (src) {
      var info = sourceInfo[src] || {};
      var row = el('div', 'row');
      var mid = el('div', 'grow');
      mid.appendChild(el('h3', null, src === BUILTIN ? 'Built-in' : (info.name || src)));
      mid.appendChild(el('div', 'meta', (src === BUILTIN ? 'Included with the store' : src) + ' · ' +
        (info.error ? 'Error: ' + info.error : (info.count || 0) + ' apps')));
      row.appendChild(mid);
      if (src !== BUILTIN) row.appendChild(button('Remove', 'danger', function () {
        saveSources(userSources().filter(function (s) { return s !== src; })); refresh();
      }));
      box.appendChild(row);
    });
  }

  function button(text, cls, onClick) { var b = el('button', 'btn ' + cls, text); b.onclick = onClick; return b; }

  function renderAll() { renderCategories(); renderGrid(); renderInstalled(); renderSources(); if (current) renderDetail(); }

  /* ---------- detail sheet ---------- */
  function openDetail(app) { current = app; $('detail').classList.remove('hidden'); setStatus(''); progress(null); renderDetail(); focusFirst($('d-actions')); }
  function closeDetail() { current = null; $('detail').classList.add('hidden'); }

  function renderDetail() {
    var a = current;
    $('d-icon').src = a.icon; $('d-icon').onerror = function () { this.src = 'icon.png'; };
    $('d-title').textContent = a.title;
    var have = installed[a.id];
    $('d-meta').textContent = [a.author, a.category, 'v' + a.version, a.size ? Math.max(1, Math.round(a.size / 1024)) + ' KB' : null,
      have ? 'installed v' + have.version : null].filter(Boolean).join(' · ');
    $('d-desc').textContent = a.description || '';
    $('d-source').textContent = 'From ' + (a.source === 'PS4 Store' ? 'the built-in catalog' : a.source) +
      (a.sourceUrl ? ' · Source code: ' + a.sourceUrl.replace(/^https?:\/\//, '') : '');
    var box = $('d-actions'); box.innerHTML = '';
    var s = stateOf(a);
    if (busy[a.id]) { box.appendChild(button('Working…', '', function () {})).disabled = true; return; }
    if (s === 'new') box.appendChild(button('Install', 'primary', function () { install(a); }));
    if (s === 'update') box.appendChild(button('Update', 'primary', function () { install(a); }));
    if (s !== 'new') box.appendChild(button('Open', s === 'installed' ? 'primary' : '', function () { launch(a.id); }));
    if (s !== 'new' && removable(have)) box.appendChild(button('Remove', 'danger', function () { remove(a.id, a.title); }));
  }

  function setStatus(t, bad) { var s = $('d-status'); s.textContent = t; s.style.color = bad ? 'var(--bad)' : ''; }
  function progress(p) {
    var bar = $('d-progress');
    if (p == null) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden'); bar.firstElementChild.style.width = Math.round(p * 100) + '%';
  }
  function report(app, text, p, bad) { if (current && current.id === app.id) { setStatus(text, bad); progress(p); } }

  /* ---------- actions ---------- */
  function install(app) {
    if (busy[app.id]) return;
    busy[app.id] = true; renderAll();
    var done = function (err) {
      delete busy[app.id];
      if (err) { report(app, 'Could not install: ' + err, null, true); toast('Could not install ' + app.title); }
      else { report(app, 'Installed.', null); toast(app.title + ' is installed'); }
      loadInstalled().then(renderAll);
    };
    if (/^file:\/\//.test(app.ipk)) { installFile(app, decodeURIComponent(app.ipk.replace(/^file:\/\//, '')), null, done); return; }

    report(app, 'Downloading…', 0);
    var finished = false;
    Luna.call(DL + 'download', { target: app.ipk, targetDir: DL_DIR, targetFilename: app.id + '.ipk', subscribe: true }, function (r) {
      if (finished) return;
      if (r.returnValue === false) { finished = true; return done(r.errorText || 'download failed'); }
      if (r.amountTotal > 0) report(app, 'Downloading…', 0.8 * r.amountReceived / r.amountTotal);
      if (r.completed) {
        finished = true;
        if (r.interrupted || (r.completionStatusCode && r.completionStatusCode !== 200 && r.completionStatusCode !== 0))
          return done('download failed (' + (r.completionStatusCode || 'interrupted') + ')');
        if (!app.sha256) return installFile(app, r.target, r.ticket, done);
        report(app, 'Checking the download…', 0.82);
        sha256(r.target).then(function (hash) {
          if (hash && hash !== app.sha256.toLowerCase()) { cleanup(r.ticket); return done('the download is damaged (checksum does not match)'); }
          installFile(app, r.target, r.ticket, done);
        });
      }
    }, true);
  }

  function installFile(app, path, ticket, done) {
    report(app, 'Installing…', 0.85);
    var finished = false;
    var sub = Luna.call(AIS + 'install', { id: app.id, ipkUrl: path, subscribe: true }, function (r) {
      if (finished) return;
      var st = (r.details && r.details.state) || '';
      if (r.returnValue === false || /fail|error/i.test(st)) {
        finished = true; sub.cancel(); cleanup(ticket);
        return done(r.errorText || (r.details && r.details.reason) || st || 'install failed');
      }
      if (r.details && r.details.progress) report(app, 'Installing…', 0.85 + 0.15 * r.details.progress / 100);
      if (st === 'installed') { finished = true; sub.cancel(); cleanup(ticket); done(null); }
    }, true);
  }

  /* SHA-256 of a downloaded file, or null when this browser cannot read or hash it. */
  function sha256(path) {
    return new Promise(function (resolve) {
      if (!window.crypto || !crypto.subtle) return resolve(null);
      var x = new XMLHttpRequest();
      x.open('GET', 'file://' + path); x.responseType = 'arraybuffer';
      x.onload = function () {
        if (!x.response) return resolve(null);
        crypto.subtle.digest('SHA-256', x.response).then(function (buf) {
          resolve(Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''));
        }, function () { resolve(null); });
      };
      x.onerror = function () { resolve(null); };
      x.send();
    });
  }

  function cleanup(ticket) { if (ticket != null) Luna.call(DL + 'deleteDownloadedFile', { ticket: ticket }); }

  function remove(id, title) {
    if (busy[id]) return;
    busy[id] = true; renderAll();
    var finished = false;
    var end = function (err) {
      if (finished) return; finished = true; delete busy[id];
      toast(err ? 'Could not remove ' + title : title + ' was removed');
      loadInstalled().then(renderAll);
    };
    var sub = Luna.call(AIS + 'remove', { id: id, subscribe: true }, function (r) {
      var st = (r.details && r.details.state) || '';
      if (r.returnValue === false || /fail|error/i.test(st)) { sub.cancel(); return end(r.errorText || st); }
      if (st === 'removed' || r.subscribed === false) { sub.cancel(); end(null); }
    }, true);
    setTimeout(function () { sub.cancel(); end(null); }, 20000);
  }

  function launch(id) {
    Luna.once(AM + 'launch', { id: id, params: { displayAffinity: 0 } }).catch(function (e) { toast('Could not open: ' + (e.errorText || id)); });
  }

  var toastTimer;
  function toast(t) {
    var e = $('toast'); e.textContent = t; e.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { e.classList.add('hidden'); }, 3500);
  }

  /* ---------- navigation with arrows, OK and Back ---------- */
  function focusables() {
    var root = $('detail').classList.contains('hidden') ? document : $('detail');
    return Array.prototype.filter.call(root.querySelectorAll('button, input'), function (e) {
      return e.offsetParent !== null && !e.disabled;
    });
  }
  function focusFirst(box) { var f = (box || document).querySelector('button:not([disabled]), input'); if (f) f.focus(); }
  function move(dir) {
    var list = focusables(), cur = document.activeElement;
    if (list.indexOf(cur) < 0) { if (list[0]) list[0].focus(); return; }
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = null, bestScore = 1e9;
    list.forEach(function (e) {
      if (e === cur) return;
      var b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      var main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      var side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (main <= 1) return;
      var score = main + side * 2;
      if (score < bestScore) { bestScore = score; best = e; }
    });
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
  }
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode, typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (k === 461 || k === 27 || (k === 8 && !typing)) {        // Back, Escape, Backspace
      e.preventDefault();
      if (!$('detail').classList.contains('hidden')) closeDetail(); else window.close();
      return;
    }
    var dir = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' }[k];
    if (dir && !(typing && (dir === 'left' || dir === 'right'))) { e.preventDefault(); move(dir); }
  });

  /* ---------- start ---------- */
  function refresh() { return Promise.all([loadCatalogs(), loadInstalled()]).then(renderAll); }

  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
    t.onclick = function () {
      Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (x) { x.classList.toggle('active', x === t); });
      Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) { v.classList.toggle('active', v.id === t.dataset.view); });
      if (t.dataset.view !== 'discover') refresh();
    };
  });
  $('search').oninput = renderGrid;
  $('close').onclick = function () { window.close(); };
  $('detail-close').onclick = closeDetail;
  $('detail').onclick = function (e) { if (e.target === $('detail')) closeDetail(); };
  $('add-source').onclick = function () {
    var u = $('source-url').value.trim();
    if (!/^https?:\/\/.+/.test(u)) { toast('Enter an address starting with http:// or https://'); return; }
    var list = userSources(); if (list.indexOf(u) < 0) list.push(u);
    saveSources(list); $('source-url').value = ''; refresh().then(function () { toast('Source added'); });
  };
  document.addEventListener('webOSRelaunch', function () { refresh(); });

  refresh().then(function () { focusFirst($('grid')); });
})();
