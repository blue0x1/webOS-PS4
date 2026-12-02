/* PS4 Settings: Network, Bluetooth, Sound, Display, Controller, Date & time, System.
 * Pages are drawn from state into #page; every control is a <button> (or <input>) so the
 * arrow keys, the mouse cursor and Enter all work the same way. */
(function () {
  'use strict';

  /* ---------- services ---------- */
  var live = [];   // bridges waiting for a reply (a dropped bridge loses its reply)
  function call(uri, params, cb) {
    var b = new PalmServiceBridge();
    live.push(b);
    b.onservicecallback = function (r) {
      var j; try { j = JSON.parse(r); } catch (e) { j = { returnValue: false }; }
      if (!j.subscribed) { var i = live.indexOf(b); if (i >= 0) live.splice(i, 1); }
      if (cb) cb(j);
    };
    b.call(uri, JSON.stringify(params || {}));
    return b;
  }
  var keep = [];
  var WIFI = 'luna://com.webos.service.wifi/', BT = 'luna://com.webos.service.bluetooth2/',
      AUDIO = 'luna://com.webos.service.audio/', PREFS = 'luna://com.palm.systemservice/';

  /* ---------- icons ---------- */
  var P = {
    network: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
    bluetooth: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
    sound: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
    display: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    controller: '<path d="M6 11h4M8 9v4"/><circle cx="15.5" cy="12" r=".6"/><circle cx="18" cy="10" r=".6"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15.5a2.6 2.6 0 0 0 4.6 1.9L8.5 15h7l1.9 2.4a2.6 2.6 0 0 0 4.6-1.9l-.7-6.9A4 4 0 0 0 17.3 5Z"/>',
    time: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>',
    system: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    pad: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M8 10v4M6 12h4M15 11h.01M18 13h.01"/>',
    headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    device: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
    scan: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'
  };
  function ic(n) { return '<svg class="ic" viewBox="0 0 24 24">' + (P[n] || '') + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- state ---------- */
  var S = {
    cat: 'network',
    wifi: { on: false, ssid: '', ip: '', gateway: '', dns: '', list: [], scanning: false },
    bt: { on: false, addr: '', name: '', discovering: false, devices: [], msg: null },
    sound: { output: 'pcm_output', outputs: [], volume: 0, muted: false },
    prefs: { ps4StickSpeed: 6, ps4PadSpeed: 5, ps4DoubleClose: true, ps4CloseWindow: 45, ps4CornerBar: true,
             timeFormat: 'HH12', useNetworkTime: true, timeZone: null },
    deviceName: '',
    info: window.PS4_INFO || {}
  };
  var CATS = [
    ['network', 'Network'], ['bluetooth', 'Bluetooth'], ['sound', 'Sound'], ['display', 'Display'],
    ['controller', 'Controller'], ['time', 'Date & time'], ['system', 'System']
  ];

  /* ---------- building blocks ---------- */
  function row(o) {
    var tag = o.act ? 'button' : 'div';
    return '<' + tag + ' class="row"' + (o.act ? ' data-act="' + esc(o.act) + '"' : '') + (o.key ? ' data-key="' + esc(o.key) + '"' : '') + '>' +
      (o.icon ? '<span class="ri">' + ic(o.icon) + '</span>' : '') +
      '<span class="tx"><div class="t">' + esc(o.t) + '</div>' + (o.s ? '<div class="s' + (o.good ? ' good' : '') + '">' + esc(o.s) + '</div>' : '') + '</span>' +
      (o.right != null ? '<span class="v">' + o.right + '</span>' : '') + '</' + tag + '>';
  }
  function sw(on) { return '<span class="sw' + (on ? ' on' : '') + '"></span>'; }
  function val(text, chev) { return esc(text) + (chev ? ic('chev') : ''); }
  function list(rows) { return '<div class="list">' + rows.join('') + '</div>'; }
  function group(t, btn) { return '<div class="group"><span>' + esc(t) + '</span>' + (btn || '') + '</div>'; }
  function head(t, lead) { return '<h1>' + esc(t) + '</h1><div class="lead">' + esc(lead) + '</div>'; }
  function note(t) { return '<div class="note">' + t + '</div>'; }
  function bars(n) { var h = ''; for (var i = 1; i <= 4; i++) h += '<i class="' + (i <= n ? 'on' : '') + '" style="height:' + (6 * i) + 'px"></i>'; return '<span class="bars">' + h + '</span>'; }
  function stepper(key, value, unit, min, max) {
    var pct = Math.round((value - min) / (max - min) * 100);
    return '<div class="row" data-key="' + key + '-row">' +
      '<span class="tx"><div class="t">' + esc(unit) + '</div></span>' +
      '<span class="slider"><button class="step" data-act="dec:' + key + '" data-key="dec:' + key + '">−</button>' +
      '<span class="bar"><i style="width:' + pct + '%"></i></span>' +
      '<button class="step" data-act="inc:' + key + '" data-key="inc:' + key + '">+</button>' +
      '<span class="num">' + value + '</span></span></div>';
  }

  /* ---------- pages ---------- */
  var PAGES = {};

  PAGES.network = function () {
    var w = S.wifi, out = head('Network', 'Wi-Fi and internet connection.');
    out += list([row({ icon: 'network', t: 'Wi-Fi', s: w.on ? (w.ssid ? 'Connected to ' + w.ssid : 'Not connected') : 'Off',
      good: !!w.ssid, act: 'wifi-toggle', key: 'wifi-toggle', right: sw(w.on) })]);
    if (!w.on) return out;
    if (w.ssid) {
      out += group('Connection');
      out += list([
        row({ t: 'IP address', right: esc(w.ip || '—') }),
        row({ t: 'Router', right: esc(w.gateway || '—') }),
        row({ t: 'DNS', right: esc(w.dns || '—') }),
        row({ t: 'Forget ' + w.ssid, s: 'Disconnect and remove the saved password', act: 'wifi-forget', key: 'wifi-forget', right: ic('chev') })
      ]);
    }
    out += group('Networks', '<button data-act="wifi-scan" data-key="wifi-scan">' + (w.scanning ? 'Searching…' : 'Search again') + '</button>');
    var nets = w.list.filter(function (n) { return n.ssid !== w.ssid; });
    out += nets.length ? list(nets.map(function (n) {
      return row({ t: n.displayName || n.ssid, s: joining && joining.ssid === n.ssid ? 'Connecting…' : n.secure ? 'Secured' : 'Open', act: 'wifi-join:' + n.ssid, key: 'net:' + n.ssid,
        right: (n.secure ? ic('lock') : '') + bars(n.bars) });
    })) : note(w.scanning ? 'Looking for networks…' : w.err ? 'Could not search: ' + esc(w.err) : 'No other networks found.');
    return out;
  };

  function btKind(d) {
    var s = (d.serviceClasses || []).map(function (c) { return (c.mnemonic || '') + ' ' + (c.category || ''); }).join(' ');
    var major = (d.classOfDevice >> 8) & 31;
    if (/HID|\/hid/i.test(s) || major === 5) return 'hid';
    if (/A2DP-sink/i.test(s) || major === 4) return 'a2dp';
    if (/HFP|Handsfree/i.test(s)) return 'hfp';
    return d.typeOfDevice === 'ble' ? 'hid' : 'a2dp';
  }
  function btIcon(d) {
    if (/wireless controller|dualshock|dualsense|gamepad/i.test(d.name || '')) return 'pad';
    var k = btKind(d); return k === 'hid' ? 'keyboard' : k === 'a2dp' || k === 'hfp' ? 'headphones' : 'device';
  }
  function btName(d) { return /^wireless controller$/i.test(d.name || '') ? 'DUALSHOCK 4' : (d.name || d.address); }
  var btLinked = [];   // connected according to BlueZ itself (ps4-bt-trust writes bt-connected.json)
  function isPad(d) { return /wireless controller|dualsense/i.test(d.name || ''); }
  function btConnected(d) {
    var linked = btLinked.indexOf(String(d.address).toLowerCase()) >= 0;
    // A controller is connected only while its input arrives.
    if (isPad(d)) return linked;
    return !!(d.connectedProfiles && d.connectedProfiles.length) || d.connected || linked;
  }
  /* System actions go through ps4-prefs (a web app cannot run them itself). */
  function sendCmd(cmd, arg) { call(PREFS + 'setPreferences', { ps4Command: { cmd: cmd, arg: arg || '', at: Date.now() } }); }
  var padSearchUntil = 0;
  function pairController() {
    sendCmd('pair'); padSearchUntil = Date.now() + 60000; draw();
    toast('Hold SHARE + PS on the controller until the light flashes');
    setTimeout(draw, 61000);
  }
  function btLinkedPoll() {
    var x = new XMLHttpRequest();
    x.onload = function () {
      try { var c = JSON.parse(x.responseText).connected || []; if (c.join() !== btLinked.join()) { btLinked = c; draw(); } } catch (e) {}
    };
    try { x.open('GET', 'bt-connected.json?' + Date.now()); x.send(); } catch (e) {}
  }
  btLinkedPoll(); setInterval(btLinkedPoll, 2000);

  PAGES.bluetooth = function () {
    var b = S.bt, out = head('Bluetooth', 'Controllers, keyboards, headphones and speakers.');
    out += list([row({ icon: 'bluetooth', t: 'Bluetooth', s: b.on ? 'On · visible as ' + (b.name || 'webos-ps4') : 'Off',
      act: 'bt-toggle', key: 'bt-toggle', right: sw(b.on) })]);
    if (!b.on) return out;
    var mine = b.devices.filter(function (d) { return d.paired; });
    var near = b.devices.filter(function (d) { return !d.paired && d.name && d.name.replace(/[-:]/g, '').toLowerCase() !== String(d.address).replace(/:/g, '').toLowerCase(); });
    var searchingPads = Date.now() < padSearchUntil;
    out += group('Controllers');
    out += list([row({ icon: 'pad', t: 'Pair a new controller', s: searchingPads ? 'Looking for controllers… Hold SHARE + PS until the light flashes.' :
      'Hold SHARE + PS on the controller; it pairs by itself', act: 'bt-pad-pair', key: 'bt-pad-pair', right: ic('chev') })]);
    out += group('My devices');
    out += mine.length ? list(mine.map(function (d) {
      var con = btConnected(d);
      return row({ icon: btIcon(d), t: btName(d), s: con ? 'Connected' : 'Not connected', good: con,
        act: 'bt-dev:' + d.address, key: 'bt:' + d.address, right: ic('chev') });
    })) : note('No paired devices yet.');
    out += group('Nearby', '<button data-act="bt-scan" data-key="bt-scan">' + (b.discovering ? 'Searching…' : 'Search again') + '</button>');
    out += near.length ? list(near.map(function (d) {
      return row({ icon: btIcon(d), t: btName(d), s: isPad(d) ? 'Select to pair (hold SHARE + PS)' : 'Select to pair', act: (isPad(d) ? 'bt-pad-pair:' : 'bt-pair:') + d.address, key: 'bt:' + d.address, right: ic('chev') });
    })) : note(b.discovering ? 'Looking for devices… Put the device in pairing mode.' : 'Nothing found. Put the device in pairing mode and search again.');
    out += note('<b>DUALSHOCK 4:</b> select <b>Pair a new controller</b> and hold <b>SHARE + PS</b> until the light flashes, ' +
      'or plug it in with a USB cable once. After that, the PS button connects it. A paired controller that will not ' +
      'connect: hold SHARE + PS and it pairs again by itself.');
    return out;
  };

  var OUT_NAMES = { pcm_output: 'TV (HDMI)', pcm_headphone: 'Headphones', bluetooth_speaker0: 'Bluetooth speaker', usb_speaker0: 'USB speaker' };
  PAGES.sound = function () {
    var a = S.sound, out = head('Sound', 'Where sound plays and how loud.');
    out += list([
      row({ icon: 'sound', t: 'Sound output', s: 'Plays through this device', act: 'sound-output', key: 'sound-output', right: val(OUT_NAMES[a.output] || a.output, true) }),
      row({ icon: 'sound', t: 'Mute', act: 'sound-mute', key: 'sound-mute', right: sw(a.muted) })
    ]);
    out += group('Volume');
    out += list([stepper('volume', a.volume, 'Volume', 0, 100)]);
    out += note('The volume buttons on a TV remote control the TV itself; this sets the PS4\'s own level.');
    return out;
  };

  PAGES.display = function () {
    var out = head('Display', 'Picture size and resolution.');
    out += list([
      row({ icon: 'display', t: 'Resolution', right: '1920 × 1080' }),
      row({ t: 'Refresh rate', right: '60 Hz' }),
      row({ t: 'Output', right: 'HDMI' })
    ]);
    out += group('Edges cut off?');
    out += note('If the edges of the screen are cut off, the TV is zooming the picture (overscan). Turn it off on the TV: ' +
      '<b>LG:</b> Settings → Picture → Aspect Ratio → <b>Just Scan</b> On. ' +
      '<b>Samsung:</b> Picture → Picture Size → <b>Fit to Screen</b>. ' +
      '<b>Sony:</b> Display → Screen → <b>Full Pixel</b>.');
    return out;
  };

  PAGES.controller = function () {
    var p = S.prefs, out = head('Controller', 'How the DUALSHOCK 4 moves the cursor and closes apps.');
    out += group('Cursor');
    out += list([stepper('ps4StickSpeed', p.ps4StickSpeed, 'Stick speed', 1, 10), stepper('ps4PadSpeed', p.ps4PadSpeed, 'Mouse speed', 1, 10)]);
    out += note('Left stick moves the cursor and Cross clicks there. The D-pad and right stick move the highlight and Cross presses the highlighted item. Mouse speed is for a USB or Bluetooth mouse.');
    out += group('Buttons');
    out += list([
      row({ t: 'Press Circle twice to close an app', s: 'Asks before closing', act: 'pref:ps4DoubleClose', key: 'ps4DoubleClose', right: sw(p.ps4DoubleClose) }),
      row({ t: 'Top bar in the corner', s: 'Move the cursor to the top-right corner to show it', act: 'pref:ps4CornerBar', key: 'ps4CornerBar', right: sw(p.ps4CornerBar) })
    ]);
    out += group('Button guide');
    out += list([
      row({ t: 'PS', right: 'Home' }), row({ t: 'Circle', right: 'Back' }), row({ t: 'Cross', right: 'Select' }), row({ t: 'Left stick', right: 'Cursor' }), row({ t: 'D-pad / Right stick', right: 'Highlight' }),
      row({ t: 'R1 / L1', right: 'Page down / up' }), row({ t: 'Options', right: 'Menu' })
    ]);
    return out;
  };

  function clockText(d) {
    var h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2);
    if (S.prefs.timeFormat === 'HH24') return ('0' + h).slice(-2) + ':' + m;
    return ((h % 12) || 12) + ':' + m + (h < 12 ? ' AM' : ' PM');
  }
  function tzLabel(z) {
    if (!z) return '—';
    var o = z.offsetFromUTC || 0, sign = o < 0 ? '−' : '+', a = Math.abs(o);
    return z.City + ' (UTC' + sign + Math.floor(a / 60) + (a % 60 ? ':' + ('0' + a % 60).slice(-2) : '') + ')';
  }
  PAGES.time = function () {
    var p = S.prefs, now = new Date(), out = head('Date & time', now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + clockText(now));
    out += list([
      row({ icon: 'time', t: 'Set automatically', s: 'Uses the time from the internet', act: 'pref:useNetworkTime', key: 'useNetworkTime', right: sw(p.useNetworkTime) }),
      row({ t: 'Time zone', act: 'tz', key: 'tz', right: val(tzLabel(p.timeZone), true) }),
      row({ t: '24-hour clock', s: clockText(now), act: 'clock24', key: 'clock24', right: sw(p.timeFormat === 'HH24') })
    ]);
    return out;
  };

  var VERSION = '1.0.2';   // webOS for PS4 release; raise it with each new image
  /* ---------- software update (ps4-update, started through ps4-prefs) ---------- */
  var U = {}, updPoll = null, updAsked = 0;
  function updRead() {
    var x = new XMLHttpRequest();
    x.onload = function () { try { var j = JSON.parse(x.responseText); if (JSON.stringify(j) !== JSON.stringify(U)) { U = j; draw(); } } catch (e) {} };
    try { x.open('GET', 'update-status.json?' + Date.now()); x.send(); } catch (e) {}
  }
  function updWatch(on) {
    clearInterval(updPoll); updPoll = null;
    if (on) { updRead(); updPoll = setInterval(updRead, 1000); }
  }
  function updBusy() { return U.state === 'checking' || U.state === 'downloading' || U.state === 'installing'; }
  function updateRows() {
    var r = [], st = U.state;
    if (st === 'checking') r.push(row({ icon: 'scan', t: 'Checking for updates…' }));
    else if (st === 'downloading') r.push(row({ icon: 'scan', t: 'Downloading ' + esc(U.step) + '…', right: (U.percent || 0) + '%' }));
    else if (st === 'installing') r.push(row({ icon: 'scan', t: esc(/^\d/.test(U.step || '') ? 'Installing ' + U.step + '…' : (U.step || 'Installing') + '…') }));
    else if (st === 'available') r.push(row({ icon: 'scan', t: 'Version ' + esc(U.newest) + ' is ready', s: 'Updates from GitHub, keeps your apps and settings', good: true,
      act: 'upd-install', key: 'upd-install', right: '<span class="tag on">Update</span>' }));
    else if (st === 'done' && U.restart === 'reboot') r.push(row({ icon: 'scan', t: esc(U.message || 'Updated'), good: true,
      act: 'upd-reboot', key: 'upd-done', right: '<span class="tag on">Restart</span>' }));
    else if (st === 'done') r.push(row({ icon: 'scan', t: esc(U.message || 'Updated'), s: 'Check for updates', good: true,
      act: 'upd-check', key: 'upd-check', right: ic('chev') }));
    else if (st === 'error') r.push(row({ icon: 'scan', t: 'Update failed', s: esc(U.error || ''), act: 'upd-check', key: 'upd-check', right: '<span class="tag">Try again</span>' }));
    else r.push(row({ icon: 'scan', t: st === 'latest' ? 'webOS for PS4 is up to date' : 'Check for updates',
      s: st === 'latest' ? 'Version ' + esc(U.installed || VERSION) : null, act: 'upd-check', key: 'upd-check', right: ic('chev') }));
    if (st === 'available' && U.notes) r.push(row({ t: 'What\'s new', s: esc(U.notes.replace(/^Update:.*$/m, '').replace(/^#+.*$/mg, '').replace(/[#*`]/g, '').replace(/\s*\n\s*-\s*/g, ' · ').replace(/^\s*·\s*/, '').trim()).slice(0, 400) }));
    if (U.rollback && !updBusy() && st !== 'available') r.push(row({ t: 'Roll back to ' + esc(U.rollback), s: 'Undo the last update', act: 'upd-rollback', key: 'upd-rollback', right: ic('chev') }));
    return r;
  }
  function updCmd(c) {
    if (updBusy()) return;
    U = { state: c === 'update-check' ? 'checking' : 'installing', step: c === 'update-rollback' ? 'Rolling back' : U.newest, installed: U.installed, rollback: U.rollback };
    draw(); sendCmd(c);
  }

  PAGES.system = function () {
    var i = S.info, out = head('System', 'About this PS4.');
    out += list([
      row({ icon: 'system', t: 'Name', s: 'Shown to phones and other devices', act: 'rename', key: 'rename', right: val(S.deviceName || '—', true) })
    ]);
    out += group('Software update');
    out += list(updateRows());
    out += group('About');
    out += list([
      row({ t: 'Version', right: 'webOS for PS4 ' + esc(U.installed || VERSION) }),
      row({ t: 'Software', right: esc(i.os || 'webOS OSE') }),
      row({ t: 'Hardware', right: 'PlayStation 4' }),
      row({ t: 'IP address', right: esc(S.wifi.ip || '—') }),
      row({ t: 'Wi-Fi network', right: esc(S.wifi.ssid || '—') }),
      row({ t: 'Bluetooth address', right: esc((S.bt.addr || '—').toUpperCase()) })
    ]);
    out += group('Credits');
    out += list([
      row({ t: 'Developed by', right: 'Chokri Hammedi (blue0x1)' }),
      row({ t: 'GitHub', right: 'github.com/blue0x1' })
    ]);
    return out;
  };

  /* ---------- drawing ---------- */
  var catsEl = document.getElementById('cats'), pageEl = document.getElementById('page'), mainEl = document.querySelector('main');
  function drawCats() {
    catsEl.innerHTML = CATS.map(function (c) {
      return '<button class="cat' + (c[0] === S.cat ? ' on' : '') + '" data-cat="' + c[0] + '" data-key="cat:' + c[0] + '">' + ic(c[0]) + '<span>' + c[1] + '</span></button>';
    }).join('');
  }
  var drawQueued = false, lastHtml = '';
  /* Changes only the rows that differ. Re-creating a row restarts its focus animation, which
     showed as flicker whenever Wi-Fi or Bluetooth reported anything. */
  function sameTag(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
    if (a.nodeType !== 1) return true;
    if (a.attributes.length !== b.attributes.length) return false;
    for (var i = 0; i < b.attributes.length; i++) if (a.getAttribute(b.attributes[i].name) !== b.attributes[i].value) return false;
    return true;
  }
  function patch(cur, next) {
    var i = 0, o = cur.firstChild, n = next.firstChild;
    while (n) {
      var nn = n.nextSibling;
      if (!o) cur.appendChild(n);
      else if (o.nodeType === 1 && n.nodeType === 1 && o.outerHTML === n.outerHTML) {}
      else if (o.nodeType === 3 && n.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; }
      else if (sameTag(o, n) && o.nodeName !== 'svg') patch(o, n);
      else { cur.replaceChild(n, o); o = n; }
      o = o ? o.nextSibling : null; n = nn;
    }
    while (o) { var x = o.nextSibling; cur.removeChild(o); o = x; }
  }
  function draw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(function () {
      drawQueued = false;
      var html = PAGES[S.cat]();
      if (html === lastHtml) return;           // nothing changed: leave the page alone
      lastHtml = html;
      var a = document.activeElement, key = a && a.dataset ? a.dataset.key : null, top = mainEl.scrollTop;
      var fresh = document.createElement('div'); fresh.innerHTML = html;
      patch(pageEl, fresh);
      mainEl.scrollTop = top;
      if (a && pageEl.contains(a)) return;     // the focused row was kept as it was
      if (key && !catsEl.contains(a)) {
        var again = pageEl.querySelector('[data-key="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"]');
        if (again) again.focus({ preventScroll: true }); else { var f = focusables(pageEl)[0]; if (f) f.focus({ preventScroll: true }); else catFocus(); }
      }
    });
  }
  function show(cat) {
    if (cat === S.cat) return;
    S.cat = cat;
    Array.prototype.forEach.call(catsEl.children, function (c) { c.classList.toggle('on', c.dataset.cat === cat); });
    mainEl.scrollTop = 0; lastHtml = ''; pageEl.innerHTML = ''; draw(); onEnter(cat);
  }
  function catFocus() { var c = catsEl.querySelector('[data-cat="' + S.cat + '"]'); if (c) c.focus(); }

  /* ---------- toast and modal ---------- */
  var toastEl = document.getElementById('toast'), toastT;
  function toast(t) { toastEl.textContent = t; toastEl.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.add('hidden'); }, 3200); }
  var modalEl = document.getElementById('modal'), cardEl = document.getElementById('modal-card'), modal = null, modalReturn = null;
  function openModal(m) {
    modal = m; modalReturn = document.activeElement;
    var h = '<h2>' + esc(m.title) + '</h2>' + (m.sub ? '<div class="sub">' + esc(m.sub) + '</div>' : '');
    if (m.options) h += '<div class="opts">' + m.options.map(function (o, i) {
      return '<button class="opt' + (o.sel ? ' sel' : '') + '" data-opt="' + i + '"><span>' + esc(o.label) + '</span>' + (o.sel ? ic('check') : o.small ? '<small>' + esc(o.small) + '</small>' : '') + '</button>';
    }).join('') + '</div>';
    if (m.input) h += '<input id="m-in" type="' + (m.input.password ? 'password' : 'text') + '" value="' + esc(m.input.value || '') + '" placeholder="' + esc(m.input.placeholder || '') + '">';
    if (m.buttons) h += '<div class="actions">' + m.buttons.map(function (b, i) { return '<button class="pill' + (b.primary ? ' primary' : '') + '" data-btn="' + i + '">' + esc(b.label) + '</button>'; }).join('') + '</div>';
    cardEl.innerHTML = h;
    modalEl.classList.remove('hidden');
    var first = cardEl.querySelector('.opt.sel') || cardEl.querySelector('input') || cardEl.querySelector('.opt') || cardEl.querySelector('.pill.primary') || cardEl.querySelector('button');
    if (first) { first.focus(); if (first.scrollIntoView) first.scrollIntoView({ block: 'center' }); }
  }
  function closeModal() {
    if (!modal) return;
    var m = modal; modal = null; modalEl.classList.add('hidden'); cardEl.innerHTML = '';
    if (m.onClose) m.onClose();
    if (modalReturn && document.contains(modalReturn)) modalReturn.focus({ preventScroll: true }); else catFocus();
  }
  cardEl.addEventListener('click', function (e) {
    var o = e.target.closest('[data-opt]'), b = e.target.closest('[data-btn]');
    var m = modal; if (!m) return;
    if (o) { var opt = m.options[+o.dataset.opt]; m.onClose = null; closeModal(); m.onPick(opt); }
    if (b) { var btn = m.buttons[+b.dataset.btn], inp = document.getElementById('m-in'); m.onClose = btn.keepOnClose ? m.onClose : null; closeModal(); if (btn.run) btn.run(inp ? inp.value : ''); }
  });

  /* ---------- Wi-Fi ---------- */
  function wifiStatus() {
    keep.push(call(WIFI + 'getstatus', { subscribe: true }, function (j) {
      if (j.returnValue === false) return;
      S.wifi.on = j.status !== 'serviceDisabled';
      var n = j.networkInfo; S.wifi.ssid = n && n.connectState === 'ipConfigured' ? n.ssid : '';
      if (joining && S.wifi.ssid === joining.ssid) joined();
      if (j.ipInfo) { S.wifi.ip = j.ipInfo.ip || S.wifi.ip; S.wifi.gateway = j.ipInfo.gateway || ''; S.wifi.dns = (j.ipInfo.dns || [])[0] || ''; }
      if (!S.wifi.on) S.wifi.ssid = '';
      if (S.wifi.on && !S.wifi.list.length && !S.wifi.scanning && !joining && S.cat === 'network') wifiScan(true);
      draw();
    }));
    keep.push(call('luna://com.webos.service.connectionmanager/getStatus', { subscribe: true }, function (j) {
      var w = j.wifi; if (!w) return;
      if (w.state === 'connected') { S.wifi.ip = w.ipAddress || ''; S.wifi.gateway = w.gateway || ''; S.wifi.dns = w.dns1 || ''; S.wifi.ssid = w.ssid || S.wifi.ssid;
        if (joining && S.wifi.ssid === joining.ssid) joined(); }
      else { S.wifi.ip = ''; }
      draw();
    }));
  }
  var scanT, joining = null;
  /* shown: the person asked for it (or the list is empty), so say "Searching…". The timed
     searches run quietly and keep the rows in place, so the list does not jump around. */
  function wifiScan(shown) {
    if (!S.wifi.on) return;
    clearTimeout(scanT); scanT = setTimeout(function () { if (S.cat === 'network') wifiScan(); }, 30000);
    if (joining || S.wifi.busy) return;       // a search while joining makes the join fail
    S.wifi.busy = true;
    if (shown || !S.wifi.list.length) { S.wifi.scanning = true; draw(); }
    call(WIFI + 'findnetworks', {}, function (j) {
      S.wifi.scanning = false; S.wifi.busy = false;
      var order = {}; S.wifi.list.forEach(function (n, i) { order[n.ssid] = i; });
      S.wifi.err = j.returnValue === false ? (j.errorText || 'error ' + j.errorCode) : '';
      if (j.foundNetworks) {
        var seen = {};
        S.wifi.list = j.foundNetworks.map(function (f) { var n = f.networkInfo || {}; return {
          ssid: n.ssid, displayName: n.displayName, bars: n.signalBars || 0, level: n.signalLevel || 0, profileId: n.profileId,
          secure: (n.availableSecurityTypes || []).some(function (t) { return t !== 'none' && t !== 'wps'; }), state: n.connectState };
        }).filter(function (n) { if (!n.ssid || seen[n.ssid]) return false; seen[n.ssid] = 1; return true; })
          .sort(function (a, b) {               // known networks keep their place, new ones go below
            var x = a.ssid in order, y = b.ssid in order;
            return x && y ? order[a.ssid] - order[b.ssid] : x ? -1 : y ? 1 : b.level - a.level;
          });
      }
      draw();
    });
  }
  function joined() {
    clearTimeout(joining.t); toast('Connected to ' + joining.ssid); joining = null; draw();
  }
  function wifiJoin(ssid) {
    var n = S.wifi.list.filter(function (x) { return x.ssid === ssid; })[0]; if (!n) return;
    function go(pass) {
      toast('Connecting to ' + ssid + '…');
      var p = n.profileId ? { profileId: n.profileId } : n.secure ? { ssid: ssid, security: { securityType: 'psk', simpleSecurity: { passKey: pass } } } : { ssid: ssid };
      /* The reply often says "failed" (a timeout, or a search still running) while the PS4 goes
         on to join. So the answer is what Wi-Fi reports next; give up only after 40 seconds. */
      if (joining) clearTimeout(joining.t);
      var err = '';
      joining = { ssid: ssid, t: setTimeout(function () {
        if (!joining || S.wifi.ssid === ssid) return;
        joining = null; draw(); toast('Could not connect to ' + ssid + (err ? ': ' + err : ''));
      }, 40000) };
      draw();
      call(WIFI + 'connect', p, function (j) {
        if (j.returnValue === false) err = j.errorText || '';
        if (/password|passkey|invalid|auth/i.test(err) && joining && joining.ssid === ssid) {
          clearTimeout(joining.t); joining = null; draw(); toast('Could not connect: ' + err);
        }
      });
    }
    if (n.secure && !n.profileId) openModal({ title: ssid, sub: 'Enter the Wi-Fi password.', input: { password: true, placeholder: 'Password' },
      buttons: [{ label: 'Cancel' }, { label: 'Connect', primary: true, run: function (v) { if (v.length < 8) toast('Wi-Fi passwords are at least 8 characters'); else go(v); } }] });
    else go('');
  }
  function wifiForget() {
    var shown = S.wifi.ssid;
    openModal({ title: 'Forget ' + shown + '?', sub: 'The PS4 disconnects and forgets the password.', buttons: [{ label: 'Cancel' }, { label: 'Forget', primary: true, run: function () {
      // Ask Wi-Fi which network is in use now, then delete its saved profile. Deleting the
      // profile also disconnects. (Switching Wi-Fi off and on, as before, only reconnected.)
      call(WIFI + 'getstatus', {}, function (st) {
        var now = st.networkInfo || {}, names = [shown, now.ssid, now.displayName].filter(Boolean);
        call(WIFI + 'getprofilelist', {}, function (j) {
          var hits = (j.profileList || []).filter(function (x) { return x.wifiProfile && names.indexOf(x.wifiProfile.ssid) >= 0; });
          if (!hits.length && now.profileId) hits = [{ wifiProfile: { profileId: now.profileId, ssid: shown } }];
          console.log('ps4-settings forget ' + JSON.stringify({ names: names, status: now, profiles: j }));
          if (!hits.length) { toast('Could not find the saved network ' + shown); return; }
          var left = hits.length, bad = '';
          hits.forEach(function (h) {
            call(WIFI + 'deleteprofile', { profileId: h.wifiProfile.profileId }, function (r) {
              console.log('ps4-settings deleteprofile ' + JSON.stringify(r));
              if (r.returnValue === false) bad = r.errorText || 'error';
              if (--left) return;
              if (bad) { toast('Could not forget ' + shown + ': ' + bad); return; }
              S.wifi.ssid = ''; S.wifi.ip = ''; draw(); toast('Forgot ' + shown);
            });
          });
        });
      });
    } }] });
  }

  /* ---------- Bluetooth ---------- */
  var btScanned = false, btScanT, btPairing = null, btPairCall = null;
  function btStatus() {
    keep.push(call(BT + 'adapter/getStatus', { subscribe: true }, function (j) {
      if (!j.adapters || !j.adapters.length) return;
      var a = j.adapters[0]; S.bt.on = !!a.powered; S.bt.addr = a.adapterAddress || ''; S.bt.name = a.name || ''; S.bt.discovering = !!a.discovering;
      if (S.bt.on && !btScanned && S.cat === 'bluetooth') { btScanned = true; btScan(); }
      draw();
    }));
    keep.push(call(BT + 'device/getStatus', { subscribe: true }, function (j) {
      if (!j.devices) return;
      S.bt.devices = j.devices;
      if (btPairing) {
        var d = j.devices.filter(function (x) { return x.address === btPairing && x.paired; })[0];
        if (d) { btPairing = null; closeModal(); toast('Paired with ' + btName(d)); btConnect(d); }
      }
      draw();
    }));
  }
  function btScan() {
    if (!S.bt.on) return;
    call(BT + 'adapter/startDiscovery', {});
    clearTimeout(btScanT); btScanT = setTimeout(function () { call(BT + 'adapter/cancelDiscovery', {}); }, 30000);
  }
  function btConnect(d) {
    if (btKind(d) === 'hid') { toast(btName(d) + ' connects by itself — press its PS button or any key.'); return; }
    toast('Connecting to ' + btName(d) + '…');
    call(BT + btKind(d) + '/connect', { address: d.address }, function (j) { if (j.returnValue === false) toast('Could not connect' + (j.errorText ? ': ' + j.errorText : '')); });
  }
  function btDisconnect(d) {
    var ps = d.connectedProfiles && d.connectedProfiles.length ? d.connectedProfiles : [btKind(d)];
    ps.forEach(function (p) { call(BT + String(p).replace(/^\//, '') + '/disconnect', { address: d.address }); });
  }
  function btDevice(addr) {
    var d = S.bt.devices.filter(function (x) { return x.address === addr; })[0]; if (!d) return;
    var con = btConnected(d);
    openModal({ title: btName(d), sub: (con ? 'Connected' : 'Not connected') + ' · ' + addr.toUpperCase(), options: [
      con ? { label: 'Disconnect', run: function () { sendCmd('bt-disconnect', addr.toUpperCase()); toast(isPad(d) ? btName(d) + ' turns off. Press its PS button to connect again.' : 'Disconnected ' + btName(d)); } }
          : { label: 'Connect', run: function () { btConnect(d); } },
      { label: 'Forget this device', run: function () { sendCmd('bt-forget', addr.toUpperCase()); toast('Forgot ' + btName(d)); } }
    ], onPick: function (o) { o.run(); } });
  }
  function btPair(addr) {
    var d = S.bt.devices.filter(function (x) { return x.address === addr; })[0]; if (!d) return;
    var who = btName(d);
    call(BT + 'adapter/cancelDiscovery', {});
    btPairing = addr;
    function cancel() { call(BT + 'adapter/cancelPairing', { address: addr }); btPairing = null; }
    openModal({ title: 'Pairing with ' + who + '…', sub: 'Keep the device close.', buttons: [{ label: 'Cancel', run: cancel }], onClose: cancel });
    btPairCall = call(BT + 'adapter/pair', { address: addr, subscribe: true }, function (j) {
      if (j.request === 'confirmPasskey') {
        closeModalQuiet();
        openModal({ title: 'Does ' + who + ' show ' + j.passkey + '?', buttons: [{ label: 'No', run: cancel },
          { label: 'Yes, pair', primary: true, run: function () { call(BT + 'adapter/supplyPasskeyConfirmation', { address: addr, accept: true }); } }], onClose: cancel });
      } else if (j.request === 'displayPasskey' || j.request === 'displayPinCode') {
        closeModalQuiet();
        openModal({ title: 'Type ' + (j.passkey != null ? j.passkey : j.pincode), sub: 'Type this on ' + who + ', then press Enter on it.', buttons: [{ label: 'Cancel', run: cancel }], onClose: cancel });
      } else if (j.request === 'enterPinCode' || j.request === 'enterPasskey') {
        var pin = j.request === 'enterPinCode';
        closeModalQuiet();
        openModal({ title: 'PIN for ' + who, sub: 'Often 0000 or 1234.', input: { placeholder: 'PIN' }, buttons: [{ label: 'Cancel', run: cancel },
          { label: 'Pair', primary: true, run: function (v) {
            if (pin) call(BT + 'adapter/supplyPinCode', { address: addr, pin: v }); else call(BT + 'adapter/supplyPasskey', { address: addr, passkey: parseInt(v, 10) || 0 });
          } }], onClose: cancel });
      } else if (j.returnValue === false) {
        btPairing = null; closeModalQuiet(); toast('Pairing failed' + (j.errorText ? ': ' + j.errorText : ''));
      }
    });
  }
  function closeModalQuiet() { if (modal) { modal.onClose = null; closeModal(); } }

  /* ---------- Sound ---------- */
  function soundStatus() {
    call(AUDIO + 'listSupportedDevices', {}, function (j) {
      S.sound.outputs = (j.deviceList || []).filter(function (d) { return d.type === 'output'; });
      draw();
    });
    keep.push(call(AUDIO + 'master/getVolume', { subscribe: true }, function (j) {
      var v = j.volumeStatus; if (!v) return;
      S.sound.volume = v.volume; S.sound.muted = !!v.muted; if (v.soundOutput) S.sound.output = v.soundOutput; draw();
    }));
    call(AUDIO + 'getSoundOutput', {}, function (j) { if (j.soundOutput) { S.sound.output = j.soundOutput; draw(); } });
  }
  function setVolume(v) {
    S.sound.volume = Math.max(0, Math.min(100, v)); draw();
    call(AUDIO + 'master/setVolume', { soundOutput: S.sound.output, volume: S.sound.volume });
  }
  function pickOutput() {
    var outs = S.sound.outputs.length ? S.sound.outputs : [{ deviceName: 'pcm_output', connected: true }];
    openModal({ title: 'Sound output', options: outs.map(function (d) {
      return { label: OUT_NAMES[d.deviceName] || d.deviceNameDetail || d.deviceName, value: d.deviceName, sel: d.deviceName === S.sound.output, small: d.connected ? '' : 'Not connected' };
    }), onPick: function (o) {
      call(AUDIO + 'setSoundOutput', { soundOutput: o.value }, function (j) {
        if (j.returnValue === false) { toast('Could not switch' + (j.errorText ? ': ' + j.errorText : '')); return; }
        S.sound.output = o.value; setPref({ ps4SoundOutput: o.value }); draw(); toast('Sound now plays on ' + o.label);
      });
    } });
  }

  /* ---------- preferences ---------- */
  var PREF_KEYS = ['ps4StickSpeed', 'ps4PadSpeed', 'ps4DoubleClose', 'ps4CloseWindow', 'ps4CornerBar', 'timeFormat', 'useNetworkTime', 'timeZone'];
  function prefsStatus() {
    keep.push(call(PREFS + 'getPreferences', { keys: PREF_KEYS, subscribe: true }, function (j) {
      PREF_KEYS.forEach(function (k) { if (j[k] !== undefined) S.prefs[k] = j[k]; }); draw();
    }));
    call('luna://com.webos.settingsservice/getSystemSettings', { category: 'network', keys: ['deviceName'] }, function (j) {
      if (j.settings) { S.deviceName = j.settings.deviceName || ''; draw(); }
    });
  }
  function setPref(o) {
    Object.keys(o).forEach(function (k) { S.prefs[k] = o[k]; }); draw();
    call(PREFS + 'setPreferences', o, function (j) { if (j.returnValue === false) toast('Could not save'); });
  }
  function pickTimeZone() {
    var cur = S.prefs.timeZone && S.prefs.timeZone.ZoneID;
    openModal({ title: 'Time zone', options: (window.TIMEZONES || []).map(function (z) {
      return { label: z.City + ', ' + z.Country, small: tzLabel(z).replace(/^.*\(/, '').replace(')', ''), z: z, sel: z.ZoneID === cur };
    }), onPick: function (o) { setPref({ timeZone: o.z }); toast('Time zone set to ' + o.z.City); } });
  }
  function rename() {
    openModal({ title: 'Name this PS4', sub: 'Phones and other devices see this name.', input: { value: S.deviceName, placeholder: 'Name' },
      buttons: [{ label: 'Cancel' }, { label: 'Save', primary: true, run: function (v) {
        v = v.trim(); if (!v) return;
        call('luna://com.webos.settingsservice/setSystemSettings', { category: 'network', settings: { deviceName: v } }, function (j) {
          if (j.returnValue === false) toast('Could not rename'); else { S.deviceName = v; draw(); toast('Renamed to ' + v); }
        });
      } }] });
  }

  /* ---------- actions ---------- */
  var STEP = { volume: [5, 0, 100], ps4StickSpeed: [1, 1, 10], ps4PadSpeed: [1, 1, 10] };
  function act(a) {
    var c = a.indexOf(':'), name = c < 0 ? a : a.slice(0, c), arg = c < 0 ? '' : a.slice(c + 1);
    switch (name) {
      case 'wifi-toggle': S.wifi.on = !S.wifi.on; draw();
        call(WIFI + 'setstate', { state: S.wifi.on ? 'enabled' : 'disabled' }, function (j) { if (j.returnValue === false) { S.wifi.on = !S.wifi.on; draw(); } else if (S.wifi.on) setTimeout(wifiScan, 2500); }); break;
      case 'wifi-scan': wifiScan(true); break;
      case 'wifi-join': wifiJoin(arg); break;
      case 'wifi-forget': wifiForget(); break;
      case 'bt-toggle': S.bt.on = !S.bt.on; draw(); call(BT + 'adapter/setState', { powered: S.bt.on }, function (j) { if (j.returnValue === false) { S.bt.on = !S.bt.on; draw(); } else if (S.bt.on) setTimeout(btScan, 1500); }); break;
      case 'bt-scan': btScan(); break;
      case 'bt-dev': btDevice(arg); break;
      case 'bt-pair': btPair(arg); break;
      case 'bt-pad-pair': pairController(); break;
      case 'sound-output': pickOutput(); break;
      case 'sound-mute': S.sound.muted = !S.sound.muted; draw(); call(AUDIO + 'master/muteVolume', { soundOutput: S.sound.output, mute: S.sound.muted }); break;
      case 'inc': case 'dec':
        var st = STEP[arg], cur = arg === 'volume' ? S.sound.volume : S.prefs[arg], nv = Math.max(st[1], Math.min(st[2], cur + (name === 'inc' ? st[0] : -st[0])));
        if (arg === 'volume') setVolume(nv); else { var o = {}; o[arg] = nv; setPref(o); }
        break;
      case 'pref': var p = {}; p[arg] = !S.prefs[arg]; setPref(p); break;
      case 'clock24': setPref({ timeFormat: S.prefs.timeFormat === 'HH24' ? 'HH12' : 'HH24' }); break;
      case 'tz': pickTimeZone(); break;
      case 'rename': rename(); break;
      case 'upd-check': updCmd('update-check'); break;
      case 'upd-install': updCmd('update-install'); break;
      case 'upd-rollback':
        openModal({ title: 'Roll back to ' + U.rollback + '?', sub: 'The files from before the last update are put back.',
          buttons: [{ label: 'Cancel' }, { label: 'Roll back', primary: true, run: function () { updCmd('update-rollback'); } }] }); break;
      case 'upd-reboot': sendCmd('reboot'); break;
    }
  }
  function onEnter(cat) {
    updWatch(cat === 'system');
    // Look for updates when System opens (at most every 10 minutes), unless one is running.
    if (cat === 'system' && Date.now() - updAsked > 600000) { updAsked = Date.now(); setTimeout(function () { if (!updBusy() && !(U.state === 'done' && U.restart === 'reboot')) sendCmd('update-check'); }, 800); }
    if (cat === 'network') wifiScan(true);
    if (cat === 'bluetooth') btScan();
    if (cat === 'sound') soundStatus();
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-cat]'); if (c) { show(c.dataset.cat); c.focus(); return; }
    var a = e.target.closest('#page [data-act]'); if (a) act(a.dataset.act);
  });
  modalEl.addEventListener('click', function (e) { if (e.target === modalEl) closeModal(); });

  /* ---------- focus: arrows, cursor and Back ---------- */
  function focusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll('button, input'), function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  }
  function move(dir) {
    var root = modal ? cardEl : document.body, a = document.activeElement;
    var all = focusables(root);
    if (!all.length) return;
    if (!a || all.indexOf(a) < 0) { all[0].focus(); return; }
    // From the categories, Right goes into the page; from the page's left edge, Left goes back.
    if (!modal && catsEl.contains(a) && dir === 'right') { var f = focusables(pageEl)[0]; if (f) focusIn(f); return; }
    if (!modal && pageEl.contains(a) && dir === 'left') {
      var sib = focusables(a.parentElement).filter(function (x) { return x !== a && x.getBoundingClientRect().right <= a.getBoundingClientRect().left + 2; });
      if (!sib.length) { catFocus(); return; }
    }
    var r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, best = null, bestD = 1e9;
    var pool = modal ? all : all.filter(function (el) { return catsEl.contains(el) === catsEl.contains(a); });
    pool.forEach(function (el) {
      if (el === a) return;
      var q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, dx = x - cx, dy = y - cy, d;
      if (dir === 'down' && q.top >= r.bottom - 4) d = dy + Math.abs(dx) * 2;
      else if (dir === 'up' && q.bottom <= r.top + 4) d = -dy + Math.abs(dx) * 2;
      else if (dir === 'right' && q.left >= r.right - 4) d = dx + Math.abs(dy) * 3;
      else if (dir === 'left' && q.right <= r.left + 4) d = -dx + Math.abs(dy) * 3;
      else return;
      if (d < bestD) { bestD = d; best = el; }
    });
    if (best) focusIn(best);
    else if (dir === 'down' || dir === 'up') {
      // Nothing more to highlight that way (for example the button guide): scroll the page instead.
      var box = modal ? cardEl.querySelector('.opts') : pageEl.contains(a) ? mainEl : null;
      if (box) box.scrollTop += (dir === 'down' ? 1 : -1) * 320;
    }
    if (!modal && catsEl.contains(document.activeElement) && document.activeElement.dataset.cat) show(document.activeElement.dataset.cat);
  }
  function focusIn(el) {
    el.focus({ preventScroll: true });
    var box = el.closest('.opts') || (pageEl.contains(el) ? mainEl : null);
    if (box) {
      var r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), pad = box === mainEl ? 160 : 60;
      if (r.bottom > b.bottom - pad) box.scrollTop += r.bottom - b.bottom + pad;
      else if (r.top < b.top + pad) box.scrollTop -= b.top + pad - r.top;
      if (box === mainEl && !el.closest('.list') && el.closest('.group') == null && focusables(pageEl)[0] === el) mainEl.scrollTop = 0;
    }
  }
  var byPointer = false;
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
    var el = e.target.closest('button, input'); if (!el || !pointerMoved() || el === document.activeElement) return;
    if (modal && !cardEl.contains(el)) return;
    byPointer = true; el.focus({ preventScroll: true }); byPointer = false;
  });
  function back() {
    if (modal) { closeModal(); return; }
    if (pageEl.contains(document.activeElement)) { catFocus(); return; }
    try { if (window.webOSSystem && webOSSystem.close) { webOSSystem.close(); return; } } catch (e) {}
    window.close();
  }
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode, typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (k === 461 || k === 27 || (k === 8 && !typing)) { e.preventDefault(); back(); return; }
    if (typing && (k === 37 || k === 39)) return;
    if (typing && k === 13) { var p = cardEl.querySelector('.pill.primary'); if (p) p.click(); e.preventDefault(); return; }
    var dir = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' }[k];
    if (dir) { e.preventDefault(); move(dir); return; }
    if (k === 34 || k === 33) { e.preventDefault(); var box = modal ? cardEl.querySelector('.opts') : mainEl; if (box) box.scrollTop += (k === 34 ? 1 : -1) * box.clientHeight * 0.8; }
  });
  document.addEventListener('webOSRelaunch', function () {
    // With handlesRelaunch the app has to come to the front itself; without this it stays in
    // the background and the app manager gives up ("relaunching ==> launching"), so Settings
    // seemed not to open.
    try { if (window.webOSSystem && webOSSystem.activate) webOSSystem.activate(); else if (window.PalmSystem && PalmSystem.activate) PalmSystem.activate(); } catch (e) {}
    closeModalQuiet(); catFocus();
  });

  /* ---------- start ---------- */
  drawCats();
  pageEl.innerHTML = lastHtml = PAGES[S.cat]();
  catFocus();
  try { wifiStatus(); btStatus(); soundStatus(); prefsStatus(); } catch (e) { /* outside webOS */ }
  onEnter(S.cat);
  setInterval(function () { if (S.cat === 'time') draw(); }, 10000);
})();
