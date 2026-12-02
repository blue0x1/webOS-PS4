/* PS4 home screen ("Obsidian").
 * Shows the installed apps as tiles; the large area at the top follows the selected tile.
 * Works with the cursor (point = select, click = open) and with arrow keys / Enter.
 * R1 and L1 (Page Down / Page Up) scroll a page. */
(function () {
  'use strict';
  var AM = 'luna://com.webos.service.applicationmanager/';

  // Apps not shown: system parts of the screen and the webOS test apps.
  function hidden(id) {
    return /^com\.webos\.app\.(home|statusbar|notification|volume)$/.test(id) || id === 'bareapp' ||
      /^com\.sample\./.test(id) || (/\.test\./.test(id) && id !== 'com.webos.app.test.youtube');
  }
  var NAMES = {
    'com.webos.app.test.youtube': 'YouTube', 'com.webos.app.mediagallery': 'Media Gallery',
    'com.webos.app.mediaviewer': 'Media Viewer', 'com.webos.app.camera': 'Camera',
    'com.gabrielecirulli.app2048.webos': '2048', 'com.biliwebos.app': 'Bilibili', 'com.ps4.store': 'Store'
  };
  var ABOUT = {
    'com.ps4.store': ['Store', 'Find and install apps from the PS4 Store and the webOS Homebrew Channel.'],
    'com.palm.app.settings': ['System', 'Network, Bluetooth, sound, display and everything else about this PS4.'],
    'com.webos.app.enactbrowser': ['Internet', 'Browse the web on the big screen.'],
    'com.webos.app.test.youtube': ['Video', 'Videos, music and live streams.'],
    'com.webos.app.videocall': ['Communication', 'Video calls with a USB camera.'],
    'com.webos.app.videoplayer': ['Media', 'Play videos from USB drives and your network.'],
    'com.webos.app.mediagallery': ['Media', 'Your photos, videos and music in one place.'],
    'com.webos.app.mediaviewer': ['Media', 'Open photos and videos from your drives.'],
    'com.webos.app.imageviewer': ['Media', 'View photos in full screen.'],
    'com.webos.app.camera': ['Camera', 'Take photos with a USB camera.'],
    'com.gabrielecirulli.app2048.webos': ['Game', 'Slide the tiles and join the numbers to reach 2048.'],
    'com.biliwebos.app': ['Video', 'Videos, anime and live streams from Bilibili.']
  };
  var COLORS = { 'com.ps4.store': '#4677ee', 'com.palm.app.settings': '#3552c9', 'com.webos.app.enactbrowser': '#b06a36',
    'com.webos.app.test.youtube': '#e8231d', 'com.webos.app.videocall': '#f07a14', 'com.webos.app.camera': '#4f7fe8',
    'com.webos.app.videoplayer': '#4f7fe8', 'com.gabrielecirulli.app2048.webos': '#e8875a', 'com.webos.app.mediagallery': '#8b72c9' };
  // Sharp vector icons for the built-in apps (their own icons are 80-130 px and look soft on a TV).
  var ICONS = { 'com.ps4.store': 'store', 'com.palm.app.settings': 'settings', 'com.webos.app.enactbrowser': 'browser',
    'com.webos.app.test.youtube': 'tube', 'com.webos.app.videocall': 'videocall', 'com.webos.app.camera': 'camera',
    'com.webos.app.videoplayer': 'video', 'com.webos.app.mediagallery': 'gallery', 'com.webos.app.mediaviewer': 'image',
    'com.webos.app.imageviewer': 'image' };
  var ORDER = ['com.ps4.store', 'com.webos.app.test.youtube', 'com.webos.app.enactbrowser', 'com.webos.app.mediagallery',
    'com.webos.app.videoplayer', 'com.palm.app.settings'];

  var $ = function (id) { return document.getElementById(id); };
  var apps = [], current = null, heroTimer = 0;

  /* ---------- services ---------- */
  function call(uri, params, cb) {
    var b = new PalmServiceBridge();
    b.onservicecallback = function (r) { var j; try { j = JSON.parse(r); } catch (e) { j = {}; } if (cb) cb(j); };
    b.call(uri, JSON.stringify(params || {}));
    return b;
  }
  var keep = [];   // live subscriptions must not be garbage collected

  /* ---------- launch history (most recent first) ---------- */
  function history() { try { return JSON.parse(localStorage.getItem('recent') || '[]'); } catch (e) { return []; } }
  function remember(id) {
    var h = history().filter(function (x) { return x !== id; });
    h.unshift(id);
    try { localStorage.setItem('recent', JSON.stringify(h.slice(0, 12))); } catch (e) {}
  }
  function launch(id) {
    remember(id);
    // Display 0: webOS also lists a second, invisible display and may otherwise open apps there.
    call(AM + 'launch', { id: id, params: { displayAffinity: 0 } }, function (j) {
      // An app that is already open counts as "in front" while home covers it, so webOS does not
      // raise it again and home stayed on top. Step aside once the launch is accepted.
      if (j.returnValue === false || id === 'com.webos.app.home') return;
      try { if (window.webOSSystem && webOSSystem.hide) webOSSystem.hide(); else if (window.PalmSystem && PalmSystem.hide) PalmSystem.hide(); } catch (e) {}
    });
  }

  /* ---------- colors ---------- */
  var colorCache = {};
  function colorOf(app, done) {
    if (COLORS[app.id]) return done(COLORS[app.id]);
    if (app.bgColor && app.bgColor !== '#000000') return done(app.bgColor);
    if (colorCache[app.id]) return done(colorCache[app.id]);
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = c.height = 32;
        var g = c.getContext('2d'); g.drawImage(img, 0, 0, 32, 32);
        var d = g.getImageData(0, 0, 32, 32).data, best = null, bestScore = -1, buckets = {};
        for (var i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 200) continue;
          var key = (d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5);
          buckets[key] = (buckets[key] || 0) + 1;
        }
        Object.keys(buckets).forEach(function (k) {
          var p = k.split(',').map(function (v) { return v * 32 + 16; });
          var mx = Math.max.apply(null, p), mn = Math.min.apply(null, p), sat = mx ? (mx - mn) / mx : 0;
          var light = (mx + mn) / 510, score = buckets[k] * (0.25 + sat) * (light > 0.15 && light < 0.85 ? 1 : 0.25);
          if (score > bestScore) { bestScore = score; best = p; }
        });
        colorCache[app.id] = best ? 'rgb(' + best.join(',') + ')' : '#4a5578';
      } catch (e) { colorCache[app.id] = '#4a5578'; }
      done(colorCache[app.id]);
    };
    img.onerror = function () { done('#4a5578'); };
    img.src = app.icon;
  }

  /* ---------- tiles ---------- */
  function tile(app) {
    var t = document.createElement('button');
    t.className = 'tile f';
    t.dataset.id = app.id;
    t.innerHTML = '<div class="face"><img></div><div class="name"></div>';
    t.querySelector('img').src = app.icon;
    t.querySelector('.name').textContent = app.title;
    colorOf(app, function (c) { t.style.setProperty('--c', c); });
    t.addEventListener('focus', function () { showHero(app); });
    t.addEventListener('click', function () { launch(app.id); });
    return t;
  }

  /* Tiles are kept and only moved, so coming back home does not reload every icon and color
     (that showed as flicker). A tile is made again only when its app's name or icon changes. */
  var tiles = {};
  function place(box, kind, list) {
    var want = list.map(function (app) {
      var k = kind + ':' + app.id, sig = app.title + '|' + app.icon, t = tiles[k];
      if (!t || t.sig !== sig) { t = tiles[k] = { el: tile(app), sig: sig }; }
      return t.el;
    });
    var same = box.children.length === want.length && want.every(function (el, i) { return box.children[i] === el; });
    if (same) return;
    var keepFocus = document.activeElement;
    want.forEach(function (el, i) { if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
    while (box.children.length > want.length) box.removeChild(box.lastChild);
    if (keepFocus && keepFocus !== document.activeElement && box.contains(keepFocus)) keepFocus.focus({ preventScroll: true });
  }

  function render() {
    var focusedId = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
    var inRecent = document.activeElement && document.activeElement.parentNode === $('recent');
    var byId = {}; apps.forEach(function (a) { byId[a.id] = a; });
    var recent = history().filter(function (id) { return byId[id]; });
    // Fill the first row with the most used apps, then the defaults.
    ORDER.concat(apps.map(function (a) { return a.id; })).forEach(function (id) {
      if (byId[id] && recent.indexOf(id) < 0) recent.push(id);
    });
    recent = recent.slice(0, 8);
    $('recent-title').textContent = history().length ? 'Recently used' : 'Your apps';

    var row = $('recent'), grid = $('all');
    place(row, 'r', recent.map(function (id) { return byId[id]; }));
    place(grid, 'a', apps.slice().sort(function (a, b) { return a.title.localeCompare(b.title); }));
    $('all-count').textContent = apps.length + ' installed';

    var again = focusedId && document.querySelector((inRecent ? '#recent' : '#all') + ' [data-id="' + focusedId + '"]');
    if (again) again.focus({ preventScroll: true });
    else if (!current && row.firstChild) { row.firstChild.focus({ preventScroll: true }); showHero(byId[recent[0]], true); }
  }

  function toApps(points) {
    return points.filter(function (l) { return !hidden(l.id); }).map(function (l) {
      return { id: l.id, title: NAMES[l.id] || l.title, icon: ICONS[l.id] ? 'icons/' + ICONS[l.id] + '.svg' : (l.largeIcon || l.icon), bgColor: l.bgColor,
        removable: l.removable, vendor: l.vendor, version: l.version };
    });
  }

  function loadApps() {
    keep.push(call(AM + 'listLaunchPoints', { subscribe: true }, function (j) {
      if (j.launchPoints) {
        apps = toApps(j.launchPoints);
        render();
      } else if (j.change) {
        call(AM + 'listLaunchPoints', {}, function (k) {
          if (!k.launchPoints) return;
          apps = toApps(k.launchPoints);
          render();
        });
      }
    }));
  }

  /* ---------- hero ---------- */
  // The top area follows the selected app. While the selection moves quickly it waits a moment,
  // then changes in place: the new logo fades in over the old one and the glow slides to the new
  // color, so nothing goes blank in between.
  var logos = [$('art-logo'), $('art-logo-2')], front = 0;
  function showHero(app, now) {
    if (!app) return;
    clearTimeout(heroTimer);
    if (current && current.id === app.id) return;
    var apply = function () {
      current = app;
      var about = ABOUT[app.id] || [app.removable ? 'Installed app' : 'App', 'From ' + (app.vendor || 'an unknown developer') + '.'];
      var h = history(), last = h.indexOf(app.id);
      $('h-eyebrow').textContent = last === 0 ? 'Continue where you left off' : last > 0 ? 'Recently used' : about[0];
      var ht = $('h-title'); ht.textContent = app.title;
      // Long names get smaller instead of being cut off.
      ht.style.fontSize = ''; for (var fs = 104; ht.scrollWidth > 1000 && fs > 60; fs -= 6) ht.style.fontSize = fs + 'px';
      $('h-desc').textContent = about[1];
      $('h-meta').innerHTML = '';
      [about[0], app.version ? 'Version ' + app.version : null, app.removable ? 'Installed by you' : 'Built in']
        .filter(Boolean).forEach(function (m, i) {
          var el = document.createElement(i === 0 ? 'b' : 'span'); el.textContent = m; $('h-meta').appendChild(el);
        });
      var t = $('h-title'); t.classList.remove('rise'); void t.offsetWidth; t.classList.add('rise');
      colorOf(app, function (c) { $('art').style.setProperty('--c', c); });
      var next = logos[1 - front], old = logos[front];
      next.onload = function () {
        // Vector icons stay sharp at any size; small bitmaps look soft when blown up,
        // so show those at most 1.5 times their own size.
        var size = /\.svg$/.test(next.src) ? 360 : Math.max(120, Math.min(360, (next.naturalWidth || 240) * 1.5));
        next.style.width = next.style.height = size + 'px';
        next.style.right = (450 - size / 2) + 'px'; next.style.top = (380 - size / 2) + 'px';
        next.classList.add('on'); old.classList.remove('on');
        front = 1 - front;
      };
      next.src = app.icon;
    };
    if (now) return apply();
    heroTimer = setTimeout(apply, 110);
  }
  $('h-open').addEventListener('click', function () { if (current) launch(current.id); });
  $('h-info').addEventListener('click', function () { if (current) openSheet(current); });

  /* ---------- details sheet ---------- */
  var sheetBack = null;
  function openSheet(app) {
    sheetBack = document.activeElement;
    $('s-icon').src = app.icon;
    $('s-title').textContent = app.title;
    $('s-sub').textContent = (ABOUT[app.id] || ['App'])[0];
    var rows = [['Developer', app.vendor || 'Unknown'], ['Version', app.version || '—'], ['App ID', app.id],
      ['Installed', app.removable ? 'By you' : 'Comes with the system']];
    $('s-list').innerHTML = '';
    rows.forEach(function (r) {
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = r[0]; dd.textContent = r[1]; $('s-list').appendChild(dt); $('s-list').appendChild(dd);
    });
    $('sheet').classList.remove('hidden');
    $('s-open').focus();
  }
  function closeSheet() {
    $('sheet').classList.add('hidden');
    if (sheetBack) sheetBack.focus();
  }
  $('s-open').addEventListener('click', function () { var a = current; closeSheet(); if (a) launch(a.id); });
  $('s-close').addEventListener('click', closeSheet);

  /* ---------- power (Turn off or Restart) ---------- */
  var powerBack = null;
  function openPower() {
    powerBack = document.activeElement;
    $('p-note').textContent = 'Open apps close first.';
    $('power-sheet').classList.remove('hidden');
    $('p-off').focus();
  }
  function closePower() {
    $('power-sheet').classList.add('hidden');
    if (powerBack) powerBack.focus();
  }
  function power(cmd) {
    // ps4-prefs runs it (systemctl poweroff / reboot).
    call('luna://com.palm.systemservice/setPreferences', { ps4Command: { cmd: cmd, arg: '', at: Date.now() } });
    $('p-note').textContent = cmd === 'poweroff' ? 'Turning off…' : 'Restarting…';
  }
  $('power').addEventListener('click', openPower);
  $('p-off').addEventListener('click', function () { power('poweroff'); });
  $('p-restart').addEventListener('click', function () { power('reboot'); });
  $('p-cancel').addEventListener('click', closePower);

  /* ---------- nav buttons ---------- */
  document.querySelectorAll('nav button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.launch) return launch(b.dataset.launch);
      if (b.dataset.go === 'apps') { var f = $('all').firstChild; if (f) f.focus(); }
      else { $('scroll').scrollTop = 0; var r = $('recent').firstChild; if (r) r.focus({ preventScroll: true }); }
    });
  });

  /* ---------- focus: pointer and arrow keys ---------- */
  function focusables() {
    var scope = !$('power-sheet').classList.contains('hidden') ? $('power-sheet') :
      $('sheet').classList.contains('hidden') ? document : $('sheet');
    return Array.prototype.filter.call(scope.querySelectorAll('.f'), function (el) { return el.offsetParent !== null; });
  }
  /* The page sliding under a resting cursor also sends mouse events: hover only takes the highlight
   * once the cursor itself has moved since the last key press. */
  var keyAt = null;
  document.addEventListener('keydown', function (e) { keyAt = keyAt || { x: lastX, y: lastY }; }, true);
  var lastX = -1, lastY = -1;
  document.addEventListener('mousemove', function (e) {
    lastX = e.clientX; lastY = e.clientY;
    if (keyAt && (Math.abs(e.clientX - keyAt.x) > 3 || Math.abs(e.clientY - keyAt.y) > 3)) keyAt = null;
  }, true);
  function pointerMoved() { return !keyAt; }
  document.addEventListener('mouseover', function (e) {
    var f = e.target.closest && e.target.closest('.f');
    if (f && pointerMoved() && f !== document.activeElement && focusables().indexOf(f) >= 0) {
      byPointer = true; f.focus({ preventScroll: true }); byPointer = false;
    }
  });

  function move(dir) {
    var cur = document.activeElement, list = focusables();
    if (!cur || list.indexOf(cur) < 0) { if (list[0]) list[0].focus(); return; }
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = null, bestD = 1e9;
    list.forEach(function (el) {
      if (el === cur) return;
      var b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      var dx = bx - ax, dy = by - ay, main, side;
      if (dir === 'left') { main = -dx; side = dy; } else if (dir === 'right') { main = dx; side = dy; }
      else if (dir === 'up') { main = -dy; side = dx; } else { main = dy; side = dx; }
      if (main <= 4) return;
      // Left and Right stay on the same line: at the end of a row they stop instead of jumping rows.
      if ((dir === 'left' || dir === 'right') && (b.bottom <= a.top + 4 || b.top >= a.bottom - 4)) return;
      var d = main + Math.abs(side) * (dir === 'up' || dir === 'down' ? 0.6 : 3);
      if (d < bestD) { bestD = d; best = el; }
    });
    if (best) best.focus();
  }

  /* A quick glide to a scroll position (faster than the browser's smooth scrolling). A new target
   * during a glide carries on from where it is, so holding a direction never falls behind. */
  function glide(el, prop, to, ms) {
    var max = prop === 'scrollTop' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
    to = Math.max(0, Math.min(max, Math.round(to)));
    if (el._glideTo === to) return;
    el._glideTo = to;
    var from = el[prop], start = performance.now(), dur = ms || 200;
    cancelAnimationFrame(el._glide);
    (function step(t) {
      var k = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - k, 3);
      el[prop] = from + (to - from) * e;
      if (k < 1) el._glide = requestAnimationFrame(step); else el._glideTo = null;
    })(start);
  }
  function target(el, prop) { return el._glideTo != null ? el._glideTo : el[prop]; }

  // Keep the selected tile in view: rows slide sideways, the page scrolls to the selected shelf.
  var byPointer = false;
  document.addEventListener('focusin', function (e) {
    var el = e.target;
    if (byPointer) return;
    if (el.parentNode === $('recent')) {
      var row = $('recent'), r = el.offsetLeft - row.offsetLeft, at = target(row, 'scrollLeft');
      if (r - at > row.clientWidth - 360) glide(row, 'scrollLeft', r - row.clientWidth + 360, 180);
      else if (r < at) glide(row, 'scrollLeft', r - 30, 180);
    }
    if (el.closest('#all')) {
      var sc = $('scroll'), at = target(sc, 'scrollTop'), top = el.getBoundingClientRect().top - (at - sc.scrollTop);
      if (top > 760 || top < 120) glide(sc, 'scrollTop', at + top - 380);
    } else if (el.closest('#hero') || el.closest('header') || el.parentNode === $('recent')) {
      glide($('scroll'), 'scrollTop', 0);
    }
  });

  function page(down) {
    var s = $('scroll');
    glide(s, 'scrollTop', target(s, 'scrollTop') + (down ? 1 : -1) * 760, 260);
    setTimeout(function () {
      var list = focusables().filter(function (el) {
        var r = el.getBoundingClientRect(); return r.top > 140 && r.bottom < 1040 && el.classList.contains('tile');
      });
      if (list.length && list.indexOf(document.activeElement) < 0) list[0].focus({ preventScroll: true });
    }, 300);
  }

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (k === 37) move('left'); else if (k === 39) move('right');
    else if (k === 38) move('up'); else if (k === 40) move('down');
    else if (k === 34) page(true); else if (k === 33) page(false);
    else if (k === 13) { if (document.activeElement && document.activeElement.click) document.activeElement.click(); }
    else if (k === 461 || k === 27 || k === 8) { if (!$('power-sheet').classList.contains('hidden')) closePower(); else if (!$('sheet').classList.contains('hidden')) closeSheet(); else { $('scroll').scrollTop = 0; var r = $('recent').firstChild; if (r) r.focus({ preventScroll: true }); } }
    else return;
    e.preventDefault();
  });

  document.addEventListener('webOSRelaunch', function () {
    try { if (window.webOSSystem && webOSSystem.activate) webOSSystem.activate(); else if (window.PalmSystem && PalmSystem.activate) PalmSystem.activate(); } catch (e) {}
    if (!$('sheet').classList.contains('hidden')) closeSheet();
    $('scroll').scrollTop = 0;
    render();
    // Read the app list again: the live list stops updating if the app manager restarts.
    call(AM + 'listLaunchPoints', {}, function (k) { if (k.launchPoints) { apps = toApps(k.launchPoints); render(); } });
  });

  /* ---------- status: clock, Wi-Fi, Bluetooth ---------- */
  var clock24 = true;
  function tick() {
    var d = new Date(), h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2);
    $('clock').textContent = clock24 ? ('0' + h).slice(-2) + ':' + m : ((h % 12) || 12) + ':' + m + (h < 12 ? ' AM' : ' PM');
  }
  tick(); setInterval(tick, 5000);
  keep.push(call('luna://com.palm.systemservice/getPreferences', { keys: ['timeFormat'], subscribe: true }, function (j) {
    if (j.timeFormat) { clock24 = j.timeFormat === 'HH24'; tick(); }
  }));
  keep.push(call('luna://com.webos.service.connectionmanager/getStatus', { subscribe: true }, function (j) {
    var on = (j.wifi && j.wifi.state === 'connected') || (j.wired && j.wired.state === 'connected');
    if (j.returnValue !== false) $('st-wifi').classList.toggle('off', !on);
  }));
  keep.push(call('luna://com.webos.service.bluetooth2/adapter/getStatus', { subscribe: true }, function (j) {
    if (j.adapters && j.adapters.length) $('st-bt').classList.toggle('off', !j.adapters[0].powered);
  }));

  $('scroll').addEventListener('scroll', function () {
    document.body.classList.toggle('scrolled', $('scroll').scrollTop > 160);
  });

  loadApps();
})();
