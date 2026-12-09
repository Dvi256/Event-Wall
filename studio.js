/* Control Room for the Message Wall and the quiz.
 *
 *   studio.html                      the control room (host computer)
 *   studio.html?out=1                the output window for the LED screen or projector
 *   studio.html?out=1&only=welcome   one built-in scene on its own (used by the monitors)
 *
 * The control room tells its output window what to show through the browser itself,
 * so both have to be open in the same browser on the same computer.
 * This page never saves the wall's settings. It approves or removes notes, runs the
 * quiz and switches the big screen, all through functions the wall already has.
 */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var OUT = params.has('out');
  var ONLY = OUT ? String(params.get('only') || '') : '';
  var PIN = String(params.get('e') || params.get('wall') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64);
  var DIR = location.pathname.replace(/[^/]*$/, '');
  var CHANNEL = 'studio:' + DIR;
  var PROGRAM_KEY = 'studio_program_v1:' + DIR;
  var PREFS_KEY = 'studio_prefs_v1:' + DIR;
  var MON_W = 1280;
  var MON_H = 720;
  var DOT = ' \u00b7 ';
  var app = document.getElementById('app');

  // What the big screen can show. "page" is an existing page of the wall; no page means built in.
  var SCENES = [
    { id: 'welcome', key: '1', name: 'Welcome', hint: 'Names and the code to join', page: 'studio.html?out=1&only=welcome' },
    { id: 'wall', key: '2', name: 'Message wall', hint: 'Notes and selfies from guests', page: '?display=led' },
    { id: 'quiz', key: '3', name: 'Quiz', hint: 'Join code, then the results show', page: 'quiz.html?view=screen' },
    { id: 'thanks', key: '4', name: 'Thank you', hint: 'Closing card', page: 'studio.html?out=1&only=thanks' },
    { id: 'black', key: '5', name: 'Blackout', hint: 'A dark screen', page: '' }
  ];

  var ICONS = {
    rings: '<circle cx="9.2" cy="12" r="5.2"/><circle cx="14.8" cy="12" r="5.2"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.3h2"/>',
    screen: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
    download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
    out: '<path d="M13.5 5H19v5.5M19 5l-8 8M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    sheet: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/>',
    people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.4 3-5 6-5s5.4 1.6 6 5M16 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.8c1.9.6 3.1 2.2 3.5 4.7"/>',
    cup: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 3.5M16 6h3a3 3 0 0 1-3 3.5M12 13v4M8.5 20h7"/>',
    book: '<path d="M12 6.5C10 5 7.5 4.5 4.5 4.8v13c3-.3 5.5.2 7.5 1.7 2-1.5 4.5-2 7.5-1.7v-13c-3-.3-5.5.2-7.5 1.7zM12 6.5v13"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    next: '<path d="M9 6l6 6-6 6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>'
  };
  var CHANNELS = { pen: 'Handwritten', type: 'Typed', whatsapp: 'WhatsApp', telegram: 'Telegram' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---------- shared helpers ----------
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function byId(id) { return document.getElementById(id); }
  function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>'; }
  function sceneOf(id) { return SCENES.filter(function (s) { return s.id === id; })[0] || null; }
  function withPin(url) { return PIN ? url + (url.indexOf('?') < 0 ? '?' : '&') + 'e=' + PIN : url; }
  function pageUrl(scene) { return withPin(DIR + scene.page); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // Pictures come from guests: only image data and ordinary web or site addresses are shown.
  function safeSrc(value) {
    value = String(value || '');
    if (/^data:image\//i.test(value) || /^https?:\/\//i.test(value) || /^\/[^/\\]/.test(value)) return value;
    return '';
  }
  function qrSrc(data) {
    return 'https://api.qrserver.com/v1/create-qr-code/?size=640x640&qzone=2&color=0b1030&bgcolor=ffffff&data=' + encodeURIComponent(data);
  }
  function siteBase(state) { return ((state && state.baseUrl) || location.origin) + DIR; }
  function guestUrl(state) { return withPin(siteBase(state) + 'quiz.html?view=home'); }
  function eventInfo(state) {
    var cfg = (state && state.cfg) || {};
    return {
      names: String(cfg.names || (state && state.project && state.project.name) || ''),
      date: String(cfg.date || ''),
      guestUrl: guestUrl(state)
    };
  }

  function api(path, body) {
    var opts = body === undefined ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || 'The wall did not answer (' + res.status + ')');
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function cleanProgram(p) {
    if (!p || !sceneOf(p.live)) return null;
    var fade = Number(p.fade);
    return { live: p.live, next: sceneOf(p.next) ? p.next : '', fade: fade >= 0 && fade <= 5000 ? fade : 600, at: Number(p.at) || 0 };
  }
  function loadProgram() {
    try { return cleanProgram(JSON.parse(localStorage.getItem(PROGRAM_KEY) || 'null')); } catch (err) { return null; }
  }

  var bus = null;
  try { bus = new BroadcastChannel(CHANNEL); } catch (err) {}
  function say(message) { try { if (bus) bus.postMessage(message); } catch (err) {} }

  // The two built-in cards. Wording stays neutral, so it suits any celebration.
  function cardHtml(id, info) {
    var frame = '<div class="w-frame"></div><div class="w-inner">';
    if (id === 'thanks') {
      return frame + '<div class="w-kicker">With love and gratitude</div><h1 class="w-names">Thank you</h1>' +
        '<div class="w-rule"><i></i></div><div class="w-line">for celebrating with us</div>' +
        '<div class="w-date">' + esc(info.names) + (info.names && info.date ? DOT : '') + esc(info.date) + '</div></div>';
    }
    var url = info.guestUrl;
    return frame + '<div class="w-kicker">Welcome</div><h1 class="w-names">' + esc(info.names) + '</h1>' +
      (info.date ? '<div class="w-date">' + esc(info.date) + '</div>' : '') +
      '<div class="w-rule"><i></i></div><div class="w-row">' +
      '<div class="w-qr"><img alt="QR code for guests" src="' + esc(qrSrc(url)) + '"></div>' +
      '<div class="w-how"><b>Leave us a message</b><ol><li>Scan the code with your phone camera</li><li>Add your name</li>' +
      '<li>Write a note, add a selfie, play the quiz</li></ol>' +
      '<div class="w-link">' + esc(url.replace(/^https?:\/\//, '')) + '</div></div></div></div>';
  }

  // A handwritten note that came as pen strokes only, drawn as a small picture.
  function strokesSvg(strokes) {
    if (!Array.isArray(strokes) || !strokes.length) return '';
    var total = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    strokes.forEach(function (s) {
      ((s && s.pts) || []).forEach(function (p) {
        var x = Number(p[0]), y = Number(p[1]);
        if (!isFinite(x) || !isFinite(y)) return;
        total += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      });
    });
    if (!total) return '';
    var step = Math.max(1, Math.ceil(total / 3000));
    var w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
    var pad = Math.max(w, h) * 0.04 + 2;
    var width = (Math.max(w, h) / 110).toFixed(2);
    var paths = strokes.map(function (s) {
      var pts = (s && s.pts) || [];
      var d = '';
      for (var i = 0; i < pts.length; i += step) {
        var x = Number(pts[i][0]), y = Number(pts[i][1]);
        if (!isFinite(x) || !isFinite(y)) continue;
        d += (d ? 'L' : 'M') + (Math.round(x * 10) / 10) + ' ' + (Math.round(y * 10) / 10);
      }
      if (!d) return '';
      if (d.indexOf('L') < 0) d += 'l0.01 0';
      var color = /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#1b2a4a';
      return '<path d="' + d + '" style="fill:none;stroke:' + color + ';stroke-width:' + width + ';stroke-linecap:round;stroke-linejoin:round"/>';
    }).join('');
    var box = [minX - pad, minY - pad, w + pad * 2, h + pad * 2].map(function (n) { return n.toFixed(1); }).join(' ');
    return '<svg viewBox="' + box + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Handwritten note">' + paths + '</svg>';
  }

  // =====================================================================
  // The output window
  // =====================================================================
  function startOutput() {
    document.body.classList.add('out');
    document.title = ONLY ? 'Scene' : 'Output';
    app.innerHTML = '<div class="stage" id="stage"></div>' + (ONLY ? ''
      : '<div class="catch" id="catch"></div><div class="hint" id="hint">Move this window to the big screen, then click it for full screen</div>');
    var stage = byId('stage');
    var layers = {};
    var liveId = '';
    var swapTimer = 0;
    var first = true;
    var info = eventInfo(null);
    var infoKey = '';

    function layerFor(id) {
      if (layers[id]) return layers[id];
      var scene = sceneOf(id);
      if (!scene) return null;
      var el;
      if (id === 'welcome' || id === 'thanks') {
        el = document.createElement('div');
        el.className = 'layer welcome';
        el.innerHTML = cardHtml(id, info);
      } else if (!scene.page) {
        el = document.createElement('div');
        el.className = 'layer blackout';
      } else {
        el = document.createElement('iframe');
        el.className = 'layer';
        el.setAttribute('title', scene.name);
        el.setAttribute('tabindex', '-1');
        el.src = pageUrl(scene);
      }
      el.style.visibility = 'hidden';
      stage.appendChild(el);
      layers[id] = el;
      return el;
    }

    // The new scene fades in on top of the old one, which stays whole underneath until the fade ends.
    function show(id, fade) {
      var el = layerFor(id);
      if (!el || id === liveId) return;
      var old = layers[liveId] || null;
      liveId = id;
      clearTimeout(swapTimer);
      Object.keys(layers).forEach(function (key) {
        var other = layers[key];
        if (other === el || other === old) return;
        other.classList.remove('on');
        other.style.visibility = 'hidden';
        other.style.zIndex = '';
      });
      stage.style.setProperty('--fade', fade + 'ms');
      if (old) old.style.zIndex = '1';
      el.style.zIndex = '2';
      el.style.visibility = 'visible';
      void el.offsetWidth;
      el.classList.add('on');
      swapTimer = setTimeout(function () {
        if (!old) return;
        old.classList.remove('on');
        old.style.visibility = 'hidden';
        old.style.zIndex = '';
      }, fade + 80);
    }

    function apply(program) {
      if (!program) return;
      if (program.next) layerFor(program.next);   // loaded ahead of the take
      show(program.live, first ? 0 : program.fade);
      first = false;
    }

    function refreshInfo() {
      api('./api/state').then(function (state) {
        var next = eventInfo(state);
        var key = JSON.stringify(next);
        if (key === infoKey) return;
        infoKey = key;
        info = next;
        ['welcome', 'thanks'].forEach(function (id) { if (layers[id]) layers[id].innerHTML = cardHtml(id, info); });
      }).catch(function () {});
    }

    if (ONLY) {
      show(sceneOf(ONLY) ? ONLY : 'welcome', 0);
    } else {
      window.addEventListener('storage', function (ev) { if (ev.key === PROGRAM_KEY) apply(loadProgram()); });
      if (bus) {
        bus.onmessage = function (ev) {
          var m = ev.data || {};
          if (m.type === 'program') apply(cleanProgram(m.program));
          else if (m.type === 'who') ping();
        };
      }
      apply(loadProgram() || { live: 'welcome', next: '', fade: 0 });
      ping();
      setInterval(ping, 2000);
      window.addEventListener('pagehide', function () { say({ type: 'out-closed' }); });

      var hint = byId('hint');
      var idleTimer = 0;
      var toggleFull = function () {
        try {
          var p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
          if (p && p.catch) p.catch(function () {});
        } catch (err) {}
      };
      byId('catch').addEventListener('click', toggleFull);
      document.addEventListener('keydown', function (ev) { if (ev.key === 'f' || ev.key === 'F') toggleFull(); });
      document.addEventListener('fullscreenchange', function () { hint.classList.add('gone'); });
      setTimeout(function () { hint.classList.add('gone'); }, 9000);
      document.addEventListener('mousemove', function () {
        document.body.classList.remove('idle');
        clearTimeout(idleTimer);
        idleTimer = setTimeout(function () { document.body.classList.add('idle'); }, 2500);
      });
    }
    function ping() { say({ type: 'out', at: Date.now() }); }

    refreshInfo();
    setInterval(refreshInfo, 15000);
  }

  // =====================================================================
  // The control room
  // =====================================================================
  function startRoom() {
    document.title = 'Control Room';
    var prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (err) {}
    var stored = loadProgram();
    var P = stored || { live: 'welcome', next: 'wall', fade: 600, at: 0 };
    if (!P.next || P.next === P.live) P.next = P.live === 'wall' ? 'welcome' : 'wall';

    var S = {
      wall: null, quiz: null, host: null, hostAt: 0,
      online: !!window.WALL_ONLINE_ACTIVE, connected: null,
      filter: 'all', tab: ['quiz', 'guests', 'links'].indexOf(prefs.tab) >= 0 ? prefs.tab : 'quiz',
      armed: '', busy: false, outSeen: 0, search: '',
      liveView: prefs.liveView !== false,
      fade: [300, 600, 1200, 2000].indexOf(Number(prefs.fade)) >= 0 ? Number(prefs.fade) : 600
    };
    var outWin = null;
    var frames = {};
    var cache = {};
    var epoch = 0;          // goes up with every change made here, so an older answer is not shown over it
    var armedTimer = 0;
    var toastTimer = 0;
    var popKind = '';
    var deskTab = '';

    function savePrefs() {
      try { localStorage.setItem(PREFS_KEY, JSON.stringify({ tab: S.tab, liveView: S.liveView, fade: S.fade })); } catch (err) {}
    }
    function put(id, html) {
      if (cache[id] === html) return;
      var el = byId(id);
      if (!el) return;
      cache[id] = html;
      el.innerHTML = html;
    }
    function text(id, value) {
      var el = byId(id);
      if (el && el.textContent !== value) el.textContent = value;
    }
    function toast(message, bad) {
      var el = byId('toast');
      el.textContent = message;
      el.className = 'toast' + (bad ? ' bad' : '');
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.hidden = true; }, bad ? 6500 : 3600);
    }
    function clock(ts) {
      var d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      var time = two(d.getHours()) + ':' + two(d.getMinutes());
      return d.toDateString() === new Date().toDateString() ? time : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + time;
    }
    function initials(name) {
      var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
      return ((parts[0] || 'G').charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '')).toUpperCase();
    }

    // A button that changes something for good asks for a second press.
    function arm(key) {
      clearTimeout(armedTimer);
      if (S.armed === key) { S.armed = ''; return true; }
      S.armed = key;
      armedTimer = setTimeout(function () { S.armed = ''; paintAll(); }, 3500);
      paintAll();
      return false;
    }

    // ---------- shell ----------
    app.innerHTML =
      '<div class="room">' +
        '<header class="top">' +
          '<div class="brand"><div class="mark">' + icon('rings') + '</div><div class="brand-text"><b id="names">Control Room</b><small id="sub">Control room</small></div></div>' +
          '<div class="air" title="What the big screen shows now"><i></i><span>ON AIR</span><b id="air-name"></b></div>' +
          '<div class="actions">' +
            '<button type="button" class="act guest" data-do="guest" title="The code and the link guests use">' + icon('phone') + '<span class="t">Guest screen</span></button>' +
            '<button type="button" class="act output" id="b-output" data-do="output" title="The window for the LED screen or projector"><i class="lamp"></i>' + icon('screen') + '<span class="t">Output</span></button>' +
            '<button type="button" class="act export" data-do="export" title="Save the notes, the guest list and the quiz results">' + icon('download') + '<span class="t">Export</span></button>' +
            '<span class="conn" id="conn"><i></i><span id="conn-text">Connecting</span></span>' +
          '</div>' +
        '</header>' +
        '<main class="work">' +
          '<section class="win scenes"><div class="win-head"><h2>Scenes</h2></div><div class="win-body"><div id="scenes"></div>' +
            '<div class="scenes-foot">Click a scene to line it up, then press <kbd>Enter</kbd> to take it. Keys <kbd>1</kbd> to <kbd>5</kbd> pick a scene. <kbd>Shift</kbd> + <kbd>Enter</kbd> cuts.</div></div></section>' +
          '<div class="mid">' +
            '<div class="monitors">' +
              '<section class="win mon next"><div class="win-head"><i></i><h2>Next</h2><span class="grow"></span><b id="next-name"></b></div><div class="mon-screen" id="mon-next"></div></section>' +
              '<div class="trans">' +
                '<button type="button" class="take" id="b-take" data-do="take">TAKE<small>Enter</small></button>' +
                '<button type="button" class="cut" id="b-cut" data-do="cut">CUT</button>' +
                '<select id="fade" aria-label="How long the fade takes">' +
                  [300, 600, 1200, 2000].map(function (ms) { return '<option value="' + ms + '"' + (ms === S.fade ? ' selected' : '') + '>Fade ' + (ms / 1000) + ' s</option>'; }).join('') +
                '</select>' +
                '<button type="button" class="link" id="b-previews" data-do="previews" title="Turn the moving previews off if this computer runs slowly"></button>' +
              '</div>' +
              '<section class="win mon live"><div class="win-head"><i></i><h2>On air</h2><span class="grow"></span><b id="live-name"></b></div><div class="mon-screen" id="mon-live"></div></section>' +
            '</div>' +
            '<section class="win desk"><div class="win-head"><div class="tabs" id="tabs"></div><span class="grow"></span>' +
              '<a class="link" id="l-quiz" target="quiz-host" title="Questions and quiz settings">' + icon('out') + 'Quiz host page</a></div>' +
              '<div class="win-body" id="desk"></div></section>' +
          '</div>' +
          '<section class="win notes"><div class="win-head"><h2>Notes</h2><span class="pill num" id="notes-count">0</span><span class="grow"></span><span class="pill wait" id="notes-wait" hidden></span></div>' +
            '<div class="seg" id="seg"></div><div class="win-body" id="notes"></div><div class="notes-foot" id="notes-foot"></div></section>' +
        '</main>' +
        '<footer class="status"><div class="status-main" id="status"></div><span class="grow"></span><span id="status-links"></span><span class="num" id="clock"></span></footer>' +
      '</div><div id="frames"></div><div id="float"></div><div class="toast" id="toast" role="status" aria-live="polite" hidden></div>';
    byId('l-quiz').href = DIR + 'quiz.html?view=host';

    // ---------- the program: what is on air and what is next ----------
    function commit() {
      P.at = Date.now();
      try { localStorage.setItem(PROGRAM_KEY, JSON.stringify(P)); } catch (err) {}
      say({ type: 'program', program: P });
      paintProgram();
    }
    function setNext(id) {
      if (!sceneOf(id) || id === P.live || id === P.next) return;
      P.next = id;
      commit();
    }
    function take(fade) {
      if (!P.next || P.next === P.live) return;
      var was = P.live;
      P.live = P.next;
      P.next = was;
      P.fade = fade;
      commit();
    }

    function monCard(id, note) {
      var scene = sceneOf(id);
      if (!scene) return '<div class="mon-card"><div><small>Pick the next scene</small></div></div>';
      return '<div class="mon-card' + (scene.page ? '' : ' dark') + '"><div><b>' + esc(scene.name) + '</b><small>' + esc(note) + '</small></div></div>';
    }
    function layoutFrames() {
      var want = {};
      if (S.liveView) {
        want[P.live] = 'mon-live';
        if (P.next && P.next !== P.live) want[P.next] = 'mon-next';
      }
      Object.keys(frames).forEach(function (id) {
        if (want[id]) return;
        frames[id].remove();
        delete frames[id];
      });
      Object.keys(want).forEach(function (id) {
        var scene = sceneOf(id);
        if (!scene || !scene.page) return;
        var frame = frames[id];
        if (!frame) {
          frame = document.createElement('iframe');
          frame.setAttribute('title', scene.name + ' preview');
          frame.setAttribute('tabindex', '-1');
          frame.setAttribute('aria-hidden', 'true');
          frame.style.width = MON_W + 'px';
          frame.style.height = MON_H + 'px';
          frame.src = pageUrl(scene);
          byId('frames').appendChild(frame);
          frames[id] = frame;
        }
        var r = byId(want[id]).getBoundingClientRect();
        var k = r.width / MON_W;
        if (!(k > 0)) return;
        frame.style.transform = 'translate(' + r.left.toFixed(2) + 'px,' + r.top.toFixed(2) + 'px) scale(' + k.toFixed(5) + ')';
        frame.style.clipPath = 'inset(0 round 0 0 ' + (10 / k).toFixed(1) + 'px ' + (10 / k).toFixed(1) + 'px)';
        frame.style.visibility = 'visible';
      });
    }
    function paintProgram() {
      var live = sceneOf(P.live), next = sceneOf(P.next);
      var idle = !next || P.next === P.live;
      text('air-name', live ? live.name : '');
      text('live-name', live ? live.name : '');
      text('next-name', idle ? '' : next.name);
      byId('b-take').disabled = idle;
      byId('b-cut').disabled = idle;
      text('b-previews', S.liveView ? 'Previews on' : 'Previews off');
      var note = S.liveView ? 'Loading' : 'Preview off';
      put('mon-live', monCard(P.live, live && live.page ? note : 'The screen is dark'));
      put('mon-next', idle ? monCard('', '') : monCard(P.next, next.page ? note : 'The screen goes dark'));
      paintScenes();
      layoutFrames();
    }

    // ---------- scenes ----------
    function counts() {
      var list = (S.wall && S.wall.messages) || [];
      var waiting = 0;
      list.forEach(function (m) { if (m.status === 'pending') waiting += 1; });
      return { all: list.length, waiting: waiting, live: list.length - waiting };
    }
    function quizShort(q) {
      if (q.mode !== 'open') return 'Live quiz: ' + q.status;
      if (q.status === 'play') return 'Open: ' + (q.playing || 0) + ' started';
      if (q.status === 'show') return 'Results show is running';
      if (q.status === 'closed') return 'Closed to answers';
      return 'Not open yet';
    }
    function sceneHint(scene) {
      if (scene.id === 'wall' && S.wall) return plural(counts().live, 'note on the wall', 'notes on the wall');
      if (scene.id === 'quiz' && S.quiz) return quizShort(S.quiz);
      return scene.hint;
    }
    function paintScenes() {
      put('scenes', SCENES.map(function (scene) {
        var live = scene.id === P.live;
        var next = !live && scene.id === P.next;
        return '<button type="button" class="scene' + (live ? ' live' : next ? ' next' : '') + '" data-scene="' + scene.id + '"' +
          ' title="' + (live ? 'On the big screen now' : 'Click to line it up, double-click to put it on air') + '">' +
          '<span class="key">' + scene.key + '</span><span><b>' + esc(scene.name) + '</b><small>' + esc(sceneHint(scene)) + '</small></span>' +
          '<span class="tag">' + (live ? 'ON AIR' : next ? 'NEXT' : '') + '</span></button>';
      }).join(''));
    }

    // ---------- notes ----------
    function sortedNotes() {
      var list = ((S.wall && S.wall.messages) || []).slice();
      if (S.filter === 'waiting') list = list.filter(function (m) { return m.status === 'pending'; });
      if (S.filter === 'live') list = list.filter(function (m) { return m.status !== 'pending'; });
      // Waiting notes come first, oldest first. The rest follow, newest first.
      return list.sort(function (a, b) {
        var aw = a.status === 'pending', bw = b.status === 'pending';
        if (aw !== bw) return aw ? -1 : 1;
        return aw ? (a.ts || 0) - (b.ts || 0) : (b.ts || 0) - (a.ts || 0);
      });
    }
    function noteView(m) {
      var name = m.name || 'A guest';
      var waiting = m.status === 'pending';
      var armed = S.armed === 'note:' + m.id;
      var selfie = safeSrc(m.selfie);
      var body;
      if (m.channel === 'pen') {
        var ink = safeSrc(m.inkImg);
        var drawn = ink ? '' : strokesSvg(m.strokes);
        body = ink ? '<div class="ink"><img alt="Handwritten note" loading="lazy" decoding="async" src="' + esc(ink) + '"></div>'
          : drawn ? '<div class="ink">' + drawn + '</div>' : '<p>Handwritten note</p>';
      } else {
        body = '<p>' + esc(m.text || '') + '</p>';
      }
      return {
        cls: 'note' + (waiting ? ' waiting' : ''),
        html: '<div class="ava">' + (selfie ? '<img alt="" loading="lazy" decoding="async" src="' + esc(selfie) + '">' : esc(initials(name))) + '</div>' +
          '<div><div class="note-top"><b>' + esc(name) + '</b>' + (waiting ? '<span class="chip wait">Waiting</span>' : '') + '<time>' + esc(clock(m.ts)) + '</time></div>' + body +
          '<div class="note-foot">' + (waiting ? '' : '<span class="chip on">On the wall</span>') +
          '<span class="chip">' + esc(CHANNELS[m.channel] || 'Note') + '</span>' + (selfie ? '<span class="chip">Selfie</span>' : '') +
          (waiting ? '<button type="button" class="mini ok" data-do="note-ok" data-id="' + esc(m.id) + '">' + icon('check') + 'Approve</button>' : '') +
          '<button type="button" class="mini del' + (armed ? ' sure' : '') + '" data-do="note-del" data-id="' + esc(m.id) + '" title="Remove this note" aria-label="Remove this note">' +
          (armed ? 'Press again to remove' : icon('trash')) + '</button></div></div>'
      };
    }
    // Only the notes that changed are touched, so the list never jumps while it is being read.
    function paintNotes() {
      var c = counts();
      var box = byId('notes');
      text('notes-count', String(c.all));
      var wait = byId('notes-wait');
      wait.hidden = !c.waiting;
      text('notes-wait', c.waiting + ' waiting');
      put('seg', [['all', 'All', c.all], ['waiting', 'Waiting', c.waiting], ['live', 'On the wall', c.live]].map(function (f) {
        return '<button type="button" data-filter="' + f[0] + '"' + (S.filter === f[0] ? ' class="on"' : '') + '>' + f[1] + ' ' + f[2] + '</button>';
      }).join(''));

      var all = sortedNotes();
      var list = all.slice(0, 300);
      var old = box._nodes || {};
      var nodes = {};
      var prev = null;
      list.forEach(function (m) {
        var key = String(m.id);
        var view = noteView(m);
        var node = old[key];
        if (!node) { node = document.createElement('article'); node._html = ''; }
        if (node.className !== view.cls) node.className = view.cls;
        if (node._html !== view.html) { node.innerHTML = view.html; node._html = view.html; }
        var want = prev ? prev.nextSibling : box.firstChild;
        if (node !== want) box.insertBefore(node, want);
        prev = node;
        nodes[key] = node;
      });
      Object.keys(old).forEach(function (key) { if (!nodes[key]) old[key].remove(); });
      box._nodes = nodes;

      var tail = box._tail;
      if (!tail) { tail = box._tail = document.createElement('p'); tail.className = 'empty'; }
      var line = !S.wall ? 'Loading the notes'
        : !all.length ? (S.filter === 'waiting' ? 'No notes are waiting for approval.' : 'No notes yet. They appear here as guests send them.')
        : all.length > list.length ? 'Showing the first 300. Use Export for the full list.' : '';
      if (line) { tail.textContent = line; box.appendChild(tail); } else if (tail.parentNode) tail.remove();

      var approval = !(S.wall && S.wall.cfg && S.wall.cfg.moderation === false);
      var armedAll = S.armed === 'approve-all';
      put('notes-foot', '<span>' + (approval ? 'New notes wait for your approval.' : 'Approval is off: notes go straight to the wall.') + '</span>' +
        (c.waiting ? '<button type="button" class="btn primary" data-do="approve-all">' + (armedAll ? 'Press again to approve ' + c.waiting : 'Approve all ' + c.waiting) + '</button>' : ''));
    }
    function noteAction(action, id) {
      if (S.busy) return;
      S.busy = true;
      api('./api/message-action', { action: action, id: id }).then(function (state) {
        epoch += 1;
        S.wall = state;
        if (action === 'approve-all') toast('All waiting notes are on the wall.');
      }, function (err) { toast(err.message, true); }).then(function () { S.busy = false; paintAll(); });
    }

    // ---------- the desk: quiz, guests, links ----------
    function showLabel(show) {
      var n = (show.index || 0) + 1;
      if (show.kind === 'votes') return 'question ' + n + ', the votes';
      if (show.kind === 'answer') return 'question ' + n + ', the answer';
      if (show.kind === 'highlights') return 'highlights';
      if (show.kind === 'final') return 'the final leaderboard';
      return 'opening';
    }
    function quizLine(q) {
      if (!q) return { cls: '', title: 'Loading the quiz', sub: '' };
      if (q.mode !== 'open') return { cls: q.status === 'idle' ? '' : 'play', title: 'Live quiz: ' + q.status, sub: 'A live quiz is run question by question from the quiz host page.' };
      if (q.status === 'play') return { cls: 'play', title: 'The quiz is open', sub: 'Guests play on their phones, each at their own pace. Nobody sees answers or scores until you start the results show.' };
      if (q.status === 'closed') return { cls: 'closed', title: 'The quiz is closed', sub: 'No more answers come in. Start the results show when the room is ready, or open the quiz again.' };
      if (q.status === 'show') {
        var show = q.show || {};
        return { cls: 'show', title: 'Results show: ' + showLabel(show), sub: 'Step ' + ((show.step || 0) + 1) + ' of ' + ((show.last || 0) + 1) + '. The Quiz scene shows each step on the big screen.' };
      }
      return { cls: '', title: 'The quiz has not opened yet', sub: 'Open it once guests are signing in. ' + plural(q.total || 0, 'question is', 'questions are') + ' ready.' };
    }
    function qButton(act, label, cls, iconName) {
      var armed = S.armed === 'q:' + act;
      return '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-do="quiz" data-act="' + act + '">' + (iconName && !armed ? icon(iconName) : '') + (armed ? 'Press again to confirm' : label) + '</button>';
    }
    function paintQuiz() {
      var q = S.quiz;
      var line = quizLine(q);
      put('q-head', '<div class="q-state ' + line.cls + '"><i></i><b>' + esc(line.title) + '</b></div><p class="q-sub">' + esc(line.sub) + '</p>');
      if (!q) return;
      var open = q.mode === 'open';
      var tiles = open
        ? [[q.players, 'Signed in'], [q.playing, 'Started'], [q.finished, 'Finished'], [q.answers, 'Answers']]
        : [[q.players, 'Signed in'], [q.total, 'Questions']];
      put('q-stats', tiles.map(function (t) { return '<div class="stat"><b>' + Number(t[0] || 0).toLocaleString('en-US') + '</b><span>' + t[1] + '</span></div>'; }).join(''));

      var buttons = '';
      if (!open) buttons = '<a class="btn primary" target="quiz-host" href="' + esc(DIR + 'quiz.html?view=host') + '">' + icon('out') + 'Open the quiz host page</a>';
      else if (q.status === 'play') buttons = qButton('show', 'Start the results show', 'gold', 'play') + qButton('close', 'Close the quiz', '', 'stop');
      else if (q.status === 'closed') buttons = qButton('show', 'Start the results show', 'gold', 'play') + qButton('open', 'Open the quiz again', '', '');
      else if (q.status === 'show') {
        var show = q.show || {};
        buttons = qButton('show-back', 'Back', '', 'back') + qButton('show-next', 'Next step', 'primary', 'next') +
          qButton('show-auto', show.auto ? 'Auto steps: on' : 'Auto steps: off', '', '') + qButton('show-exit', 'End the show', 'warn', 'stop');
      } else buttons = qButton('open', 'Open the quiz to guests', 'primary', 'play');
      put('q-actions', buttons);

      var extra = '';
      var h = S.host;
      if (h && h.sample) extra += '<div class="note-line">These are the sample questions. Put in the real ones on the quiz host page before the event.</div>';
      var broken = h && Array.isArray(h.problems) ? h.problems.filter(Boolean).length : 0;
      if (broken) extra += '<div class="note-line">' + plural(broken, 'question needs', 'questions need') + ' fixing on the quiz host page before the quiz can open.</div>';
      var board = (h && h.leaderboard) || [];
      if (board.length) {
        extra += '<div class="lead"><h3>Leading now (only you see this)</h3>' + board.slice(0, 5).map(function (row, i) {
          return '<div><span>' + (i + 1) + '</span><b>' + esc(row.name) + '</b><em>' + Number(row.points || 0).toLocaleString('en-US') + ' pts</em></div>';
        }).join('') + '</div>';
      }
      put('q-extra', extra);
    }
    function paintGuests() {
      var all = (S.host && S.host.guestList) || [];
      var find = S.search.trim().toLowerCase();
      var list = all.slice().sort(function (a, b) { return new Date(b.at).getTime() - new Date(a.at).getTime(); });
      if (find) list = list.filter(function (g) { return (String(g.name) + ' ' + String(g.phone || '')).toLowerCase().indexOf(find) >= 0; });
      text('g-count', !S.host ? 'Loading' : find ? plural(list.length, 'guest', 'guests') + ' found of ' + all.length : plural(all.length, 'guest has', 'guests have') + ' signed in');
      put('g-list', list.length ? list.slice(0, 200).map(function (g) {
        return '<div class="guest-row"><b>' + esc(g.name) + '</b><span>' + esc(g.phone || '') + '</span><time>' + esc(clock(g.at)) + '</time></div>';
      }).join('') + (list.length > 200 ? '<p class="empty">Showing 200. Type a name to find a guest, or use Export for the full list.</p>' : '')
        : '<p class="empty">' + (!S.host ? 'Loading the guest list' : find ? 'No guest matches that.' : 'Nobody has signed in yet.') + '</p>');
    }
    function linkRows() {
      var base = siteBase(S.wall);
      var here = location.origin + DIR;
      return [
        ['Guests', 'One code at arrival: sign-in, notes and quiz', guestUrl(S.wall)],
        ['Wall display on its own', 'For a second screen that only shows the notes', withPin(base + '?display=led')],
        ['Quiz screen on its own', 'For a second screen that only shows the quiz', withPin(base + 'quiz.html?view=screen')],
        ['Quiz host page', 'Questions, prizes and quiz settings', here + 'quiz.html?view=host'],
        ['Classic host page', 'The wall settings: look, layout, channels', here + (S.online ? '?host=1' : '')]
      ];
    }
    function paintLinks() {
      put('l-list', linkRows().map(function (row) {
        return '<div class="link-row"><div><b>' + esc(row[0]) + '</b><small>' + esc(row[1]) + '</small><span class="url">' + esc(row[2]) + '</span></div>' +
          '<div class="row"><button type="button" class="mini" data-do="copy" data-copy="' + esc(row[2]) + '">' + icon('copy') + 'Copy</button>' +
          '<button type="button" class="mini" data-do="open" data-url="' + esc(row[2]) + '">' + icon('out') + 'Open</button></div></div>';
      }).join(''));
    }
    function paintDesk() {
      put('tabs', [['quiz', 'Quiz'], ['guests', 'Guests'], ['links', 'Links']].map(function (t) {
        return '<button type="button" class="tab' + (S.tab === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>';
      }).join(''));
      if (deskTab !== S.tab) {
        deskTab = S.tab;
        ['q-head', 'q-stats', 'q-actions', 'q-extra', 'g-list', 'l-list'].forEach(function (id) { delete cache[id]; });
        byId('desk').innerHTML = S.tab === 'guests'
          ? '<div class="row"><input class="field" id="guest-search" type="search" placeholder="Find a guest by name or phone" autocomplete="off" spellcheck="false"><span class="q-sub" id="g-count" style="margin:0"></span></div><div class="guests" id="g-list"></div>'
          : S.tab === 'links' ? '<div id="l-list"></div>'
          : '<div id="q-head"></div><div class="stats" id="q-stats"></div><div class="row" id="q-actions"></div><div id="q-extra"></div>';
        if (S.tab === 'guests') byId('guest-search').value = S.search;
      }
      if (S.tab === 'guests') paintGuests();
      else if (S.tab === 'links') paintLinks();
      else paintQuiz();
    }
    function quizAction(action) {
      if (S.busy) return;
      if ((action === 'close' || action === 'show-exit') && !arm('q:' + action)) return;
      S.busy = true;
      var body = { action: action };
      if (S.quiz && S.quiz.show) body.from = S.quiz.show.step;
      api('./api/quiz/host', body).then(function (view) {
        epoch += 1;
        S.quiz = view;
        S.host = view;
        S.hostAt = Date.now();
        if (action === 'open') toast('The quiz is open. Guests can play now.');
        if (action === 'show' && P.live !== 'quiz') {
          if (P.next !== 'quiz') { P.next = 'quiz'; commit(); }
          toast('The results show is ready. Press TAKE to put the quiz on the big screen.');
        }
      }, function (err) { toast(err.message, true); }).then(function () { S.busy = false; paintAll(); });
    }

    // ---------- top bar, status bar ----------
    function outputOpen() {
      if (Date.now() - S.outSeen < 5000) return true;
      try { return !bus && !!outWin && !outWin.closed; } catch (err) { return false; }
    }
    function paintTop() {
      var info = eventInfo(S.wall);
      var project = (S.wall && S.wall.project && S.wall.project.name) || '';
      text('names', info.names || 'Control Room');
      text('sub', 'Control room' + (project && project !== info.names ? DOT + project : '') + (S.online ? DOT + 'online' : ''));
      var conn = byId('conn');
      conn.className = 'conn' + (S.connected === false ? ' off' : '');
      text('conn-text', S.connected === null ? 'Connecting' : S.connected ? 'Connected' : 'Reconnecting');
      byId('b-output').classList.toggle('is-open', outputOpen());
    }
    function paintStatus() {
      var c = counts();
      var q = S.quiz;
      put('status',
        '<span>Notes <b>' + c.live + '</b> on the wall' + (c.waiting ? ', <b>' + c.waiting + '</b> waiting' : '') + '</span>' +
        '<span>Guests <b>' + (q ? Number(q.players || 0) : 0) + '</b> signed in</span>' +
        '<span>Quiz <b>' + esc(q ? quizShort(q).toLowerCase() : 'loading') + '</b></span>' +
        '<span>Output window <b>' + (outputOpen() ? 'open' : 'closed') + '</b></span>');
      put('status-links', '<a href="' + esc(DIR + (S.online ? '?host=1' : '')) + '" target="wall-host">Classic host page</a>' +
        (S.online ? DOT + '<a href="?signout=1">Sign out</a>' : ''));
    }
    function paintAll() {
      paintTop();
      paintScenes();
      paintNotes();
      paintDesk();
      paintStatus();
    }

    // ---------- pop-ups ----------
    function closePop() {
      popKind = '';
      byId('float').innerHTML = '';
    }
    function openPop(kind, anchor, html) {
      var r = anchor.getBoundingClientRect();
      var el = document.createElement('div');
      el.className = 'pop';
      el.setAttribute('role', 'dialog');
      el.style.top = Math.round(r.bottom + 8) + 'px';
      el.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
      el.innerHTML = html;
      var host = byId('float');
      host.innerHTML = '';
      host.appendChild(el);
      popKind = kind;
    }
    function popGuest(anchor) {
      var url = guestUrl(S.wall);
      var local = /^https?:\/\/(localhost|127\.|\[::1\])/i.test(url);
      openPop('guest', anchor, '<h3>Guests join here</h3><p>One code for the sign-in, the notes and the quiz. It is also on the Welcome scene.</p>' +
        '<div class="qr"><img alt="QR code for guests" src="' + esc(qrSrc(url)) + '"></div><span class="url">' + esc(url) + '</span>' +
        (local ? '<p>Phones cannot open this address. Connect this computer to the venue network first.</p>' : '') +
        '<div class="row"><button type="button" class="btn primary" data-do="copy" data-copy="' + esc(url) + '">' + icon('copy') + 'Copy the link</button>' +
        '<button type="button" class="btn" data-do="open" data-url="' + esc(url) + '">' + icon('out') + 'Open guest page</button></div>');
    }
    function menuItem(act, iconName, title, sub) {
      return '<button type="button" class="menu-item" data-do="' + act + '"><i>' + icon(iconName) + '</i><span><b>' + title + '</b><small>' + sub + '</small></span></button>';
    }
    function popExport(anchor) {
      openPop('export', anchor, '<h3>Export</h3><p>Files are saved on this computer.</p>' +
        menuItem('x-notes', 'sheet', 'Notes', 'Every note as a spreadsheet file') +
        menuItem('x-guests', 'people', 'Guest list', 'Names and phone numbers of signed-in guests') +
        menuItem('x-quiz', 'cup', 'Quiz results', 'The full leaderboard') +
        menuItem('x-book', 'book', 'Keepsake book', 'A page of every note on the wall, to print or save as PDF'));
    }
    function openOutput() {
      var existing = null;
      try { if (outWin && !outWin.closed) existing = outWin; } catch (err) {}
      if (!existing && Date.now() - S.outSeen < 5000) {
        try { existing = window.open('', 'studio-output'); } catch (err) {}
        // An output page opened by hand has no window name: the line above then made an empty window.
        try {
          if (existing && existing.location.href === 'about:blank') {
            existing.close();
            toast('The output window is already open in another tab or window.');
            return;
          }
        } catch (err) {}
      }
      if (existing) {
        outWin = existing;
        try { existing.focus(); } catch (err) {}
        toast('The output window is already open. Click it for full screen.');
        return;
      }
      outWin = window.open(withPin(DIR + 'studio.html?out=1'), 'studio-output', 'popup=yes,width=1280,height=720,left=120,top=80');
      if (!outWin) { toast('The browser blocked the output window. Allow pop-ups for this page, then press Output again.', true); return; }
      try { outWin.focus(); } catch (err) {}
      toast('Output window opened. Drag it to the big screen, then click it for full screen.');
    }
    function copyText(value) {
      var done = function () { toast('Copied'); };
      var manual = function () {
        var ta = document.createElement('textarea');
        ta.value = value;
        ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (err) { toast('Could not copy. Select the link and press Ctrl+C.', true); }
        ta.remove();
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(value).then(done, manual);
      else manual();
    }

    // ---------- exports ----------
    function csvCell(value) {
      value = String(value == null ? '' : value);
      if (/^[=+\-@\t\r]/.test(value)) value = "'" + value;   // a spreadsheet must never run a guest's text as a formula
      return '"' + value.replace(/"/g, '""') + '"';
    }
    function phoneCell(value) {
      var phone = String(value == null ? '' : value).trim();
      return /^[0-9+ ()-]{3,24}$/.test(phone) ? '"=""' + phone + '"""' : csvCell(phone);
    }
    function stamp(ts) {
      var d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
    }
    function saveCsv(kind, rows) {
      var id = (S.wall && S.wall.project && S.wall.project.id) || 'wall';
      var blob = new Blob(['\ufeff' + rows.map(function (row) { return row.map(function (cell) { return cell && cell.phone !== undefined ? phoneCell(cell.phone) : csvCell(cell); }).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = kind + '-' + String(id).replace(/[^a-z0-9-]/gi, '') + '-' + stamp(Date.now()).slice(0, 10) + '.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      toast('Saved ' + a.download);
    }
    function exportNotes() {
      var list = ((S.wall && S.wall.messages) || []).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      if (!list.length) return toast('There are no notes to export yet.');
      saveCsv('notes', [['Time', 'Name', 'Sent by', 'Status', 'Message', 'Selfie']].concat(list.map(function (m) {
        return [stamp(m.ts), m.name || 'A guest', CHANNELS[m.channel] || '', m.status === 'pending' ? 'Waiting' : 'On the wall',
          m.channel === 'pen' ? '(handwritten note)' : (m.text || ''), m.selfie ? 'Yes' : 'No'];
      })));
    }
    function withHost(then) {
      api('./api/quiz/state', { role: 'host' }).then(function (view) {
        S.host = view;
        S.hostAt = Date.now();
        then(view);
      }, function (err) { toast(err.message, true); });
    }
    function exportGuests() {
      withHost(function (view) {
        var list = (view.guestList || []).slice().sort(function (a, b) { return new Date(a.at).getTime() - new Date(b.at).getTime(); });
        if (!list.length) return toast('Nobody has signed in yet.');
        saveCsv('guests', [['Name', 'Phone', 'Signed in']].concat(list.map(function (g) { return [g.name, { phone: g.phone || '' }, stamp(g.at)]; })));
      });
    }
    function exportQuiz() {
      withHost(function (view) {
        var board = view.leaderboard || [];
        if (!board.length) return toast('There are no quiz results yet.');
        saveCsv('quiz-results', [['Place', 'Name', 'Points', 'Correct answers', 'Phone']].concat(board.map(function (row, i) {
          return [i + 1, row.name, row.points || 0, row.correct || 0, { phone: row.phone || '' }];
        })));
      });
    }
    function openBook() {
      var notes = ((S.wall && S.wall.messages) || []).filter(function (m) { return m.status !== 'pending'; })
        .sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      if (!notes.length) return toast('There are no notes on the wall yet.');
      var win = window.open('', 'keepsake-book');
      if (!win) return toast('The browser blocked the new window. Allow pop-ups for this page and try again.', true);
      var info = eventInfo(S.wall);
      var abs = function (value) {
        value = safeSrc(value);
        if (!value) return '';
        try { return new URL(value, location.href).href; } catch (err) { return ''; }
      };
      var cards = notes.map(function (m) {
        var ink = abs(m.inkImg), selfie = abs(m.selfie), body;
        if (m.channel === 'pen') body = ink ? '<img class="ink" alt="Handwritten note" src="' + esc(ink) + '">' : strokesSvg(m.strokes);
        else body = '<p>' + esc(m.text || '') + '</p>';
        return '<article>' + (selfie ? '<img class="selfie" alt="" src="' + esc(selfie) + '">' : '') + body + '<footer>' + esc(m.name || 'A guest') + '</footer></article>';
      }).join('');
      var css = '@page{margin:14mm}*{box-sizing:border-box}body{margin:0;background:#f6f1e6;color:#1a2247;font:15px/1.5 "Segoe UI",system-ui,sans-serif}' +
        '.print{position:fixed;right:20px;top:20px;padding:10px 18px;border:0;border-radius:999px;background:#1a2247;color:#f6e7c3;font:inherit;font-weight:600;cursor:pointer}' +
        'header{min-height:92vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px 24px;break-after:page}' +
        'header small{letter-spacing:.42em;text-transform:uppercase;color:#a8843f;font-size:13px}' +
        'header h1{margin:18px 0 8px;font:italic 600 clamp(44px,8vw,92px)/1.05 "Cormorant Garamond",Georgia,serif}' +
        'header p{margin:0;letter-spacing:.3em;text-transform:uppercase;font-size:13px;color:#55608c}' +
        'header i{display:block;width:180px;height:1px;margin:30px 0;background:linear-gradient(90deg,transparent,#c39d54,transparent)}' +
        'main{columns:3 260px;column-gap:18px;padding:24px;max-width:1200px;margin:0 auto}' +
        'article{break-inside:avoid;margin:0 0 18px;padding:18px;background:#fffdf8;border:1px solid #e6dcc6;border-radius:10px}' +
        'article p{margin:0;font:500 21px/1.35 "Cormorant Garamond",Georgia,serif;overflow-wrap:anywhere}' +
        'article .ink,article svg{display:block;width:100%;max-height:240px;object-fit:contain}' +
        'article .selfie{display:block;width:100%;max-height:260px;object-fit:cover;border-radius:7px;margin-bottom:12px}' +
        'article footer{margin-top:12px;padding-top:10px;border-top:1px solid #eadfc8;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#a8843f}' +
        '@media print{body{background:#fff}.print{display:none}main{columns:2;padding:0}}';
      win.document.open();
      win.document.write('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Keepsake book</title>' +
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&display=swap">' +
        '<style>' + css + '</style></head><body><button class="print" type="button" onclick="window.print()">Print or save as PDF</button>' +
        '<header><small>Notes from our guests</small><h1>' + esc(info.names || 'Our celebration') + '</h1>' + (info.date ? '<p>' + esc(info.date) + '</p>' : '') +
        '<i></i><p>' + plural(notes.length, 'note', 'notes') + '</p></header><main>' + cards + '</main></body></html>');
      win.document.close();
    }

    // ---------- clicks and keys ----------
    app.addEventListener('click', function (ev) {
      var target = ev.target.closest('[data-do],[data-scene],[data-tab],[data-filter]');
      var act = target ? target.getAttribute('data-do') : '';
      // After a mouse click the button lets go of the keyboard, so Enter stays the TAKE key.
      if (ev.detail > 0 && document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
      if (!ev.target.closest('.pop') && act !== 'guest' && act !== 'export') closePop();
      if (!target) return;

      if (target.hasAttribute('data-scene')) {
        var id = target.getAttribute('data-scene');
        if (ev.detail >= 2 && id !== P.live) { P.next = id; take(S.fade); } else setNext(id);
        return;
      }
      if (target.hasAttribute('data-tab')) { S.tab = target.getAttribute('data-tab'); S.hostAt = 0; savePrefs(); paintDesk(); return; }
      if (target.hasAttribute('data-filter')) { S.filter = target.getAttribute('data-filter'); byId('notes').scrollTop = 0; paintNotes(); return; }

      if (act === 'guest') { if (popKind === 'guest') closePop(); else popGuest(target); }
      else if (act === 'export') { if (popKind === 'export') closePop(); else popExport(target); }
      else if (act === 'output') openOutput();
      else if (act === 'take') take(S.fade);
      else if (act === 'cut') take(0);
      else if (act === 'previews') { S.liveView = !S.liveView; savePrefs(); paintProgram(); }
      else if (act === 'copy') copyText(target.getAttribute('data-copy'));
      else if (act === 'open') window.open(target.getAttribute('data-url'), '_blank');
      else if (act === 'note-ok') noteAction('approve', target.getAttribute('data-id'));
      else if (act === 'note-del') { var note = target.getAttribute('data-id'); if (arm('note:' + note)) noteAction('delete', note); }
      else if (act === 'approve-all') { if (arm('approve-all')) noteAction('approve-all'); }
      else if (act === 'quiz') quizAction(target.getAttribute('data-act'));
      else if (act === 'x-notes') { closePop(); exportNotes(); }
      else if (act === 'x-guests') { closePop(); exportGuests(); }
      else if (act === 'x-quiz') { closePop(); exportQuiz(); }
      else if (act === 'x-book') { closePop(); openBook(); }
    });
    app.addEventListener('input', function (ev) {
      if (ev.target.id === 'guest-search') { S.search = ev.target.value; paintGuests(); }
    });
    app.addEventListener('change', function (ev) {
      if (ev.target.id === 'fade') { S.fade = Number(ev.target.value) || 600; savePrefs(); ev.target.blur(); }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { closePop(); return; }
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
      var tag = ev.target && ev.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
      var scene = SCENES.filter(function (s) { return s.key === ev.key; })[0];
      if (scene) { ev.preventDefault(); setNext(scene.id); return; }
      if (ev.key === 'Enter') { ev.preventDefault(); take(ev.shiftKey ? 0 : S.fade); }
    });
    window.addEventListener('resize', function () { closePop(); layoutFrames(); });
    if (window.ResizeObserver) new ResizeObserver(layoutFrames).observe(byId('mon-live'));
    window.addEventListener('storage', function (ev) {
      if (ev.key !== PROGRAM_KEY) return;
      var other = loadProgram();
      if (other && other.at > P.at) { P = other; if (!P.next) P.next = P.live; paintProgram(); }
    });
    if (bus) {
      bus.onmessage = function (ev) {
        var m = ev.data || {};
        if (m.type === 'out') S.outSeen = Date.now();
        else if (m.type === 'out-closed') S.outSeen = 0;
        else return;
        paintTop();
        paintStatus();
      };
    }

    // ---------- keeping up with the wall ----------
    function poll() {
      var mine = epoch;
      var wantHost = !S.host || Date.now() - S.hostAt > (S.tab === 'guests' ? 6000 : 12000);
      var good = 0;
      var jobs = [
        api('./api/state').then(function (state) { good += 1; if (mine === epoch) S.wall = state; }),
        api('./api/quiz/state', { role: wantHost ? 'host' : 'screen' }).then(function (view) {
          good += 1;
          if (mine !== epoch) return;
          S.quiz = view;
          if (wantHost) { S.host = view; S.hostAt = Date.now(); }
        })
      ];
      Promise.all(jobs.map(function (job) { return job.catch(function () {}); })).then(function () {
        S.connected = good > 0;
        paintAll();
        setTimeout(poll, S.online ? 5000 : 3000);
      });
    }
    function tick() {
      var d = new Date();
      text('clock', two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()));
      paintTop();
      paintStatus();
    }
    function begin() {
      if (!stored) commit();
      say({ type: 'who' });
      poll();
      tick();
      setInterval(tick, 1000);
    }

    paintProgram();
    paintAll();
    if (S.online) begin();
    else {
      // On the local wall only the host computer may run the room.
      api('./api/projects').then(begin, function (err) {
        if (err.status !== 403) return begin();
        var el = document.createElement('div');
        el.className = 'blocker';
        el.innerHTML = '<div><h1>The control room runs on the host computer</h1><p>Open this page on the computer that runs the wall. Guests use the guest page.</p>' +
          '<a class="btn primary" href="' + esc(withPin(DIR + 'quiz.html?view=home')) + '">Go to the guest page</a></div>';
        document.body.appendChild(el);
      });
    }
  }

  if (OUT) startOutput();
  else startRoom();
})();
