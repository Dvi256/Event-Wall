/* Control Room for the Message Wall and the quiz.
 *
 *   studio.html                      the control room (host computer)
 *   studio.html?out=1                the output window for the LED screen or projector
 *   studio.html?out=1&only=welcome   one built-in scene on its own (used by the monitors)
 *
 * The control room tells its output window what to show through the browser itself,
 * so both have to be open in the same browser on the same computer.
 * The scan window patches only its own settings. Note moderation, the quiz
 * and the programme keep their separate controls.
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

  // Interface icons on a 16 px grid, from the Showave control icon set.
  var ICONS = {
    plus: '<path d="M8 3.25v9.5M3.25 8h9.5"/>',
    undock: '<path d="M7 2.75H3.75a1 1 0 0 0-1 1v8.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1V9M9.5 2.75h3.75V6.5M13.25 2.75 7.75 8.25"/>',
    close: '<path d="m4.25 4.25 7.5 7.5m0-7.5-7.5 7.5"/>',
    options: '<circle cx="8" cy="3.25" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="12.75" r="1.2" fill="currentColor" stroke="none"/>',
    down: '<path d="m4.25 6.25 3.75 3.75 3.75-3.75"/>',
    up: '<path d="m4.25 9.75 3.75-3.75 3.75 3.75"/>',
    left: '<path d="m9.75 4.25-3.75 3.75 3.75 3.75"/>',
    right: '<path d="m6.25 4.25 3.75 3.75-3.75 3.75"/>',
    gear: '<path d="M6.71 3.17L6.89 1.34A6.75 6.75 0 0 1 9.11 1.34L9.29 3.17A5 5 0 0 1 11.54 4.46L13.21 3.71A6.75 6.75 0 0 1 14.32 5.64L12.83 6.71A5 5 0 0 1 12.83 9.29L14.32 10.36A6.75 6.75 0 0 1 13.21 12.29L11.54 11.54A5 5 0 0 1 9.29 12.83L9.11 14.66A6.75 6.75 0 0 1 6.89 14.66L6.71 12.83A5 5 0 0 1 4.46 11.54L2.79 12.29A6.75 6.75 0 0 1 1.68 10.36L3.17 9.29A5 5 0 0 1 3.17 6.71L1.68 5.64A6.75 6.75 0 0 1 2.79 3.71L4.46 4.46A5 5 0 0 1 6.71 3.17Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><path d="M6.71 3.17L6.89 1.34A6.75 6.75 0 0 1 9.11 1.34L9.29 3.17A5 5 0 0 1 11.54 4.46L13.21 3.71A6.75 6.75 0 0 1 14.32 5.64L12.83 6.71A5 5 0 0 1 12.83 9.29L14.32 10.36A6.75 6.75 0 0 1 13.21 12.29L11.54 11.54A5 5 0 0 1 9.29 12.83L9.11 14.66A6.75 6.75 0 0 1 6.89 14.66L6.71 12.83A5 5 0 0 1 4.46 11.54L2.79 12.29A6.75 6.75 0 0 1 1.68 10.36L3.17 9.29A5 5 0 0 1 3.17 6.71L1.68 5.64A6.75 6.75 0 0 1 2.79 3.71L4.46 4.46A5 5 0 0 1 6.71 3.17Z"/><circle cx="8" cy="8" r="2.1"/>',
    menu: '<path d="M2.75 4.25h10.5M2.75 8h10.5M2.75 11.75h10.5"/>',
    grid: '<path d="M3.75 2.25H8V8H2.25V3.75a1.5 1.5 0 0 1 1.5-1.5Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.5"/><path d="M8 2.25v11.5M2.25 8h11.5"/>',
    window: '<rect x="2" y="2.25" width="12" height="11.5" rx="1.25"/><path d="M2 5.5h12M4.5 3.9h.1M7 3.9h.1"/>',
    fullscreen: '<path d="M6 2.25H3.25a1 1 0 0 0-1 1V6M10 2.25h2.75a1 1 0 0 1 1 1V6M2.25 10v2.75a1 1 0 0 0 1 1H6M13.75 10v2.75a1 1 0 0 1-1 1H10"/>',
    edit: '<path d="M10.6 2.65a1.6 1.6 0 0 1 2.26 0l.5.5a1.6 1.6 0 0 1 0 2.26L6 12.75l-3.25.75.75-3.25Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><path d="M10.6 2.65a1.6 1.6 0 0 1 2.26 0l.5.5a1.6 1.6 0 0 1 0 2.26L6 12.75l-3.25.75.75-3.25ZM9.25 4 12 6.75"/>',
    playback: '<rect x="1.75" y="2.25" width="12.5" height="9" rx="1.25" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="1.75" y="2.25" width="12.5" height="9" rx="1.25"/><path d="M6.6 5v3.5l3-1.75Z" fill="currentColor"/><path d="M5 14h6M8 11.25V14"/>',
    screen: '<rect x="1.75" y="2.5" width="12.5" height="8.75" rx="1.25" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="1.75" y="2.5" width="12.5" height="8.75" rx="1.25"/><path d="M8 11.25v2.5M5.25 13.75h5.5"/>',
    export: '<path d="M8 9.5V2M5 5l3-3 3 3M2.75 10.25v2.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-2.5"/>',
    import: '<path d="M8 2v7.5M5 6.5l3 3 3-3M2.75 10.25v2.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-2.5"/>',
    qr: '<path d="M2.25 2.25H6v3.75H2.25ZM10 2.25h3.75v3.75H10ZM2.25 10H6v3.75H2.25ZM10 10h1.5v3.75M13.75 10v1.5M13.75 13.75h-1.5"/>',
    gridwall: '<rect x="1.75" y="2.25" width="12.5" height="8.75" rx="1" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="1.75" y="2.25" width="12.5" height="8.75" rx="1"/><path d="M5.9 2.25V11M10.1 2.25V11M1.75 6.6h12.5M8 11v2.75M5 13.75h6"/>',
    help: '<circle cx="8" cy="8" r="6.25" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><circle cx="8" cy="8" r="6.25"/><path d="M6.1 6.1a1.95 1.95 0 0 1 3.8.6c0 1.3-1.9 1.6-1.9 2.8"/><circle cx="8" cy="11.6" r=".85" fill="currentColor" stroke="none"/>',
    heart: '<path d="M8 13.5S2.25 10.25 2.25 6.4A3.05 3.05 0 0 1 8 4.95a3.05 3.05 0 0 1 5.75 1.45C13.75 10.25 8 13.5 8 13.5Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><path d="M8 13.5S2.25 10.25 2.25 6.4A3.05 3.05 0 0 1 8 4.95a3.05 3.05 0 0 1 5.75 1.45C13.75 10.25 8 13.5 8 13.5Z"/>',
    moon: '<path d="M13.4 9.4A5.7 5.7 0 0 1 6.6 2.6a5.7 5.7 0 1 0 6.8 6.8Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><path d="M13.4 9.4A5.7 5.7 0 0 1 6.6 2.6a5.7 5.7 0 1 0 6.8 6.8Z"/>',
    phone: '<rect x="4.25" y="1.5" width="7.5" height="13" rx="1.75" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="4.25" y="1.5" width="7.5" height="13" rx="1.75"/><path d="M7 3.75h2"/><circle cx="8" cy="12.25" r=".75" fill="currentColor" stroke="none"/>',
    mirror: '<rect x="1.25" y="2.5" width="9.75" height="7.75" rx="1" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="1.25" y="2.5" width="9.75" height="7.75" rx="1"/><path d="M5.25 10.25v3M3.5 13.25h3.5"/><rect x="10" y="6.25" width="4.75" height="8.25" rx="1"/>',
    audience: '<path d="M2.75 11V7.25M6 11V3.5M9.25 11V5.5M12.5 11V2.5M2 13.75h12"/>',
    check: '<path d="m3.25 8.25 3 3 6.5-6.5"/>',
    remove: '<path d="M4.25 4.25h7.5l-.6 9a1 1 0 0 1-1 .95h-4.3a1 1 0 0 1-1-.95Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><path d="M2.75 4.25h10.5M6.25 4.25v-1.5h3.5v1.5M4.25 4.25l.6 9a1 1 0 0 0 1 .95h4.3a1 1 0 0 0 1-.95l.6-9M6.75 7v4.25M9.25 7v4.25"/>',
    visible: '<path d="M1.5 8C3 5 5.25 3.5 8 3.5S13 5 14.5 8C13 11 10.75 12.5 8 12.5S3 11 1.5 8Z"/><circle cx="8" cy="8" r="2.25"/><circle cx="8" cy="8" r=".85" fill="currentColor" stroke="none"/>',
    locked: '<rect x="3.25" y="7" width="9.5" height="7" rx="1.5" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="3.25" y="7" width="9.5" height="7" rx="1.5"/><path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2M8 9.75v1.5"/>',
    search: '<circle cx="7" cy="7" r="4.25" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3.5 3.5"/>',
    text: '<path d="M3.25 4.5V3h9.5v1.5M8 3v10M6 13h4"/>',
    image: '<path d="m2 12 3.75-3.75L8.75 11 11 8.75 14 12v.75A1.25 1.25 0 0 1 12.75 14h-9.5A1.25 1.25 0 0 1 2 12.75Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="2" y="2" width="12" height="12" rx="1.25"/><circle cx="5.5" cy="5.5" r="1.1"/><path d="m2 12 3.75-3.75L8.75 11 11 8.75 14 12"/>',
    link: '<path d="m6 10 4-4M6.25 4.25l1.3-1.3a3.2 3.2 0 0 1 4.5 4.5l-1.3 1.3M9.75 11.75l-1.3 1.3a3.2 3.2 0 0 1-4.5-4.5l1.3-1.3"/>',
    duplicate: '<rect x="5.5" y="5.5" width="8.25" height="8.25" rx="1.5" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="5.5" y="5.5" width="8.25" height="8.25" rx="1.5"/><path d="M10.5 3.5v-.25a1 1 0 0 0-1-1H3.25a1 1 0 0 0-1 1V9.5a1 1 0 0 0 1 1h.25"/>',
    book: '<path d="M8 4.2C6.5 2.8 4.2 2.5 1.8 3v9c2.4-.5 4.7-.2 6.2 1.2 1.5-1.4 3.8-1.7 6.2-1.2V3c-2.4-.5-4.7-.2-6.2 1.2Zm0 0v9"/>',
    play: '<path d="M5.5 3.6v8.8L12.6 8Z" fill="currentColor"/>',
    stop: '<rect x="3.5" y="3.5" width="9" height="9" rx="1.75" fill="currentColor" stroke="none"/>',
    slideshow: '<rect x="1.75" y="2.25" width="9.5" height="8.5" rx="1.25" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="1.75" y="2.25" width="9.5" height="8.5" rx="1.25"/><path d="M4.75 13.75h8.25a1.25 1.25 0 0 0 1.25-1.25V5.25M1.75 9l2.75-2.5 2.5 2.25 1.75-1.25 2.5 2"/>',
    previous: '<path d="M3.75 3.5v9"/><path d="M12.5 3.9v8.2L6.6 8Z" fill="currentColor"/>',
    next: '<path d="M12.25 3.5v9"/><path d="M3.5 3.9v8.2L9.4 8Z" fill="currentColor"/>',
    loop: '<path d="M11.25 4.25H5.5a3.25 3.25 0 0 0-3.25 3.25v.25M4.75 11.75h5.75a3.25 3.25 0 0 0 3.25-3.25v-.25"/><path d="m9.5 2.25 2 2-2 2M6.5 9.75l-2 2 2 2"/>',
    reset: '<path d="M2.9 6.25A5.25 5.25 0 1 1 3.55 10.7"/><path d="M2.6 2.75v3.75h3.75"/>',
    sliders: '<path d="M2 4h2M7 4h7M2 8h7M12 8h2M2 12h2M7 12h7"/><circle cx="5.5" cy="4" r="1.5"/><circle cx="10.5" cy="8" r="1.5"/><circle cx="5.5" cy="12" r="1.5"/>',
    signing: '<rect x="1.75" y="2" width="12.5" height="9.25" rx="1.25" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><rect x="1.75" y="2" width="12.5" height="9.25" rx="1.25"/><path d="M4.25 8.1c.85-1.85 1.55-2.35 1.85-1.45.3.9-.55 2.05.2 1.85.75-.2 1.15-1.6 1.95-1.35.6.2.2 1.15.85 1.05.5-.1.8-.55 1.15-.85M4.25 13.75h7.5M11.5 4.5h.75"/>',
    layers: '<path d="M8 1.75 14 5 8 8.25 2 5Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><path d="M8 1.75 14 5 8 8.25 2 5Z"/><path d="m2 8.1 6 3.25 6-3.25M2 11.1l6 3.25 6-3.25"/>',
    file: '<path d="M9.25 1.75H4.5a1 1 0 0 0-1 1v10.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V5Z" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><path d="M9.25 1.75H4.5a1 1 0 0 0-1 1v10.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V5ZM9.25 1.75V5h3.25"/>'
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
  function icon(name, cls, style) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '"' + (style ? ' style="' + style + '"' : '') +
      ' viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      (ICONS[name] || '') + '</svg>';
  }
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
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.scanCodeSvg(data));
  }
  function siteBase(state) { return ((state && state.baseUrl) || location.origin) + DIR; }
  function guestUrl(state) { return window.guestQrUrl(withPin(siteBase(state) + 'quiz.html?view=home')); }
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
    var mix = Math.round(Number(p.mix)) || 0;     // how far the T-fader is pushed, 1 to 99
    return { live: p.live, next: sceneOf(p.next) ? p.next : '', fade: fade >= 0 && fade <= 5000 ? fade : 800, mix: mix > 0 && mix < 100 ? mix : 0, at: Number(p.at) || 0 };
  }
  function loadProgram() {
    try { return cleanProgram(JSON.parse(localStorage.getItem(PROGRAM_KEY) || 'null')); } catch (err) { return null; }
  }

  var bus = null;
  try { bus = new BroadcastChannel(CHANNEL); } catch (err) {}
  function say(message) { try { if (bus) bus.postMessage(message); } catch (err) {} }

  // The two built-in cards. Wording stays neutral, so it suits any celebration.
  function cardHtml(id, info) {
    var brand = window.EVENT_BRAND || {};
    var logo = brand.logoAnimated || brand.logo || '';
    var frame = '<div class="w-frame"></div><div class="w-inner">' + (logo ? '<img class="w-logo" alt="" src="' + esc(logo) + '">' : '');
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
      '<div class="w-how"><b>Leave us a message</b><ol><li>Scan with your camera and tap the link</li><li>Add your name</li>' +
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

    // The T-fader in the control room lays the next scene over the one on air, as far as it is pushed.
    var mixId = '';
    function setMix(program) {
      var mix = Number(program.mix) || 0;
      var id = mix > 0 && program.next && program.next !== liveId && sceneOf(program.next) ? program.next : '';
      if (mixId && mixId !== id) {
        var was = layers[mixId];
        if (was) {
          was.style.opacity = '';
          was.style.transition = '';
          if (mixId !== liveId) { was.style.visibility = 'hidden'; was.style.zIndex = ''; }
        }
        mixId = '';
      }
      if (!id) return;
      var el = layerFor(id);
      if (!el) return;
      mixId = id;
      el.style.transition = 'none';
      el.style.zIndex = '3';
      el.style.visibility = 'visible';
      el.style.opacity = String(Math.min(99, mix) / 100);
    }
    function apply(program) {
      if (!program) return;
      if (program.next) layerFor(program.next);   // loaded ahead of the take
      show(program.live, first ? 0 : program.fade);
      first = false;
      setMix(program);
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
  // The windows of the room. Each one shows one panel, and any window can show any panel.
  var TYPES = [['scenes', 'Scenes'], ['pvw', 'Preview'], ['pgm', 'Programme'], ['fader', 'T-fader'], ['quiz', 'Quiz'],
    ['guests', 'Guests'], ['notes', 'Notes'], ['links', 'Screen links'], ['insp', 'Note inspector']];
  var SLOTS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'];
  var STRETCHY = { s1: 1, s2: 1, s4: 1, s5: 1, s6: 1, s7: 1, 'r-top': 1, 'r-bot': 1, 'c-mid': 1 };
  var FADES = [0, 300, 500, 800, 1000, 1500, 2000, 3000, 5000];
  var MENUS = [['file', 'File'], ['show', 'Show'], ['notes', 'Notes'], ['quiz', 'Quiz'], ['output', 'Output'], ['keys', 'Shortcuts'], ['view', 'View']];
  var WTABS = [['show', 'signing', '#d41367', '#fff', 'Control'], ['ws:guest', 'phone', '#5fd0df', '#17458f', 'Guest app'],
    ['ws:led', 'gridwall', '#93d500', '#275d38', 'Wall display'], ['ws:quiz', 'slideshow', '#f7a81b', '#17458f', 'Quiz screen']];
  // How each scene is drawn in the Scenes window and on the side rail.
  var ART = {
    welcome: { icon: 'qr', bg: '#00a2e0', fg: '#17458f', thumb: '<rect width="80" height="45" fill="#0a1030"/><circle cx="40" cy="-8" r="30" fill="#3d6fe0" opacity=".45"/>' +
      '<rect x="27" y="7" width="26" height="4" rx="2" fill="#f4f6ff"/><rect x="13" y="19" width="17" height="17" rx="2" fill="#fff"/>' +
      '<path d="M16 22h4v4h-4zM23 22h4v4h-4zM16 29h4v4h-4zM24 30h2v2h-2z" fill="#0a1030"/><rect x="36" y="21" width="30" height="3" rx="1.5" fill="#e9c98b"/>' +
      '<rect x="36" y="27" width="22" height="2" rx="1" fill="#c3cae7" opacity=".75"/><rect x="36" y="32" width="26" height="2" rx="1" fill="#c3cae7" opacity=".5"/>' },
    wall: { icon: 'gridwall', bg: '#d41367', fg: '#fff', thumb: '<rect width="80" height="45" fill="#0b1026"/><rect x="5" y="5" width="21" height="16" rx="2" fill="#f6efdc"/>' +
      '<rect x="29.5" y="5" width="21" height="16" rx="2" fill="#dfe7ff"/><rect x="54" y="5" width="21" height="16" rx="2" fill="#ffe3ea"/><rect x="5" y="24" width="21" height="16" rx="2" fill="#e4f6ea"/>' +
      '<rect x="29.5" y="24" width="21" height="16" rx="2" fill="#f6efdc"/><rect x="54" y="24" width="21" height="16" rx="2" fill="#dfe7ff"/>' +
      '<path d="M8 10h12M8 14h9M33 10h13M33 14h8M57 10h12M57 14h10M8 29h13M8 33h8M33 29h11M33 33h13M57 29h12M57 33h7" stroke="#59607d" stroke-width="1.2" stroke-linecap="round" fill="none"/>' },
    quiz: { icon: 'help', bg: '#f7a81b', fg: '#17458f', thumb: '<rect width="80" height="45" fill="#0b1026"/><rect x="11" y="6" width="34" height="3.5" rx="1.75" fill="#f4f6ff" opacity=".85"/>' +
      '<rect x="12" y="25" width="11" height="14" rx="1.5" fill="#5b93ff"/><rect x="27" y="15" width="11" height="24" rx="1.5" fill="#35d39a"/><rect x="42" y="21" width="11" height="18" rx="1.5" fill="#e9c98b"/>' +
      '<rect x="57" y="29" width="11" height="10" rx="1.5" fill="#ff7a88"/>' },
    thanks: { icon: 'heart', bg: '#901f93', fg: '#fff', thumb: '<rect width="80" height="45" fill="#0a1030"/><circle cx="40" cy="54" r="34" fill="#3d6fe0" opacity=".35"/>' +
      '<path d="M40 32c-7.5-5-10.5-8.3-10.5-12.3a5.3 5.3 0 0 1 10.5-1.4 5.3 5.3 0 0 1 10.5 1.4c0 4-3 7.3-10.5 12.3Z" fill="#e9c98b"/>' },
    black: { icon: 'moon', bg: '#c6bcd0', fg: '#572c5f', thumb: '<rect width="80" height="45" fill="#000"/>' }
  };

  function startRoom() {
    document.title = 'Control Room';
    var BRAND = window.EVENT_BRAND || {};
    var prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (err) {}
    var stored = loadProgram();
    var staleMix = !!(stored && stored.mix);
    var P = stored || { live: 'welcome', next: 'wall', fade: 800, mix: 0, at: 0 };
    if (!P.next || P.next === P.live) P.next = P.live === 'wall' ? 'welcome' : 'wall';
    P.mix = 0;

    var TYPE_NAME = {};
    TYPES.forEach(function (t) { TYPE_NAME[t[0]] = t[1]; });
    var DEFAULT_LAYOUT = { s1: 'scenes', s2: 'pvw', s3: 'fader', s4: 'pgm', s5: 'quiz', s6: 'guests', s7: 'notes', s8: 'links', s9: 'insp' };
    var DEFAULT_SIZES = { left: 200, right: 291, top: 0.5, links: 95, insp: 176 };
    var LIMITS = { left: [120, 420], right: [220, 560], top: [0.2, 0.8], links: [48, 520], insp: [48, 520] };
    function copy(value) { return JSON.parse(JSON.stringify(value)); }
    function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
    function goodLayout(l) {
      var seen = {};
      if (!l || typeof l !== 'object') return null;
      for (var i = 0; i < SLOTS.length; i++) {
        var type = l[SLOTS[i]];
        if (!TYPE_NAME[type] || seen[type]) return null;
        seen[type] = true;
      }
      return copy(l);
    }
    function goodSizes(z) {
      var out = copy(DEFAULT_SIZES);
      Object.keys(out).forEach(function (key) {
        var n = z ? Number(z[key]) : NaN;
        if (n >= LIMITS[key][0] && n <= LIMITS[key][1]) out[key] = n;
      });
      return out;
    }
    function goodHidden(h) {
      var out = {};
      TYPES.forEach(function (t) { if (h && h[t[0]] === true) out[t[0]] = true; });
      return out;
    }

    var S = {
      wall: null, quiz: null, host: null, hostAt: 0,
      online: !!window.WALL_ONLINE_ACTIVE, connected: null,
      filter: 'all', armed: '', busy: false, outSeen: 0, search: '', sel: '',
      view: 'show', max: '',
      liveView: prefs.liveView !== false,
      fade: FADES.indexOf(Number(prefs.fade)) >= 0 ? Number(prefs.fade) : 800,
      list: prefs.list === true, rail: prefs.rail !== false,
      layout: goodLayout(prefs.layout) || copy(DEFAULT_LAYOUT),
      hidden: goodHidden(prefs.hidden),
      sizes: goodSizes(prefs.sizes)
    };
    var outWin = null;
    var frames = {};
    var cache = {};
    var bodies = {};
    var epoch = 0;          // goes up with every change made here, so an older answer is not shown over it
    var armedTimer = 0;
    var toastTimer = 0;
    var popKind = '';
    var popAnchor = null;
    var barLatch = false;
    var drag = null;

    function savePrefs() {
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify({ liveView: S.liveView, fade: S.fade, list: S.list, rail: S.rail, layout: S.layout, hidden: S.hidden, sizes: S.sizes }));
      } catch (err) {}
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

    // A key that changes something for good asks for a second press.
    function arm(key) {
      clearTimeout(armedTimer);
      if (S.armed === key) { S.armed = ''; return true; }
      S.armed = key;
      armedTimer = setTimeout(function () { S.armed = ''; paintAll(); }, 3500);
      paintAll();
      return false;
    }

    // ---------- small pieces of the screen ----------
    function hb(act, name, title, cls) {
      return '<button type="button"' + (cls ? ' class="' + cls + '"' : '') + ' data-do="' + act + '" title="' + title + '" aria-label="' + title + '">' + icon(name) + '</button>';
    }
    function key(act, label, title, cls, extra) {
      return '<button type="button" class="k' + (cls ? ' ' + cls : '') + '" data-do="' + act + '"' + (title ? ' title="' + esc(title) + '"' : '') + (extra || '') + '>' + label + '</button>';
    }
    function sq(act, name, title, extra, cls) {
      return '<button type="button" class="k sq' + (cls ? ' ' + cls : '') + '" data-do="' + act + '" title="' + esc(title) + '" aria-label="' + esc(title) + '"' + (extra || '') + '>' + icon(name) + '</button>';
    }
    function chip(name, bg, fg) { return icon(name, 'chip', 'background:' + bg + ';color:' + fg); }
    function segBtn(view, name, label, on) {
      return '<button type="button" class="seg-btn' + (on ? ' on' : '') + '" data-do="view" data-view="' + view + '">' + (name ? icon(name) : '') + '<span>' + label + '</span></button>';
    }
    function areaHtml(slot) {
      return '<section class="area" id="' + slot + '"><header class="area-head">' +
        '<select data-area="' + slot + '" title="Choose what this window shows" aria-label="Panel shown in this window">' +
        TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select><span class="grow"></span>' +
        hb('area-add', 'plus', 'Add or reopen a panel', 'wide') + hb('area-max', 'undock', 'Enlarge this panel, or put the panels back') +
        hb('area-hide', 'close', 'Hide panel. Reopen it from Panels', 'wide') + hb('area-opt', 'options', 'Panel options') + '</header>' +
        '<button type="button" class="corner bl" data-do="area-opt" title="Panel options" aria-label="Panel options" tabindex="-1">' + icon('plus') + '</button>' +
        '<button type="button" class="corner br" data-do="area-opt" title="Panel options" aria-label="Panel options" tabindex="-1">' + icon('plus') + '</button></section>';
    }

    // What each panel holds. The parts that change are filled in by the paint functions below.
    var CONTENT = {
      scenes: '<div class="sc-rail"><div class="sc-dock"><div class="dockhead"><span class="grow">Scenes</span>' + sq('scene-view', 'grid', 'Thumbnails or a short list') + '</div>' +
        '<div id="scenes"></div><p class="sc-note">Click a scene to line it up in Preview, then Take. Double-click puts it on air. The cog opens its settings.</p></div></div>',
      pvw: '<div class="mon"><div class="mh"><strong>Preview</strong><span class="grow"></span><span class="sub" id="next-name"></span>' +
        key('open-next', 'Open', 'Open this scene in a new tab, for a second screen') + '</div>' +
        '<div class="viewport"><div class="frame pvw"><div class="scr" id="mon-next"></div></div></div></div>',
      pgm: '<div class="mon"><div class="mh"><strong>Programme</strong><span class="sub" id="live-name"></span><span class="grow"></span>' +
        '<span class="flag" id="flag"><i></i><span id="flag-text">Off air</span></span>' +
        '<button type="button" class="hk" data-do="output" title="Open the window for the LED screen or projector" aria-label="Open the output window">' + icon('screen') + '</button></div>' +
        '<div class="viewport"><div class="frame" id="pgm-frame"><div class="scr" id="mon-live"></div></div></div></div>',
      fader: '<div class="fd"><div class="sgc">' +
        '<div class="sgc-head"><span class="bus pvw">PVW</span><span class="mix"><small>MIX</small><b class="num" id="mix">0%</b></span><span class="bus pgm">PGM</span>' +
          '<button type="button" class="tf-key l" data-do="line-black" title="Line up the dark screen as the next scene">Black</button>' +
          '<button type="button" class="tf-key r" data-do="output" title="Open the window for the big screen">Output</button></div>' +
        '<div class="plate2 next"><em>Next</em><strong id="f-next"></strong><span class="who"><i class="pip mini next"></i><b id="f-next-who"></b></span></div>' +
        '<div class="side"><em class="num" id="f-pos"></em><div class="pips" id="f-pips"></div><span>SCENE</span></div>' +
        '<div class="xf"><div class="tbar"><input type="range" id="tbar" min="0" max="100" step="1" value="0" aria-label="Mix from Preview to Programme" title="Drag up to mix the next scene in. At the top it is on air.">' +
          '<button type="button" class="k reset" id="b-reset" data-do="mix-reset" title="Put the fader back" aria-label="Put the fader back">' + icon('reset') + '</button></div></div>' +
        '<div class="side ink"><em>WALL</em><div class="well" id="f-well"><i></i></div><span class="pen" id="f-pen"><i></i>NEW</span></div>' +
        '<div class="plate2 air"><em>On air</em><strong id="f-live"></strong><span class="who"><b id="f-live-who"></b></span><small id="f-live-sub"></small><i class="prog" id="f-prog"></i></div>' +
        '<div class="keys"><button type="button" class="key2" id="b-cut" data-do="cut" title="Change the scene at once (Shift + Enter)">Cut</button>' +
          '<button type="button" class="key2" id="b-take" data-do="take" title="Put the next scene on air (Enter)">Take<small id="take-time"></small></button>' +
          '<select id="fade" aria-label="How Take changes the scene" title="How Take changes the scene">' +
          FADES.map(function (ms) { return '<option value="' + ms + '"' + (ms === S.fade ? ' selected' : '') + '>' + (ms ? 'Fade ' + (ms / 1000) + ' s' : 'Cut') + '</option>'; }).join('') + '</select></div>' +
        '<div class="arow first" id="r-out" title="The output window"><span>OUT</span><span class="meter" id="m-out"><i></i><i></i></span></div>' +
        '<div class="arow" id="r-net" title="The link to the wall"><span>NET</span><span class="meter" id="m-net"><i></i><i></i></span></div>' +
        '</div></div>',
      quiz: '<div class="wf" id="q-steps"></div><div class="dockx"><div class="mh"><strong>Quiz</strong><span class="grow"></span><span class="sub" id="q-sub"></span>' +
        key('view', 'Questions', 'Questions, prizes and quiz settings', '', ' data-view="design:quiz"') + '</div><div class="tools" id="q-tools"></div><div class="flist" id="q-list"></div></div>',
      guests: '<div class="mh"><strong>Guests</strong><span class="grow"></span><span class="sub" id="g-count"></span>' + key('x-guests', 'Export', 'Save the guest list as a spreadsheet file') + '</div>' +
        '<div class="g-find"><input class="fld" id="guest-search" type="search" placeholder="Find a guest by name or phone" autocomplete="off" spellcheck="false" aria-label="Find a guest"></div>' +
        '<div class="flist" id="g-list"></div>',
      notes: '<div class="sgd"><div class="sgd-top" id="n-top"></div><div class="hero" id="n-hero"></div>' +
        '<div class="roster"><div class="roster-rail" id="n-rail"></div><div class="roster-body" id="n-rows"></div></div></div>',
      links: '<div class="lk"><div class="mh">Open or copy a link</div><div class="lk-keys" id="l-list"></div></div>',
      insp: '<div class="mh"><strong>Note inspector</strong><span class="grow"></span><span class="sub" id="i-mode"></span></div><div class="insp" id="i-body"></div>'
    };

    // ---------- the screen ----------
    app.innerHTML =
      '<div class="room" id="room">' +
        '<header class="shell">' + hb('rail', 'menu', 'Show or hide the side rail', 'rail-btn') +
          '<button type="button" class="brand" data-do="view" data-view="show" title="Control room" aria-label="Control room">' +
            (BRAND.logo ? '<img alt="" src="' + esc(BRAND.logo) + '">' : icon('signing')) + '</button>' +
          '<nav class="menus">' + MENUS.map(function (m) { return '<button type="button" class="menu-top" data-menu="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</nav>' +
          '<nav class="wtabs" id="wtabs"></nav>' +
          '<button type="button" class="sh-btn" data-do="tools" title="Tools" aria-label="Tools">' + chip('grid', '#5fd0df', '#17458f') + '</button>' +
          hb('panels', 'window', 'Panels: show or hide the windows', 'sh-btn') + hb('full', 'fullscreen', 'Full screen', 'sh-btn') +
        '</header>' +
        '<aside class="rail" id="rail"></aside>' +
        '<div class="host" id="host">' +
          '<header class="sgbar">' +
            '<div class="seg" id="modes"></div>' +
            '<button type="button" class="proj" data-do="view" data-view="design:wall" title="The names, the date and the wall settings"><span id="names">Control Room</span>' + icon('down', 'caret') + '</button>' +
            '<div class="seg channel" id="channel"></div>' +
            '<button type="button" class="band" id="band" data-menu="show" title="What the big screen shows now"></button>' +
            '<span class="grow"></span>' +
            '<div class="tbs">' +
              '<button type="button" class="tb guest" data-do="guest-win" title="Open the guest screen in a window of its own, for a tablet or a second display">' + icon('screen') + '<span>Guest screen</span></button>' +
              '<button type="button" class="tb scan" id="b-scan" data-do="scan" aria-label="Scan now" aria-haspopup="dialog">' + icon('qr') + '<span class="scan-title">Scan now</span><i></i></button>' +
              '<span class="tb-split"><button type="button" class="tb output" id="b-output" data-do="output" title="Open the output window, for the LED screen or projector">' + icon('playback') + '<span>Output</span></button>' +
              '<button type="button" class="tb output more" data-menu="output" title="More for the output" aria-label="More for the output">' + icon('down', 'caret') + '</button></span>' +
              '<button type="button" class="tb export" data-menu="export" title="Save the notes, the guest list and the quiz results">' + icon('export') + '<span>Export</span>' + icon('down', 'caret') + '</button>' +
            '</div>' +
            '<span class="sync" id="sync" title="Lit when the output window is open"></span><span class="conn" id="conn"><span id="conn-text">Connecting</span></span>' +
          '</header>' +
          '<div class="ws" id="ws">' +
            '<div class="col" id="c-left">' + areaHtml('s1') + '</div><div class="split v" data-split="left"></div>' +
            '<div class="col" id="c-mid"><div class="rowx" id="r-top">' + areaHtml('s2') + '<div class="split v"></div>' + areaHtml('s3') + '<div class="split v"></div>' + areaHtml('s4') + '</div>' +
              '<div class="split h" data-split="top"></div><div class="rowx" id="r-bot">' + areaHtml('s5') + '<div class="split v"></div>' + areaHtml('s6') + '</div></div>' +
            '<div class="split v" data-split="right"></div>' +
            '<div class="col" id="c-right">' + areaHtml('s7') + '<div class="split h" data-split="links"></div>' + areaHtml('s8') + '<div class="split h" data-split="insp"></div>' + areaHtml('s9') + '</div>' +
            '<div class="embed" id="embed" hidden><div class="mh"><strong id="embed-title"></strong><span class="sub" id="embed-url"></span><span class="grow"></span>' +
              key('embed-open', 'Open in a new tab') + key('view', 'Back to the control desk', '', 'go', ' data-view="show"') + '</div>' +
              '<div class="embed-box" id="embed-box"><iframe id="embed-frame" title="Page"></iframe></div></div>' +
          '</div>' +
          '<div class="statusline"><span id="stat"></span><span class="grow"></span><button type="button" class="log-key" data-menu="keys">Shortcuts</button><span class="kick" id="kick"></span></div>' +
          '<footer class="sb"><span id="sb-cells"></span><span class="grow"></span><span class="c" id="sb-links"></span><span class="c v num" id="clock"></span></footer>' +
        '</div>' +
      '</div><div id="frames"></div><div id="float"></div><div class="toast" id="toast" role="status" aria-live="polite" hidden></div>';
    TYPES.forEach(function (t) {
      var el = document.createElement('div');
      el.className = 'area-body';
      el.innerHTML = CONTENT[t[0]];
      bodies[t[0]] = el;
    });

    // ---------- where the windows sit ----------
    function applySizes() {
      var st = byId('ws').style, z = S.sizes;
      st.setProperty('--w-left', Math.round(z.left) + 'px');
      st.setProperty('--w-right', Math.round(z.right) + 'px');
      st.setProperty('--f-top', z.top.toFixed(4));
      st.setProperty('--h-links', Math.round(z.links) + 'px');
      st.setProperty('--h-insp', Math.round(z.insp) + 'px');
    }
    // A divider shows only between two windows that are both on screen. Of two dividers in a row
    // the later one stays, because it is the one that sizes the window after it.
    function fixSplits(box) {
      var waiting = null, seen = false;
      Array.prototype.forEach.call(box.children, function (el) {
        if (el.classList.contains('split')) { el.hidden = true; if (seen) waiting = el; return; }
        if (el.hidden || el.id === 'embed') return;
        if (waiting) { waiting.hidden = false; waiting = null; }
        seen = true;
      });
    }
    function applyLayout() {
      SLOTS.forEach(function (slot) {
        var type = S.layout[slot], area = byId(slot), body = bodies[type];
        if (body.parentNode !== area) area.appendChild(body);
        area.hidden = !!S.hidden[type] || (!!S.max && S.max !== slot);
        var pick = area.querySelector('select');
        if (pick.value !== type) pick.value = type;
      });
      ['r-top', 'r-bot', 'c-left', 'c-mid', 'c-right', 'ws'].forEach(function (id) {
        var box = byId(id);
        var kids = Array.prototype.filter.call(box.children, function (el) { return !el.classList.contains('split') && el.id !== 'embed'; });
        var on = kids.filter(function (el) { return !el.hidden; });
        if (id !== 'ws') box.hidden = !on.length;
        kids.forEach(function (el) { el.classList.remove('grow-x'); });
        // A window on its own takes all the room. So does the first one when only fixed-size windows are left.
        if (on.length === 1 || (on.length && !on.some(function (el) { return STRETCHY[el.id]; }))) on[0].classList.add('grow-x');
        fixSplits(box);
      });
      layoutFrames();
    }
    function swapArea(slot, type) {
      var other = SLOTS.filter(function (s) { return S.layout[s] === type; })[0];
      if (!other || other === slot) return;
      S.layout[other] = S.layout[slot];
      S.layout[slot] = type;
      delete S.hidden[type];
      savePrefs();
      applyLayout();
    }

    // ---------- the programme: what is on air and what is next ----------
    function idle() { return !P.next || P.next === P.live || !sceneOf(P.next); }
    function sceneNo(id) {
      for (var i = 0; i < SCENES.length; i++) { if (SCENES[i].id === id) return i + 1; }
      return 0;
    }
    function send() {
      P.at = Date.now();
      try { localStorage.setItem(PROGRAM_KEY, JSON.stringify(P)); } catch (err) {}
      say({ type: 'program', program: P });
    }
    function commit() {
      send();
      paintProgram();
      paintQuiz();
    }
    function setNext(id) {
      if (!sceneOf(id) || id === P.live || id === P.next) return;
      P.next = id;
      P.mix = 0;
      commit();
    }
    function take(fade) {
      if (idle()) return;
      var was = P.live;
      P.live = P.next;
      P.next = was;
      P.fade = fade;
      P.mix = 0;
      commit();
    }
    // The fader mixes the next scene in on the big screen. At the top the scene is on air,
    // and the fader waits to be let go before it starts again from the bottom.
    function barInput(value) {
      if (barLatch) return;
      if (idle()) { byId('tbar').value = '0'; return; }
      if (value >= 100) { barLatch = true; take(0); return; }
      P.mix = value;
      send();
      paintMix();
    }
    function barRelease() {
      if (!barLatch) return;
      barLatch = false;
      byId('tbar').value = '0';
      paintMix();
    }
    function paintMix() {
      var bar = byId('tbar');
      if (!barLatch && Number(bar.value) !== P.mix) bar.value = String(P.mix);
      text('mix', (barLatch ? 100 : P.mix) + '%');
      byId('b-reset').classList.toggle('on', P.mix > 0);
    }

    function monCard(id, note) {
      var scene = sceneOf(id);
      if (!scene) return '<div class="mon-card"><div><small>Pick the next scene</small></div></div>';
      return '<div class="mon-card' + (scene.page ? '' : ' dark') + '"><div><b>' + esc(scene.name) + '</b><small>' + esc(note) + '</small></div></div>';
    }
    // The moving previews are real pages, laid over the two monitors. A page keeps running when its
    // scene moves from Preview to Programme, so nothing reloads at a take.
    function layoutFrames() {
      var want = {};
      if (S.liveView && S.view === 'show') {
        want[P.live] = 'mon-live';
        if (!idle()) want[P.next] = 'mon-next';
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
        var r = byId(want[id]).getBoundingClientRect();
        var k = r.width / MON_W;
        if (r.width < 24 || r.height < 12) {      // its window is hidden or too small to show anything
          if (frame) frame.style.visibility = 'hidden';
          return;
        }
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
        frame.style.transform = 'translate(' + r.left.toFixed(2) + 'px,' + r.top.toFixed(2) + 'px) scale(' + k.toFixed(5) + ')';
        frame.style.clipPath = 'inset(0 round ' + (3 / k).toFixed(1) + 'px)';
        frame.style.visibility = 'visible';
      });
    }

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
    // The small readouts on the T-fader: scene names, how many notes are on the wall, a lamp for new notes.
    function paintFader() {
      var live = sceneOf(P.live), next = sceneOf(P.next), none = idle(), c = counts();
      var share = c.all ? Math.round(c.live / c.all * 100) : 0;
      text('f-live', live ? live.name : '');
      text('f-live-who', live ? sceneHint(live) : '');
      text('f-live-sub', c.live + ' of ' + c.all + ' notes on the wall');
      byId('f-prog').style.setProperty('--p', share + '%');
      text('f-next', none ? 'Pick a scene' : next.name);
      text('f-next-who', none ? 'Click one in Scenes' : sceneHint(next));
      text('f-pos', sceneNo(P.live) + '/' + SCENES.length);
      put('f-pips', SCENES.map(function (s) {
        return '<i class="pip' + (s.id === P.live ? ' air' : s.id === P.next && !none ? ' next' : '') + '" title="' + esc(s.name) + '"></i>';
      }).join(''));
      byId('f-well').style.setProperty('--p', share + '%');
      byId('f-well').title = c.live + ' of ' + c.all + ' notes are on the wall';
      var pen = byId('f-pen');
      pen.classList.toggle('lit', c.waiting > 0);
      pen.title = c.waiting ? plural(c.waiting, 'note is', 'notes are') + ' waiting for approval' : 'No notes are waiting';
    }
    function paintProgram() {
      var live = sceneOf(P.live), next = sceneOf(P.next), none = idle();
      text('live-name', live ? live.name : '');
      text('next-name', none ? '' : next.name);
      byId('b-take').disabled = none;
      byId('b-cut').disabled = none;
      byId('tbar').disabled = none;
      text('take-time', S.fade ? (S.fade / 1000) + ' s' : 'cut');
      var note = S.liveView ? 'Loading' : 'Still preview';
      put('mon-live', monCard(P.live, live && live.page ? note : 'The screen is dark'));
      put('mon-next', none ? monCard('', '') : monCard(P.next, next.page ? note : 'The screen goes dark'));
      put('band', '<span class="plate">On air</span><b>' + two(sceneNo(P.live)) + ' ' + esc(live ? live.name : '') + '</b><span>' + (none ? '' : DOT + 'next: ' + esc(next.name)) + '</span>');
      paintMix();
      paintFader();
      paintScenes();
      paintRail();
      layoutFrames();
    }

    // ---------- scenes ----------
    function paintScenes() {
      var none = idle();
      byId('scenes').className = S.list ? 'list' : '';
      put('scenes', SCENES.map(function (scene) {
        var live = scene.id === P.live;
        var next = !live && !none && scene.id === P.next;
        return '<div class="scn' + (live ? ' live' : next ? ' next' : '') + '" role="button" tabindex="0" data-scene="' + scene.id + '"' +
          ' title="' + (live ? 'On the big screen now' : 'Click to line it up in Preview. Double-click to put it on air') + '">' +
          '<span class="thumb"><svg viewBox="0 0 80 45" aria-hidden="true">' + ART[scene.id].thumb + '</svg>' + (live ? '<i class="tg air">ON AIR</i>' : next ? '<i class="tg nx">NEXT</i>' : '') + '</span>' +
          '<span class="nm"><b>' + esc(scene.name) + '</b><small>' + esc(sceneHint(scene)) + '</small></span>' +
          '<button type="button" class="scn-gear" data-do="scene-set" data-id="' + scene.id + '" title="Settings for this scene" aria-label="Settings for ' + esc(scene.name) + '">' + icon('gear') + '</button></div>';
      }).join(''));
    }
    function paintRail() {
      var none = idle();
      put('rail', SCENES.map(function (s) {
        var a = ART[s.id];
        return '<button type="button" class="' + (s.id === P.live ? 'live' : s.id === P.next && !none ? 'next' : '') + '" data-scene="' + s.id + '" title="' + s.key + DOT + esc(s.name) + '" aria-label="' + esc(s.name) + '">' + chip(a.icon, a.bg, a.fg) + '</button>';
      }).join('') + '<i class="sep"></i>' +
        '<button type="button" data-do="guest" title="Guest link and code" aria-label="Guest link and code">' + chip('phone', '#5fd0df', '#17458f') + '</button>' +
        '<button type="button" data-do="output" title="Open the output window" aria-label="Open the output window">' + chip('mirror', '#00a2e0', '#17458f') + '</button>' +
        '<button type="button" data-menu="export" title="Export" aria-label="Export">' + chip('export', '#93d500', '#275d38') + '</button>' +
        '<span class="grow"></span>' +
        '<button type="button" class="keep" data-do="view" data-view="design:wall" title="Admin settings: names, date, look, approval, codes" aria-label="Admin settings">' + chip('gear', '#c6bcd0', '#572c5f') + '</button>');
    }

    // ---------- notes ----------
    function isWaiting(m) { return m.status === 'pending'; }
    function waitingNotes() {
      return ((S.wall && S.wall.messages) || []).filter(isWaiting).sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    }
    function sortedNotes() {
      var list = ((S.wall && S.wall.messages) || []).slice();
      if (S.filter === 'waiting') list = list.filter(isWaiting);
      if (S.filter === 'live') list = list.filter(function (m) { return !isWaiting(m); });
      // Waiting notes come first, oldest first. The rest follow, newest first.
      return list.sort(function (a, b) {
        var aw = isWaiting(a), bw = isWaiting(b);
        if (aw !== bw) return aw ? -1 : 1;
        return aw ? (a.ts || 0) - (b.ts || 0) : (b.ts || 0) - (a.ts || 0);
      });
    }
    function noteById(id) {
      return ((S.wall && S.wall.messages) || []).filter(function (m) { return String(m.id) === String(id); })[0] || null;
    }
    function chanIcon(m) { return m.channel === 'pen' ? 'edit' : m.channel === 'whatsapp' || m.channel === 'telegram' ? 'phone' : 'text'; }
    function avatar(m) {
      var selfie = safeSrc(m.selfie);
      return '<span class="mono">' + (selfie ? '<img alt="" loading="lazy" decoding="async" src="' + esc(selfie) + '">' : esc(initials(m.name || 'A guest'))) + '</span>';
    }
    function noteBody(m) {
      if (m.channel !== 'pen') return '<p>' + esc(m.text || '') + '</p>';
      var ink = safeSrc(m.inkImg);
      var drawn = ink ? '' : strokesSvg(m.strokes);
      return ink ? '<div class="ink"><img alt="Handwritten note" loading="lazy" decoding="async" src="' + esc(ink) + '"></div>'
        : drawn ? '<div class="ink">' + drawn + '</div>' : '<p>Handwritten note</p>';
    }
    function noteKeys(m, hot) {
      var armed = S.armed === 'note:' + m.id;
      return (isWaiting(m) ? '<button type="button" class="k go" data-do="note-ok" data-id="' + esc(m.id) + '" title="Put this note on the wall">' + icon('check') + 'Approve' + (hot ? '<kbd>F9</kbd>' : '') + '</button>' : '') +
        '<button type="button" class="k' + (armed ? ' sure' : '') + '" data-do="note-del" data-id="' + esc(m.id) + '" title="Remove this note for good">' + (armed ? 'Press again to remove' : icon('remove') + 'Remove') + '</button>';
    }
    function paintNotes() {
      var c = counts();
      var waiting = waitingNotes();
      var first = waiting[0] || null;
      var approval = !(S.wall && S.wall.cfg && S.wall.cfg.moderation === false);
      put('n-top', '<b class="num">' + c.live + ' of ' + c.all + ' on the wall</b><span class="bar"><i style="--p:' + (c.all ? Math.round(c.live / c.all * 100) : 0) + '%"></i></span>' +
        (c.waiting ? '<button type="button" class="sgd-btn" data-do="approve-all">' + (S.armed === 'approve-all' ? 'Press again: approve ' + c.waiting : 'Approve all ' + c.waiting + '…') + '</button>'
          : '<button type="button" class="sgd-btn" data-menu="export">All notes…</button>'));
      byId('n-hero').className = 'hero' + (first ? ' is-next' : '');
      put('n-hero', first
        ? avatar(first) + '<div class="sgd-text"><div class="kicker">Up next' + DOT + c.waiting + ' waiting</div><div class="who2">' + esc(first.name || 'A guest') + '</div>' +
          '<div class="role">' + esc(CHANNELS[first.channel] || 'Note') + DOT + esc(clock(first.ts)) + '</div>' + noteBody(first) +
          '<div class="dots">' + waiting.slice(0, 24).map(function (m, i) { return '<i' + (i ? '' : ' class="up"') + '></i>'; }).join('') + '</div></div>' +
          '<div class="split2">' + noteKeys(first, true) + '</div>'
        : '<span class="mono">' + icon('check') + '</span><div class="sgd-text"><div class="kicker">' + (S.wall ? 'All clear' : 'Loading') + '</div>' +
          '<div class="who2">' + (S.wall ? 'No notes are waiting' : 'Loading the notes') + '</div>' +
          '<div class="role">' + (approval ? 'New notes wait here for your approval.' : 'Approval is off: notes go straight to the wall.') + '</div></div>');
      put('n-rail', [['all', 'layers', 'All notes'], ['waiting', 'locked', 'Only notes waiting for approval'], ['live', 'visible', 'Only notes on the wall']].map(function (f) {
        return sq('filter', f[1], f[2], ' data-filter="' + f[0] + '"', S.filter === f[0] ? 'on' : '');
      }).join('') + '<i class="gap"></i>' + sq('x-notes', 'import', 'Save every note as a spreadsheet file') + sq('x-book', 'book', 'Keepsake book: every note on the wall, to print or save as PDF'));

      var list = sortedNotes();
      var rows = '', group = '';
      list.slice(0, 300).forEach(function (m) {
        var w = isWaiting(m);
        var id = esc(m.id);
        var armed = S.armed === 'note:' + m.id;
        if (group !== (w ? 'w' : 'l')) {
          group = w ? 'w' : 'l';
          rows += '<div class="pg"><em>' + (w ? 'Waiting for approval' : 'On the wall') + '</em><span>' + (w ? c.waiting + ' waiting' : c.live + (P.live === 'wall' ? DOT + 'on air' : '')) + '</span></div>';
        }
        rows += '<div class="srow ' + (w ? 'wait' : 'onw') + (S.sel === String(m.id) ? ' sel' : '') + '">' +
          '<button type="button" class="k sq" data-do="note-sel" data-id="' + id + '" title="' + esc(CHANNELS[m.channel] || 'Note') + '" tabindex="-1">' + icon(chanIcon(m)) + '</button>' +
          '<button type="button" class="k nmb" data-do="note-sel" data-id="' + id + '" title="Read this note in the Note inspector"><span class="st">' + (w ? '○' : '●') + '</span>' +
          '<span class="n">' + esc(m.name || 'A guest') + '</span><span class="t">' + esc(m.channel === 'pen' ? 'Handwritten note' : String(m.text || '').slice(0, 140)) + '</span></button>' +
          (w ? sq('note-ok', 'check', 'Approve: put this note on the wall', ' data-id="' + id + '"') : '') +
          sq('note-del', 'remove', armed ? 'Press again to remove' : 'Remove this note', ' data-id="' + id + '"', armed ? 'sure' : '') + '</div>';
      });
      if (!list.length) rows = '<p class="fnote">' + (!S.wall ? 'Loading the notes' : S.filter === 'waiting' ? 'No notes are waiting for approval.' : 'No notes yet. They appear here as guests send them.') + '</p>';
      else if (list.length > 300) rows += '<p class="fnote">Showing the first 300. Use Export for the full list.</p>';
      put('n-rows', rows);
      paintInspector();
    }

    // ---------- the note inspector ----------
    // It shows the note that was clicked in Notes. With none picked, it shows the newest note on the wall.
    function paintInspector() {
      var picked = S.sel ? noteById(S.sel) : null;
      if (S.sel && !picked && S.wall) S.sel = '';
      var m = picked;
      if (!m) {
        m = ((S.wall && S.wall.messages) || []).filter(function (x) { return !isWaiting(x); })
          .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); })[0] || null;
      }
      text('i-mode', picked ? (isWaiting(picked) ? 'Waiting for approval' : 'On the wall') : m ? 'Latest on the wall' : '');
      if (!m) {
        put('i-body', '<p class="fnote">' + (S.wall ? 'Click a note in Notes to read it here in full.' : 'Loading') + '</p>');
        return;
      }
      var selfie = safeSrc(m.selfie);
      put('i-body', '<div class="i-top">' + avatar(m) + '<div><b>' + esc(m.name || 'A guest') + '</b><small>' + esc(CHANNELS[m.channel] || 'Note') + DOT + esc(clock(m.ts)) + '</small></div></div>' +
        noteBody(m) + (selfie ? '<img class="i-selfie" alt="Selfie" loading="lazy" decoding="async" src="' + esc(selfie) + '">' : '') +
        '<div class="i-keys">' + noteKeys(m, false) + (picked ? key('note-sel', 'Close', 'Stop showing this note here', '', ' data-id=""') : '') + '</div>');
    }
    function noteAction(action, id) {
      if (S.busy) return;
      S.busy = true;
      api('./api/message-action', { action: action, id: id }).then(function (state) {
        epoch += 1;
        S.wall = state;
        if (action === 'delete' && S.sel === String(id)) S.sel = '';
        if (action === 'approve-all') toast('All waiting notes are on the wall.');
      }, function (err) { toast(err.message, true); }).then(function () { S.busy = false; paintAll(); });
    }
    function approveNext() {
      var first = waitingNotes()[0];
      if (!first) { toast('No notes are waiting.'); return; }
      noteAction('approve', first.id);
    }

    // ---------- quiz ----------
    function showLabel(show) {
      var n = (show.index || 0) + 1;
      if (show.kind === 'votes') return 'question ' + n + ', the votes';
      if (show.kind === 'answer') return 'question ' + n + ', the answer';
      if (show.kind === 'highlights') return 'highlights';
      if (show.kind === 'final') return 'the final leaderboard';
      return 'opening';
    }
    function quizLine(q) {
      if (!q) return { title: 'Loading the quiz', sub: '' };
      if (q.mode !== 'open') return { title: 'Live quiz: ' + q.status, sub: 'A live quiz is run question by question from the quiz page.' };
      if (q.status === 'play') return { title: 'The quiz is open', sub: 'Guests play on their phones, each at their own pace. Nobody sees answers or scores until you start the results show.' };
      if (q.status === 'closed') return { title: 'The quiz is closed', sub: 'No more answers come in. Start the results show when the room is ready, or open the quiz again.' };
      if (q.status === 'show') {
        var show = q.show || {};
        return { title: 'Results show: ' + showLabel(show), sub: 'Step ' + ((show.step || 0) + 1) + ' of ' + ((show.last || 0) + 1) + '. The Quiz scene shows each step on the big screen.' };
      }
      return { title: 'The quiz has not opened yet', sub: 'Open it once guests are signing in. ' + plural(q.total || 0, 'question is', 'questions are') + ' ready.' };
    }
    // A quiz key. "still" draws it as a lit label: it marks the step the quiz is at.
    function qKey(act, label, title, cls, off, still) {
      var armed = S.armed === 'q:' + act;
      if (still) return '<span class="k on" title="' + esc(title) + '">' + label + '</span>';
      return '<button type="button" class="k' + (cls ? ' ' + cls : '') + (armed ? ' sure' : '') + '" data-do="quiz" data-act="' + act + '" title="' + esc(title) + '"' + (off ? ' disabled' : '') + '>' +
        (armed ? 'Press again' : label) + '</button>';
    }
    function qTool(act, name, title, off, cls) {
      return sq('quiz', name, S.armed === 'q:' + act ? 'Press again to confirm' : title, ' data-act="' + act + '"' + (off ? ' disabled' : ''), S.armed === 'q:' + act ? 'sure' : cls);
    }
    function statRow(name, label, value) {
      return '<div class="frow"><span class="k sq">' + icon(name) + '</span><span class="k nmb"><span class="n">' + label + '</span></span><span class="k val num">' + value + '</span></div>';
    }
    function count(n) { return Number(n || 0).toLocaleString('en-US'); }
    function paintQuiz() {
      var q = S.quiz, h = S.host;
      var open = !!q && q.mode === 'open';
      var st = q ? q.status : '';
      var show = (q && q.show) || {};
      var inShow = open && st === 'show';
      var canOpen = open && st !== 'play' && !inShow;
      var canClose = open && st === 'play';
      var canShow = open && (st === 'play' || st === 'closed');
      text('q-sub', q ? quizShort(q) : 'Loading');
      put('q-steps',
        qKey('open', '1' + DOT + 'Open', 'Open the quiz to guests', '', !canOpen, open && st === 'play') +
        qKey('close', '2' + DOT + 'Close answers', 'Stop taking answers', '', !canClose, open && st === 'closed') +
        qKey('show', '3' + DOT + 'Results show', 'Start the results show', '', !canShow, inShow));
      put('q-tools',
        qTool('open', 'play', 'Open the quiz to guests', !canOpen) +
        qTool('close', 'locked', 'Close the quiz to answers', !canClose) +
        qTool('show', 'slideshow', 'Start the results show', !canShow) +
        qTool('show-back', 'previous', 'Results show: back one step', !inShow) +
        qTool('show-next', 'next', 'Results show: next step', !inShow) +
        qTool('show-auto', 'loop', show.auto ? 'Auto steps are on' : 'Auto steps are off', !inShow, inShow && show.auto ? 'on' : '') +
        qTool('show-exit', 'stop', 'End the results show', !inShow) +
        sq('view', 'gear', 'Questions, prizes and quiz settings', ' data-view="design:quiz"'));

      var line = quizLine(q);
      var rows = '<p class="fnote"><b>' + esc(line.title) + '</b>' + (line.sub ? '<br>' + esc(line.sub) : '') + '</p>';
      if (!q) { put('q-list', rows); return; }
      if (!open) rows += '<div class="frow step">' + key('view', 'Run it from the quiz page', 'A live quiz is run question by question', 'go', ' data-view="design:quiz"') + '</div>';
      if (inShow) {
        rows += '<div class="frow step">' + qKey('show-back', icon('previous') + 'Back', 'Back one step') + qKey('show-next', 'Next step' + icon('next'), 'The next step of the results show', 'go') +
          qKey('show-auto', show.auto ? 'Auto: on' : 'Auto: off', 'Move through the steps by itself', show.auto ? 'on' : '') + qKey('show-exit', 'End', 'End the results show') + '</div>';
        if (P.live !== 'quiz') rows += '<p class="fnote warn">The big screen is not on the Quiz scene yet. Line it up in Scenes and press Take.</p>';
      }
      rows += '<div class="fhead">Right now</div>' + statRow('audience', 'Signed in', count(q.players));
      if (open) rows += statRow('play', 'Started', count(q.playing)) + statRow('check', 'Finished', count(q.finished)) + statRow('text', 'Answers', count(q.answers));
      rows += statRow('help', 'Questions', count(q.total));
      if (h && h.sample) rows += '<p class="fnote warn">These are the sample questions. Put in the real ones under Questions before the event.</p>';
      var broken = h && Array.isArray(h.problems) ? h.problems.filter(Boolean).length : 0;
      if (broken) rows += '<p class="fnote warn">' + plural(broken, 'question needs', 'questions need') + ' fixing under Questions before the quiz can open.</p>';
      var board = (h && h.leaderboard) || [];
      if (board.length) {
        rows += '<div class="fhead">Leading now (only you see this)</div>' + board.slice(0, 5).map(function (row, i) {
          return '<div class="frow"><span class="k sq ini num">' + (i + 1) + '</span><span class="k nmb"><span class="n">' + esc(row.name) + '</span></span><span class="k val num">' + count(row.points) + ' pts</span></div>';
        }).join('');
      }
      put('q-list', rows);
    }
    function quizAction(action, sure) {
      if (S.busy) return;
      if ((action === 'close' || action === 'show-exit') && !sure && !arm('q:' + action)) return;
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
          setNext('quiz');
          toast('The results show is ready. Press Take to put the Quiz scene on the big screen.');
        }
      }, function (err) { toast(err.message, true); }).then(function () { S.busy = false; paintAll(); });
    }

    // ---------- guests ----------
    function paintGuests() {
      var all = (S.host && S.host.guestList) || [];
      var find = S.search.trim().toLowerCase();
      var list = all.slice().sort(function (a, b) { return new Date(b.at).getTime() - new Date(a.at).getTime(); });
      if (find) list = list.filter(function (g) { return (String(g.name) + ' ' + String(g.phone || '')).toLowerCase().indexOf(find) >= 0; });
      text('g-count', !S.host ? 'Loading' : find ? list.length + ' found of ' + all.length : plural(all.length, 'guest', 'guests') + ' signed in');
      put('g-list', list.length ? list.slice(0, 200).map(function (g) {
        return '<div class="frow"><span class="k sq ini">' + esc(initials(g.name)) + '</span><span class="k nmb sel-text"><span class="n">' + esc(g.name) + '</span><span class="t">' + esc(g.phone || '') + '</span></span>' +
          '<span class="k val num">' + esc(clock(g.at)) + '</span></div>';
      }).join('') + (list.length > 200 ? '<p class="fnote">Showing 200. Type a name to find a guest, or use Export for the full list.</p>' : '')
        : '<p class="fnote">' + (!S.host ? 'Loading the guest list' : find ? 'No guest matches that.' : 'Nobody has signed in yet.') + '</p>');
    }

    // ---------- links, the bars at the top, the status lines ----------
    function linkRows() {
      var base = siteBase(S.wall);
      var here = location.origin + DIR;
      return [
        ['Guest app', 'One code at arrival: sign-in, notes and quiz', guestUrl(S.wall)],
        ['Wall display', 'For a second screen that only shows the notes', withPin(base + '?display=led')],
        ['Quiz screen', 'For a second screen that only shows the quiz', withPin(base + 'quiz.html?view=screen')],
        ['Quiz page', 'Questions, prizes and quiz settings', here + 'quiz.html?view=host'],
        ['Wall settings page', 'The wall settings: look, layout, approval, channels', here + (S.online ? '?host=1' : '')]
      ];
    }
    function paintLinks() {
      put('l-list', linkRows().map(function (row, i) {
        return key('link', esc(row[0]) + '…', row[1], '', ' data-link="' + i + '"');
      }).join(''));
    }
    function outputOpen() {
      if (Date.now() - S.outSeen < 5000) return true;
      try { return !bus && !!outWin && !outWin.closed; } catch (err) { return false; }
    }
    function paintTop() {
      var info = eventInfo(S.wall);
      var project = (S.wall && S.wall.project && S.wall.project.name) || '';
      var design = S.view.indexOf('design:') === 0;
      var open = outputOpen();
      text('names', info.names || project || 'Control Room');
      put('modes', segBtn('design:wall', 'edit', 'Design', design) + segBtn('show', 'playback', 'Show', S.view === 'show') +
        (design ? segBtn('design:wall', '', 'Wall settings', S.view === 'design:wall') + segBtn('design:quiz', '', 'Quiz questions', S.view === 'design:quiz') : ''));
      put('channel', '<button type="button" class="seg-btn' + (S.liveView ? ' on' : '') + '" data-do="live" data-on="1" title="The two monitors show the real pages, moving"><span>Live</span></button>' +
        '<button type="button" class="seg-btn' + (S.liveView ? '' : ' on') + '" data-do="live" data-on="0" title="The two monitors show a name card only. Use this if the computer runs slowly"><span>Still</span></button>');
      put('wtabs', WTABS.map(function (w) {
        var on = w[0] === S.view || (w[0] === 'show' && design);
        return '<button type="button" class="wtab' + (on ? ' on' : '') + '" data-do="view" data-view="' + w[0] + '" title="' + w[4] + '" aria-label="' + w[4] + '">' + chip(w[1], w[2], w[3]) + '<span>' + w[4] + '</span></button>';
      }).join(''));
      byId('conn').className = 'conn' + (S.connected === false ? ' off' : '');
      text('conn-text', S.connected === null ? 'Connecting' : S.connected ? 'Connected' : 'Reconnecting');
      byId('sync').classList.toggle('on', open);
      byId('b-output').classList.toggle('lit', open);
      var enabled = !!(S.wall && S.wall.cfg && S.wall.cfg.showQr);
      byId('b-scan').classList.toggle('enabled', enabled);
      byId('b-scan').title = 'Scan now · ' + (enabled ? (S.wall.cfg.qrRhythm === 'cycle' ? 'At intervals' : 'On') : 'Off') + ' · Message wall settings';
      var guestKey = app.querySelector('.tb.guest');
      if (guestKey) guestKey.classList.toggle('lit', guestOpen());
      byId('flag').classList.toggle('on', open);
      text('flag-text', open ? 'On air' : 'Off air');
      byId('pgm-frame').classList.toggle('air', open);
      byId('m-out').classList.toggle('on', open);
      byId('m-net').classList.toggle('on', S.connected === true);
      byId('r-out').title = open ? 'The output window is open' : 'The output window is closed';
      byId('r-net').title = S.connected ? 'Connected to the wall' : 'Not connected to the wall';
    }
    function cell(label, value, extra) {
      return '<span class="c"><span class="m">' + label + '</span><span class="v num">' + value + '</span>' + (extra || '') + '</span>';
    }
    function paintStatus() {
      var c = counts();
      var q = S.quiz;
      var live = sceneOf(P.live);
      var open = outputOpen();
      var project = (S.wall && S.wall.project && S.wall.project.name) || '';
      var share = c.all ? Math.round(c.live / c.all * 100) : 0;
      text('stat', 'Scene' + DOT + (live ? live.name : '') + DOT + (open ? 'output window open' : 'output window closed'));
      text('kick', (project || 'Message wall') + DOT + (S.online ? 'online' : 'this computer'));
      put('sb-cells',
        '<span class="c"><i class="dot' + (S.connected === false ? ' off' : '') + '"></i><span class="v">' + (S.connected === null ? 'Connecting' : S.connected ? 'Connected' : 'Reconnecting') + '</span></span>' +
        cell('On the wall', c.live + ' of ' + c.all, '<span class="pbar"><i style="--p:' + share + '%"></i></span>') +
        cell('Waiting', c.waiting) +
        cell('Guests', q ? count(q.players) : 0) +
        cell('Quiz', esc(q ? quizShort(q).toLowerCase() : 'loading')) +
        cell('Output', open ? 'open' : 'closed') + cell('Guest screen', guestOpen() ? 'open' : 'closed'));
      put('sb-links', '<a href="' + esc(DIR + (S.online ? '?host=1' : '')) + '" target="wall-host" title="The wall settings in a tab of their own">Classic host page</a>' +
        (S.online ? DOT + '<a href="?signout=1">Sign out</a>' : ''));
    }
    function paintAll() {
      paintTop();
      paintScenes();
      paintFader();
      paintNotes();
      paintQuiz();
      paintGuests();
      paintLinks();
      paintStatus();
    }

    // ---------- other pages, shown inside the room ----------
    var VIEW_NAMES = { 'design:wall': 'Wall settings', 'design:quiz': 'Quiz questions', 'ws:guest': 'Guest app', 'ws:led': 'Wall display', 'ws:quiz': 'Quiz screen' };
    var embedUrl = '';
    var embedView = '';
    function viewUrl(view) {
      if (view === 'design:wall') return DIR + '?host=1';
      if (view === 'design:quiz') return DIR + 'quiz.html?view=host';
      if (view === 'ws:guest') return withPin(DIR + 'quiz.html?view=home');
      if (view === 'ws:led') return withPin(DIR + '?display=led');
      if (view === 'ws:quiz') return withPin(DIR + 'quiz.html?view=screen');
      return '';
    }
    function setView(view) {
      if (view !== 'show' && !VIEW_NAMES[view]) return;
      closeFloat();
      var frame = byId('embed-frame');
      var url = viewUrl(view);
      S.view = view;
      byId('embed').hidden = !url;
      byId('host').classList.toggle('other', view.indexOf('ws:') === 0);
      if (url) {
        text('embed-title', VIEW_NAMES[view]);
        text('embed-url', view.indexOf('design:') === 0 ? 'What you change here is saved by this page and reaches the screens by itself.' : 'The page as guests or the big screen see it.');
        byId('embed-box').className = 'embed-box' + (view === 'ws:guest' ? ' phone' : '');
        if (embedUrl !== url) { embedUrl = url; frame.src = url; }
        embedView = view;
      } else if (embedView.indexOf('ws:') === 0) {
        // A screen page left running would only use up the computer. A settings page is kept, with what was typed in it.
        embedUrl = '';
        embedView = '';
        frame.src = 'about:blank';
      }
      paintTop();
      layoutFrames();
    }

    // ---------- menus and pop-ups ----------
    var askFn = null;
    function closeFloat() {
      popKind = '';
      popAnchor = null;
      askFn = null;
      byId('float').innerHTML = '';
      var lit = app.querySelector('.menu-top.open');
      if (lit) lit.classList.remove('open');
    }
    function place(el, anchor) {
      var r = anchor.getBoundingClientRect();
      var side = !!anchor.closest('.rail');
      var w = el.offsetWidth, h = el.offsetHeight;
      var left = side ? r.right + 6 : r.left;
      var top = side ? r.top : r.bottom + 3;
      if (left + w > window.innerWidth - 6) left = Math.max(6, (side ? r.left - 6 : r.right) - w);
      if (top + h > window.innerHeight - 6) top = Math.max(6, side ? window.innerHeight - 6 - h : r.top - h - 3);
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
    }
    function floatEl(cls, kind, anchor, html) {
      closeFloat();
      var el = document.createElement('div');
      el.className = cls;
      el.innerHTML = html;
      byId('float').appendChild(el);
      place(el, anchor);
      popKind = kind;
      popAnchor = anchor;
      return el;
    }
    // One line of a menu is [action, label, shortcut, ticked, greyed out, extra attributes].
    // '-' draws a line, and any other text is a small heading.
    function ddHtml(items) {
      return items.map(function (it) {
        if (it === '-') return '<div class="dd-sep"></div>';
        if (typeof it === 'string') return '<div class="dd-head">' + it + '</div>';
        return '<button type="button" class="dd-item" role="menuitem" data-do="' + it[0] + '"' + (it[5] || '') + (it[4] ? ' disabled' : '') + '>' +
          (it[3] ? '<span class="chk">' + icon('check') + '</span>' : '') + '<span>' + it[1] + '</span>' + (it[2] ? '<span class="kb">' + it[2] + '</span>' : '') + '</button>';
      }).join('');
    }
    function sceneItems() {
      return SCENES.map(function (s) { return ['scene', esc(s.name), s.key, s.id === P.live, false, ' data-id="' + s.id + '"']; });
    }
    function menuItems(kind, slot) {
      var c = counts();
      var q = S.quiz;
      var open = !!q && q.mode === 'open';
      var st = q ? q.status : '';
      var inShow = open && st === 'show';
      var none = idle();
      var live = ' data-on="' + (S.liveView ? '0' : '1') + '"';
      var V = function (view, label) { return ['view', label, '', S.view === view, false, ' data-view="' + view + '"']; };
      var Q = function (act, label, off, tick) { return ['quiz', label, '', !!tick, off, ' data-act="' + act + '"']; };
      var keys = [['take', 'Take', 'Enter', false, none], ['cut', 'Cut', 'Shift + Enter', false, none]];
      var reset = ['-', ['layout-reset', 'Reset the windows']];
      if (kind === 'file') {
        return [V('design:wall', 'Wall settings…'), V('design:quiz', 'Quiz questions…'), '-', ['x-notes', 'Export notes'], ['x-guests', 'Export guest list'],
          ['x-quiz', 'Export quiz results'], ['x-book', 'Keepsake book…'], '-', ['guest', 'Guest link and code…']].concat(S.online ? ['-', ['signout', 'Sign out']] : []);
      }
      if (kind === 'show') {
        return sceneItems().concat(['-'], keys, ['-', ['line-black', 'Line up Blackout', '', false, P.live === 'black' || P.next === 'black'], ['mix-reset', 'Put the fader back', '', false, !P.mix]]);
      }
      if (kind === 'notes') {
        return [['approve-next', 'Approve the next note', 'F9', false, !c.waiting], ['approve-all', 'Approve all waiting…', '', false, !c.waiting], '-',
          ['filter', 'All notes', '', S.filter === 'all', false, ' data-filter="all"'], ['filter', 'Waiting for approval', '', S.filter === 'waiting', false, ' data-filter="waiting"'],
          ['filter', 'On the wall', '', S.filter === 'live', false, ' data-filter="live"'], '-', ['x-notes', 'Export notes'], ['x-book', 'Keepsake book…'], '-', V('design:wall', 'Approval and wall settings…')];
      }
      if (kind === 'quiz') {
        return [Q('open', 'Open the quiz to guests', !(open && st !== 'play' && !inShow)), Q('close', 'Close answers…', !(open && st === 'play')),
          Q('show', 'Start the results show', !(open && (st === 'play' || st === 'closed'))), '-', Q('show-back', 'Back one step', !inShow), Q('show-next', 'Next step', !inShow),
          Q('show-auto', 'Auto steps', !inShow, inShow && q.show && q.show.auto), Q('show-exit', 'End the show…', !inShow), '-', V('design:quiz', 'Questions and prizes…'), ['chart-demo', 'Preview the result charts'], ['x-quiz', 'Export quiz results']];
      }
      if (kind === 'output') {
        return [['output', 'Open the output window'], ['guest-win', 'Open the guest screen'], '-', ['open-live', 'Open the scene on air in a new tab'], ['open-next', 'Open the next scene in a new tab', '', false, none], '-',
          ['live', 'Moving previews', '', S.liveView, false, live], '-', ['link', 'Wall display on its own…', '', false, false, ' data-link="1"'], ['link', 'Quiz screen on its own…', '', false, false, ' data-link="2"']];
      }
      if (kind === 'export') {
        return [['x-notes', 'Notes, as a spreadsheet file'], ['x-guests', 'Guest list, names and phones'], ['x-quiz', 'Quiz results, the full leaderboard'], '-', ['x-book', 'Keepsake book, to print or save as PDF']];
      }
      if (kind === 'keys') {
        return sceneItems().concat(['-'], keys, ['-', ['approve-next', 'Approve the next note', 'F9', false, !c.waiting], ['full', 'Full screen', 'F11'], ['none', 'Close a menu', 'Esc', false, true]]);
      }
      if (kind === 'view') {
        return [V('show', 'Control desk'), V('design:wall', 'Wall settings'), V('design:quiz', 'Quiz questions'), '-', V('ws:guest', 'Guest app'), V('ws:led', 'Wall display'), V('ws:quiz', 'Quiz screen'), '-',
          ['rail', 'Side rail', '', S.rail], ['scene-view', 'Scene thumbnails', '', !S.list], ['live', 'Moving previews', '', S.liveView, false, live], '-', ['layout-reset', 'Reset the windows'], ['full', 'Full screen', 'F11']];
      }
      if (kind === 'tools') {
        return [V('design:wall', 'Admin settings…'), V('design:quiz', 'Quiz questions…'), '-', ['guest', 'Guest link and code…']].concat(
          linkRows().slice(1).map(function (row, i) { return ['link', esc(row[0]) + '…', '', false, false, ' data-link="' + (i + 1) + '"']; }), ['-', ['x-book', 'Keepsake book…']]);
      }
      if (kind === 'panels') {
        return TYPES.map(function (t) { return ['panel-toggle', t[1], '', !S.hidden[t[0]], false, ' data-type="' + t[0] + '"']; }).concat(reset);
      }
      if (kind === 'area-add') {
        var gone = TYPES.filter(function (t) { return S.hidden[t[0]]; });
        return (gone.length ? gone.map(function (t) { return ['panel-toggle', 'Show ' + t[1], '', false, false, ' data-type="' + t[0] + '"']; }) : [['none', 'Every panel is showing', '', false, true]]).concat(reset);
      }
      if (kind === 'area-opt') {
        var at = ' data-slot="' + slot + '"';
        return [['area-max', S.max === slot ? 'Put the panels back' : 'Enlarge this panel', '', false, false, at], ['area-hide', 'Hide this panel', '', false, false, at], '-', 'Show in this window'].concat(
          TYPES.map(function (t) { return ['area-swap', t[1], '', t[0] === S.layout[slot], false, at + ' data-type="' + t[0] + '"']; }), reset);
      }
      return [];
    }
    function openMenu(kind, anchor, slot) {
      var id = 'menu:' + kind + ':' + (slot || '');
      if (popKind === id && popAnchor === anchor) { closeFloat(); return; }
      floatEl('dd', id, anchor, ddHtml(menuItems(kind, slot))).setAttribute('role', 'menu');
      if (anchor.classList.contains('menu-top')) anchor.classList.add('open');
    }
    function linkKeys(url, openLabel) {
      return '<div class="row">' + key('copy', icon('duplicate') + 'Copy the link', '', 'go', ' data-copy="' + esc(url) + '"') + key('open', icon('undock') + openLabel, '', '', ' data-url="' + esc(url) + '"') + '</div>';
    }
    function popGuest(anchor) {
      if (popKind === 'pop:guest') { closeFloat(); return; }
      var url = guestUrl(S.wall);
      var local = /^https?:..(localhost|127[.]|.::1.)/i.test(url);
      floatEl('pop', 'pop:guest', anchor, '<h3>Guests join here</h3><p>One code for the sign-in, the notes and the quiz. It is also on the Welcome scene.</p>' +
        '<div class="qr"><img alt="QR code for guests" src="' + esc(qrSrc(url)) + '"></div><span class="url">' + esc(url) + '</span>' +
        (local ? '<p>This is a computer-only address. Use Phone QR in the simulator for an online guest link.</p>' : '<p>Scan with Camera or Google Lens, then tap the link.</p>') + linkKeys(url, 'Open the guest page'));
    }
    function popLink(anchor, index) {
      var row = linkRows()[index];
      if (!row) return;
      var id = 'pop:link:' + index;
      if (popKind === id) { closeFloat(); return; }
      floatEl('pop', id, anchor, '<h3>' + esc(row[0]) + '</h3><p>' + esc(row[1]) + '</p><span class="url">' + esc(row[2]) + '</span>' + linkKeys(row[2], 'Open'));
    }
    // A question before something that cannot be taken back from a menu.
    function ask(anchor, title, body, label, fn) {
      floatEl('pop', 'pop:ask', anchor, '<h3>' + esc(title) + '</h3><p>' + esc(body) + '</p><div class="row">' + key('ask-yes', esc(label), '', 'go') + key('ask-no', 'Cancel') + '</div>');
      askFn = fn;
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
      var win = NO_WINDOWS ? null : window.open('', 'keepsake-book');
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
      var bookHtml = ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Keepsake book</title>' +
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&display=swap">' +
        '<style>' + css + '</style></head><body><button class="print" type="button" onclick="window.print()">Print or save as PDF</button>' +
        '<header><small>Notes from our guests</small><h1>' + esc(info.names || 'Our celebration') + '</h1>' + (info.date ? '<p>' + esc(info.date) + '</p>' : '') +
        '<i></i><p>' + plural(notes.length, 'note', 'notes') + '</p></header><main>' + cards + '</main></body></html>');
      if (win) { win.document.open(); win.document.write(bookHtml); win.document.close(); }
      else inPlace('page', URL.createObjectURL(new Blob([bookHtml], { type: 'text/html' })), 'Keepsake book');
    }

    // ---------- display windows ----------
    // Guest screen and Output each open in a window of their own. A normal browser gives a real window, to drag to
    // another display. Where a second window cannot be had (a browser built into another app, or pop-ups blocked),
    // the page opens in a window that floats inside the control room instead, so nothing is navigated away from.
    var NO_WINDOWS = /Claude[/]|Electron[/]/.test(navigator.userAgent);
    var GUEST_FEATURES = 'popup=yes,width=460,height=860,left=160,top=60';
    var guestWin = null;
    var DWIN = {
      guest: { title: 'Guest screen', note: 'the page your guests use', icon: 'screen', w: 380, h: 746, url: function () { return withPin(DIR + 'quiz.html?view=home'); } },
      output: { title: 'Output', note: 'what the big screen shows', icon: 'playback', w: 760, h: 454, url: function () { return withPin(DIR + 'studio.html?out=1'); } },
      page: { title: 'Page', note: '', icon: 'window', w: 900, h: 600, url: function () { return ''; } }
    };
    var dwins = {};
    var dwinDrag = null;
    function raiseDwin(el) {
      Object.keys(dwins).forEach(function (k) { dwins[k].el.style.zIndex = '40'; });
      el.style.zIndex = '41';
    }
    function closeDwin(kind) {
      var w = dwins[kind];
      if (!w) return;
      delete dwins[kind];
      if (w.url.indexOf('blob:') === 0) { try { URL.revokeObjectURL(w.url); } catch (err) {} }
      w.el.remove();
      paintTop();
      paintStatus();
    }
    function inPlace(kind, url, title) {
      var def = DWIN[kind];
      var had = dwins[kind];
      if (had && kind !== 'page') { raiseDwin(had.el); return had; }
      if (had) closeDwin(kind);
      var vw = window.innerWidth, vh = window.innerHeight;
      var w = Math.max(260, Math.min(def.w, vw - 40)), h = Math.max(200, Math.min(def.h, vh - 100));
      var el = document.createElement('div');
      var name = title || def.title;
      el.className = 'dwin ' + kind;
      el.setAttribute('data-dwin', kind);
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', name);
      el.style.width = w + 'px';
      el.style.height = h + 'px';
      el.style.left = Math.max(8, kind === 'guest' ? vw - w - 70 : Math.round((vw - w) / 2)) + 'px';
      el.style.top = Math.max(8, kind === 'guest' ? 74 : Math.round((vh - h) / 2.4)) + 'px';
      el.innerHTML = '<div class="dwin-bar" data-dwin-bar="' + kind + '">' + icon(def.icon) + '<b>' + esc(name) + '</b><span class="dwin-note">' + esc(def.note) + '</span><span class="grow"></span>' +
        '<button type="button" class="k" data-do="dwin-copy" data-kind="' + kind + '" title="Copy the link of this page, to open it in Chrome or Edge on another screen">Copy link</button>' +
        (NO_WINDOWS ? '' : '<button type="button" class="k" data-do="dwin-pop" data-kind="' + kind + '" title="Move this into a window of its own, for another display">Open in window</button>') +
        '<button type="button" class="k" data-do="dwin-close" data-kind="' + kind + '" title="Close this window" aria-label="Close this window">' + icon('close') + '</button></div>' +
        '<div class="dwin-body"><iframe title="' + esc(name) + '" allow="fullscreen; camera; clipboard-write"></iframe></div>' +
        '<i class="dwin-grip" data-dwin-grip="' + kind + '" title="Drag to resize"></i>';
      byId('room').appendChild(el);
      dwins[kind] = { el: el, url: url || def.url() };
      el.querySelector('iframe').src = dwins[kind].url;
      raiseDwin(el);
      paintTop();
      paintStatus();
      return dwins[kind];
    }
    function hereNote(what) {
      return NO_WINDOWS ? what + ' opened here. This built-in browser cannot open a second window. In Chrome or Edge it gets a window of its own.'
        : 'The browser blocked the new window, so ' + what.toLowerCase() + ' is open here. Allow pop-ups for this page to give it a window of its own.';
    }
    function guestOpen() {
      if (dwins.guest) return true;
      try { return !!guestWin && !guestWin.closed; } catch (err) { return false; }
    }
    function openGuest() {
      if (guestOpen()) {
        if (dwins.guest) raiseDwin(dwins.guest.el);
        else try { guestWin.focus(); } catch (err) {}
        toast('The guest screen is already open.');
        return;
      }
      if (!NO_WINDOWS) {
        guestWin = window.open(DWIN.guest.url(), 'studio-guest', GUEST_FEATURES);
        if (guestWin) {
          try { guestWin.focus(); } catch (err) {}
          toast('Guest screen opened. Drag it to the tablet or second display.');
          return;
        }
      }
      inPlace('guest');
      toast(hereNote('The guest screen'));
    }
    function showOutput() {
      if (dwins.output) { raiseDwin(dwins.output.el); toast('The output is already open.'); return; }
      if (!NO_WINDOWS) {
        openOutput();
        var real = false;
        try { real = !!outWin && !outWin.closed; } catch (err) {}
        if (real || outputOpen()) return;
      }
      inPlace('output');
      toast(hereNote('The output'));
    }
    // Any other page that would have gone to a new tab.
    function openPage(url, title) {
      if (!url) return;
      if (!NO_WINDOWS && window.open(url, '_blank')) return;
      inPlace('page', url, title);
    }
    function popOut(kind) {
      var w = dwins[kind];
      if (!w) return;
      var url = w.url;
      closeDwin(kind);
      if (kind === 'guest') guestWin = window.open(url, 'studio-guest', GUEST_FEATURES);
      else if (kind === 'output') { S.outSeen = 0; openOutput(); }
      else window.open(url, '_blank');
    }
    app.addEventListener('pointerdown', function (ev) {
      var win = ev.target.closest('.dwin');
      if (!win) return;
      raiseDwin(win);
      var grip = ev.target.closest('[data-dwin-grip]');
      var bar = ev.target.closest('[data-dwin-bar]');
      if (ev.button !== 0 || (!grip && (!bar || ev.target.closest('button')))) return;
      ev.preventDefault();
      var r = win.getBoundingClientRect();
      dwinDrag = { el: win, id: ev.pointerId, size: !!grip, x: ev.clientX, y: ev.clientY, left: r.left, top: r.top, w: r.width, h: r.height };
      win.classList.add('moving');
      try { (grip || bar).setPointerCapture(ev.pointerId); } catch (err) {}
    });
    app.addEventListener('pointermove', function (ev) {
      var g = dwinDrag;
      if (!g || ev.pointerId !== g.id) return;
      var dx = ev.clientX - g.x, dy = ev.clientY - g.y;
      if (g.size) {
        g.el.style.width = clamp(g.w + dx, 260, Math.max(260, window.innerWidth - g.left - 4)) + 'px';
        g.el.style.height = clamp(g.h + dy, 200, Math.max(200, window.innerHeight - g.top - 4)) + 'px';
      } else {
        g.el.style.left = clamp(g.left + dx, 90 - g.w, window.innerWidth - 90) + 'px';
        g.el.style.top = clamp(g.top + dy, 0, window.innerHeight - 34) + 'px';
      }
    });
    function dwinDrop(ev) {
      if (!dwinDrag || (ev && ev.pointerId !== dwinDrag.id)) return;
      dwinDrag.el.classList.remove('moving');
      dwinDrag = null;
    }
    app.addEventListener('pointerup', dwinDrop);
    app.addEventListener('pointercancel', dwinDrop);
    // A click inside one of these windows lands in its page, not here: this brings that window to the front.
    window.addEventListener('blur', function () {
      var a = document.activeElement;
      var win = a && a.tagName === 'IFRAME' ? a.closest('.dwin') : null;
      if (win) raiseDwin(win);
    });

    // ---------- what every key and menu line does ----------
    function toggleFull() {
      try {
        var p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(function () {});
      } catch (err) {}
    }
    function showPanel(type, on) {
      if (!TYPE_NAME[type]) return;
      if (on) delete S.hidden[type];
      else {
        if (TYPES.filter(function (t) { return !S.hidden[t[0]]; }).length <= 1) { toast('One panel stays open.'); return; }
        S.hidden[type] = true;
        if (S.max && S.layout[S.max] === type) S.max = '';
      }
      savePrefs();
      applyLayout();
    }
    function openScene(id) {
      var scene = sceneOf(id);
      if (!scene) return;
      if (!scene.page) { toast(scene.name + ' is a dark screen. There is no page to open.'); return; }
      openPage(pageUrl(scene), scene.name);
    }
    // "from" is the key a menu hangs from, when the action was picked in a menu.
    function run(act, t, from) {
      var d = function (name) { return (t && t.getAttribute('data-' + name)) || ''; };
      var area = t ? t.closest('.area') : null;
      var slot = d('slot') || (area ? area.id : '');
      var anchor = from && from.getClientRects().length ? from : t && t.getClientRects().length ? t : app.querySelector('.brand');
      var id = d('id');
      if (act === 'view') setView(d('view'));
      else if (act === 'rail') { S.rail = !S.rail; byId('room').classList.toggle('no-rail', !S.rail); savePrefs(); layoutFrames(); }
      else if (act === 'full') toggleFull();
      else if (act === 'tools' || act === 'panels') openMenu(act, t);
      else if (act === 'area-add' || act === 'area-opt') openMenu(act, t, slot);
      else if (act === 'guest') popGuest(anchor);
      else if (act === 'guest-win') openGuest();
      else if (act === 'scan') {
        if (!S.wall || !S.wall.project) return toast('Wait for the wall to connect, then open Scan now.', true);
        var projectId = S.wall.project.id;
        window.openScanSettings(S.wall.cfg || {}, siteBase(S.wall), async function (patch) {
          var state = await api('./api/scan-board', { projectId: projectId, patch: patch });
          epoch += 1;
          S.wall = state;
          paintAll();
          toast(!state.cfg.showQr ? 'Scan invitation off' : state.cfg.qrRhythm === 'cycle' ? 'Scan invitation set to repeat' : 'Scan invitation on');
        });
      }
      else if (act === 'dwin-close') closeDwin(d('kind'));
      else if (act === 'dwin-pop') popOut(d('kind'));
      else if (act === 'dwin-copy') { if (dwins[d('kind')]) copyText(new URL(dwins[d('kind')].url, location.href).href); }
      else if (act === 'link') { if (d('link') === '0') popGuest(anchor); else popLink(anchor, Number(d('link'))); }
      else if (act === 'output') showOutput();
      else if (act === 'open-next') openScene(P.next);
      else if (act === 'open-live') openScene(P.live);
      else if (act === 'embed-open') { if (embedUrl) openPage(embedUrl, VIEW_NAMES[S.view] || 'Page'); }
      else if (act === 'scene') { if (id === P.live) toast(sceneOf(id).name + ' is on air now.'); else setNext(id); }
      else if (act === 'scene-set') setView(id === 'quiz' ? 'design:quiz' : 'design:wall');
      else if (act === 'scene-view') { S.list = !S.list; savePrefs(); paintScenes(); }
      else if (act === 'line-black') { if (P.live === 'black') toast('The screen is dark now.'); else setNext('black'); }
      else if (act === 'mix-reset') { barLatch = false; if (P.mix) { P.mix = 0; send(); } byId('tbar').value = '0'; paintMix(); }
      else if (act === 'take') take(S.fade);
      else if (act === 'cut') take(0);
      else if (act === 'live') { S.liveView = d('on') !== '0'; savePrefs(); paintProgram(); paintTop(); }
      else if (act === 'filter') { S.filter = d('filter') || 'all'; paintNotes(); }
      else if (act === 'note-sel') {
        S.sel = id && S.sel !== id ? id : '';
        if (S.sel && S.hidden.insp) showPanel('insp', true);
        paintNotes();
      }
      else if (act === 'note-ok') noteAction('approve', id);
      else if (act === 'note-del') { if (arm('note:' + id)) noteAction('delete', id); }
      else if (act === 'approve-next') approveNext();
      else if (act === 'approve-all') {
        var n = counts().waiting;
        if (!n) toast('No notes are waiting.');
        else if (from) ask(anchor, 'Approve all ' + n + ' waiting notes?', 'They go on the wall at once.', 'Approve all', function () { noteAction('approve-all'); });
        else if (arm('approve-all')) noteAction('approve-all');
      }
      else if (act === 'quiz') {
        var qa = d('act');
        if (from && qa === 'close') ask(anchor, 'Close the quiz to answers?', 'No more answers come in. You can open the quiz again.', 'Close the quiz', function () { quizAction('close', true); });
        else if (from && qa === 'show-exit') ask(anchor, 'End the results show?', 'The results leave the big screen.', 'End the show', function () { quizAction('show-exit', true); });
        else quizAction(qa);
      }
      else if (act === 'copy') copyText(d('copy'));
      else if (act === 'open') openPage(d('url'), 'Screen page');
      else if (act === 'chart-demo') openPage(withPin(DIR + 'quiz.html?view=screen&demo=1'), 'Result charts, with sample answers');
      else if (act === 'x-notes') exportNotes();
      else if (act === 'x-guests') exportGuests();
      else if (act === 'x-quiz') exportQuiz();
      else if (act === 'x-book') openBook();
      else if (act === 'area-max') { if (slot) { S.max = S.max === slot ? '' : slot; applyLayout(); } }
      else if (act === 'area-hide') { if (slot) showPanel(S.layout[slot], false); }
      else if (act === 'area-swap') { if (slot) swapArea(slot, d('type')); }
      else if (act === 'panel-toggle') showPanel(d('type'), !!S.hidden[d('type')]);
      else if (act === 'layout-reset') {
        S.layout = copy(DEFAULT_LAYOUT);
        S.sizes = copy(DEFAULT_SIZES);
        S.hidden = {};
        S.max = '';
        savePrefs();
        applySizes();
        applyLayout();
        toast('The windows are back in their places.');
      }
      else if (act === 'ask-yes') { var fn = askFn; closeFloat(); if (fn) fn(); }
      else if (act === 'ask-no') closeFloat();
      else if (act === 'signout') location.href = '?signout=1';
    }

    // ---------- clicks, keys, dragging ----------
    byId('room').classList.toggle('no-rail', !S.rail);
    applySizes();
    applyLayout();

    app.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-do],[data-menu],[data-scene]');
      var active = document.activeElement;
      // After a mouse click the key lets go of the keyboard, so Enter stays the Take key.
      if (ev.detail > 0 && active && active !== document.body && ['INPUT', 'SELECT', 'TEXTAREA'].indexOf(active.tagName) < 0) active.blur();
      var inside = ev.target.closest('.dd,.pop');
      if (!t) { if (!inside) closeFloat(); return; }
      if (t.hasAttribute('data-menu')) { openMenu(t.getAttribute('data-menu'), t); return; }
      if (t.hasAttribute('data-scene')) {
        var id = t.getAttribute('data-scene');
        closeFloat();
        if (ev.detail >= 2 && id !== P.live && sceneOf(id)) { P.next = id; P.mix = 0; take(S.fade); } else setNext(id);
        return;
      }
      var act = t.getAttribute('data-do');
      if (inside && inside.classList.contains('dd')) {
        var from = popAnchor;
        closeFloat();
        run(act, t, from);
        return;
      }
      if (inside) { run(act, t, popAnchor); return; }
      if (['guest', 'link', 'tools', 'panels', 'area-add', 'area-opt'].indexOf(act) < 0) closeFloat();
      run(act, t, null);
    });
    // With one menu of the top bar open, moving to another name opens that one.
    app.addEventListener('mouseover', function (ev) {
      if (popKind.indexOf('menu:') !== 0 || !popAnchor || !popAnchor.classList.contains('menu-top')) return;
      var top = ev.target.closest('.menu-top');
      if (top && top !== popAnchor) openMenu(top.getAttribute('data-menu'), top);
    });
    app.addEventListener('input', function (ev) {
      if (ev.target.id === 'guest-search') { S.search = ev.target.value; paintGuests(); }
      else if (ev.target.id === 'tbar') barInput(Number(ev.target.value));
    });
    app.addEventListener('change', function (ev) {
      var el = ev.target;
      if (el.id === 'fade') {
        S.fade = FADES.indexOf(Number(el.value)) >= 0 ? Number(el.value) : 800;
        savePrefs();
        paintProgram();
        el.blur();
      } else if (el.id === 'tbar') barRelease();
      else if (el.hasAttribute('data-area')) { swapArea(el.getAttribute('data-area'), el.value); el.blur(); }
    });
    // Letting go of the fader gives the keyboard back, so Enter is the Take key again.
    window.addEventListener('pointerup', function () {
      var bar = byId('tbar');
      if (document.activeElement !== bar) return;
      barRelease();
      bar.blur();
    });

    app.addEventListener('pointerdown', function (ev) {
      var el = ev.target.closest('.split[data-split]');
      if (!el || ev.button !== 0) return;
      ev.preventDefault();
      var kind = el.getAttribute('data-split');
      drag = { kind: kind, el: el, id: ev.pointerId, x: ev.clientX, y: ev.clientY, from: S.sizes[kind], h: byId('c-mid').getBoundingClientRect().height || 1 };
      el.classList.add('drag');
      try { el.setPointerCapture(ev.pointerId); } catch (err) {}
    });
    app.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      var v = drag.kind === 'left' ? drag.from + dx : drag.kind === 'right' ? drag.from - dx : drag.kind === 'top' ? drag.from + dy / drag.h : drag.from - dy;
      S.sizes[drag.kind] = clamp(v, LIMITS[drag.kind][0], LIMITS[drag.kind][1]);
      applySizes();
      layoutFrames();
    });
    function endDrag(ev) {
      if (!drag || (ev && ev.pointerId !== drag.id)) return;
      drag.el.classList.remove('drag');
      drag = null;
      savePrefs();
      layoutFrames();
    }
    app.addEventListener('pointerup', endDrag);
    app.addEventListener('pointercancel', endDrag);
    app.addEventListener('dblclick', function (ev) {
      var el = ev.target.closest('.split[data-split]');
      if (!el) return;
      var kind = el.getAttribute('data-split');
      S.sizes[kind] = DEFAULT_SIZES[kind];
      savePrefs();
      applySizes();
      layoutFrames();
    });

    document.addEventListener('keydown', function (ev) {
      if (document.querySelector('#scan-dialog[open]')) return;
      if (ev.key === 'Escape') { closeFloat(); return; }
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || S.view !== 'show') return;
      if (ev.key === 'F9') { ev.preventDefault(); approveNext(); return; }
      var el = ev.target;
      var tag = el && el.tagName;
      if (tag === 'DIV' && el.hasAttribute('data-scene') && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); setNext(el.getAttribute('data-scene')); return; }
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
      var scene = SCENES.filter(function (s) { return s.key === ev.key; })[0];
      if (scene) { ev.preventDefault(); setNext(scene.id); return; }
      if (ev.key === 'Enter') { ev.preventDefault(); take(ev.shiftKey ? 0 : S.fade); }
    });
    window.addEventListener('resize', function () { closeFloat(); layoutFrames(); });
    if (window.ResizeObserver) {
      var watcher = new ResizeObserver(function () { layoutFrames(); });
      ['mon-live', 'mon-next', 'ws'].forEach(function (id) { watcher.observe(byId(id)); });
    }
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
      var wantHost = !S.host || Date.now() - S.hostAt > (S.hidden.guests ? 12000 : 6000);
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
      if (!stored || staleMix) commit();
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
          '<a class="k go" href="' + esc(withPin(DIR + 'quiz.html?view=home')) + '">Go to the guest page</a></div>';
        document.body.appendChild(el);
      });
    }
  }

  if (OUT) startOutput();
  else startRoom();
})();
