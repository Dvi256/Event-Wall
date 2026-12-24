/* Control Room for the Message Wall and the quiz.
 *
 *   studio.html                      the control room (host computer)
 *   studio.html?out=1                the output window for the LED screen or projector
 *   studio.html?out=1&only=welcome   one built-in scene on its own (used by the monitors)
 *
 * The control room tells its output window what to show through the browser itself.
 * On the local wall the server passes the programme on too, so an output in OBS, in another
 * browser or on the other laptop follows, and two control rooms can work side by side.
 * The scan window patches only its own settings. Note moderation, the quiz
 * and the programme keep their separate controls.
 *
 * The questions for the couple are a scene of their own, apart from the guest quiz.
 * The event's settings hold the title and the questions (cfg.couple). The programme
 * holds which question is on the screen. The rings under it show how far the round is, or, when the
 * event counts matching answers (cfg.couple.match), which answers matched.
 */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var OUT = params.has('out');
  var ONLY = OUT ? String(params.get('only') || '') : '';
  var PIN = String(params.get('e') || params.get('wall') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64);
  var DIR = location.pathname.replace(/[^/]*$/, '');
  var projectKey = '';       // the event this page belongs to, so a late change never lands in another one
  var CHANNEL = 'studio:' + DIR;
  var PROGRAM_KEY = 'studio_program_v1:' + DIR;
  var PREFS_KEY = 'studio_prefs_v1:' + DIR;
  var OUTPUT_NAME = 'event-wall-output-' + location.port;
  var REHEARSAL = !!window.WALL_REHEARSAL;      // the practice copy, served by tools/phone-preview.js
  var ONLINE = !!window.WALL_ONLINE_ACTIVE;     // the wall on the internet: wall-online.js answers instead of the wall server
  var BESIDE_PHONE = !!(window.frameElement && window.frameElement.id === 'studio');      // that copy with its phone on the right
  var DOT = ' \u00b7 ';
  var app = document.getElementById('app');

  // What the big screen can show. "page" is an existing page of the wall; no page means built in.
  var SCENES = [
    { id: 'welcome', key: '1', name: 'Welcome', hint: 'Names and the code to join', page: 'studio.html?out=1&only=welcome' },
    { id: 'wall', key: '2', name: 'Message wall', hint: 'Notes and selfies from guests', page: '?display=led' },
    { id: 'quiz', key: '3', name: 'Quiz', hint: 'Join code, then the results show', page: 'quiz.html?view=screen' },
    { id: 'couple', key: '4', name: 'Couple Q&A', hint: 'Questions for the couple', page: 'studio.html?out=1&only=couple' },
    { id: 'thanks', key: '5', name: 'Thank you', hint: 'Closing card', page: 'studio.html?out=1&only=thanks' },
    { id: 'black', key: '6', name: 'Blackout', hint: 'A dark screen', page: '' }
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
    rings: '<circle cx="5.75" cy="8" r="4" class="showave-icon-tone" fill="currentColor" stroke="none" opacity=".3"/><circle cx="5.75" cy="8" r="4"/><circle cx="10.25" cy="8" r="4"/>',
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
    value = String(window.wallMedia(value) || '');
    if (/^data:image\//i.test(value) || /^https?:\/\//i.test(value) || /^\/[^/\\]/.test(value)) return value;
    return '';
  }
  function qrSrc(data) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.scanCodeSvg(data));
  }
  function siteBase(state) { return ((state && state.baseUrl) || location.origin) + DIR; }
  function guestUrl(state) { return window.guestQrUrl(withPin(siteBase(state) + 'quiz.html?view=home')); }
  // The questions for the couple, as saved with the event. "name" is the short form for the list of scenes.
  var COUPLE_MAX = 12;
  function coupleOf(state) {
    var c = (state && state.cfg && state.cfg.couple) || {};
    var title = String(c.title || '').trim();
    return {
      title: title || 'Questions for the couple',
      name: title.replace(/^the\s+/i, '') || 'Couple Q&A',
      match: c.match === true,
      questions: (Array.isArray(c.questions) ? c.questions : []).map(function (q) { return String(q == null ? '' : q).trim(); })
        .filter(Boolean).slice(0, COUPLE_MAX)
    };
  }
  function artwork(value) {
    if (!value) return '';
    if (/^data:image\//i.test(value)) return value;
    try {
      var url = new URL(value, location.href);
      // The online wall keeps its pictures in its own store, at another address.
      var stored = ONLINE && url.href.indexOf(String((window.WALL_ONLINE || {}).supabaseUrl).replace(/\/+$/, '') + '/storage/') === 0;
      return stored || url.origin === location.origin ? url.href : '';
    } catch (err) { return ''; }
  }
  function aspect(cfg) {
    var w = Number(cfg && cfg.outputWidth), h = Number(cfg && cfg.outputHeight);
    return w > 0 && h > 0 && Number.isFinite(w / h) ? w / h : 0;
  }
  function eventInfo(state) {
    var cfg = (state && state.cfg) || {};
    var brand = window.EVENT_BRAND || {};
    return {
      names: String(cfg.names || (state && state.project && state.project.name) || ''),
      date: String(cfg.date || ''),
      type: cfg.eventType === 'conference' || cfg.eventType === 'event' ? cfg.eventType : 'wedding',      // a jubilee looks like a wedding
      prompt: String(cfg.welcome || cfg.audiencePrompt || 'Leave us a message'),
      logo: artwork(cfg.eventLogo || brand.logoAnimated || brand.logo),
      bg: cfg.stageBgOn ? artwork(cfg.stageBgImage) : '',
      dim: Math.max(0, Math.min(100, Number(cfg.stageBgDim ?? 35) || 0)) / 100,
      aspect: aspect(cfg),
      guestUrl: guestUrl(state),
      couple: coupleOf(state)
    };
  }

  var moving = false;      // while an event file is loaded as a new event
  function api(path, body, limit) {
    if (projectKey && body && body.action) body = Object.assign({ projectKey: projectKey }, body);
    var opts = body === undefined ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    if (limit && window.AbortController) {      // an answer that hangs counts as no answer
      var stop = new AbortController();
      opts.signal = stop.signal;
      setTimeout(function () { stop.abort(); }, limit);
    }
    return window.wallFetch(path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || 'The wall did not answer (' + res.status + ')');
          err.status = res.status;
          throw err;
        }
        var active = data.project && data.project.key;
        if (active && !projectKey) projectKey = active;
        else if (active && active !== projectKey && !moving) {      // another event was chosen: this page still holds the old one
          location.reload();
          throw new Error('The active event changed.');
        }
        return data;
      });
    });
  }

  function cleanProgram(p) {
    if (!p || !sceneOf(p.live)) return null;
    var fade = Number(p.fade);
    var mix = Math.round(Number(p.mix)) || 0;     // how far the T-fader is pushed, 1 to 99
    var step = Math.round(Number(p.step)) || 0;   // the couple's scene: 0 is the title card, then the question's number
    return {
      live: p.live, next: sceneOf(p.next) ? p.next : '', fade: fade >= 0 && fade <= 5000 ? fade : 800, mix: mix > 0 && mix < 100 ? mix : 0, at: Number(p.at) || 0,
      step: Math.max(0, Math.min(COUPLE_MAX, step)), stepAt: Number(p.stepAt) || 0,
      lit: (Array.isArray(p.lit) ? p.lit : []).filter(function (n, i, all) { return n >= 1 && n <= COUPLE_MAX && n % 1 === 0 && all.indexOf(n) === i; })
    };
  }
  function loadProgram() {
    try { return cleanProgram(JSON.parse(localStorage.getItem(PROGRAM_KEY) || 'null')); } catch (err) { return null; }
  }

  var bus = null;
  function say(message) { try { if (bus) bus.postMessage(message); } catch (err) {} }

  // The wall server passes the programme on to pages this browser cannot reach. Only a page that is a
  // window of its own asks: a page inside another one hears it from there. Online the database does the
  // same, over the internet, so there the pages ask less often.
  var SHARED = window.parent === window;
  function pace(here, online) { return ONLINE ? online : here; }
  var IN_OBS = !!window.obsstudio;
  var ME = ('p' + Math.random().toString(36).slice(2)).slice(0, 12);
  function askServer(as, body) {
    return api('./api/program?as=' + as + '&me=' + ME + (IN_OBS ? '&in=obs' : '') + (OUT ? '&size=' + innerWidth + 'x' + innerHeight : ''), body, pace(3000, 7000));
  }

  // The same invitation appears on Preview, Programme and the independent display.
  function cardHtml(id, info) {
    var frame = (info.bg ? '<img class="w-bg" alt="" src="' + esc(info.bg) + '">' +
      '<div class="w-shade" style="--shade:' + info.dim + '"></div>' : '') + '<div class="w-frame"></div>';
    var logo = info.logo ? '<img class="w-logo" alt="" src="' + esc(info.logo) + '">' : '';
    var inner = '<div class="w-inner ' + info.type + ' ' + id + '-card"><div class="w-main">' + logo;
    var line = '<div class="w-rule"><i></i></div>';
    var date = info.date ? '<div class="w-date">' + esc(info.date) + '</div>' : '';
    if (id === 'thanks') {
      return frame + inner + '<h1 class="w-names">Thank you</h1>' +
        '<div class="w-line">' + (info.type === 'wedding' ? 'for celebrating with us' : 'for joining us') + '</div>' +
        line + '<div class="w-kicker">' + esc(info.names) + '</div>' + date + '</div></div>';
    }
    var url = info.guestUrl;
    var local = /^(127\.|localhost$|\[::1\]$)/i.test(new URL(url).hostname);
    return frame + inner + '<div class="w-kicker">Welcome</div>' +
      '<h1 class="w-names">' + esc(info.names) + '</h1>' + date + line +
      '<div class="w-line">' + esc(info.prompt) + '</div></div><div class="w-join">' +
      '<div class="w-qr"><img alt="QR code for guests" src="' + esc(qrSrc(url)) + '"></div>' +
      '<div class="w-how">' + (local ? 'Local preview' : 'Scan to join') + '</div>' +
      '<div class="w-link">' + esc(url.replace(/^https?:\/\//, '')) + '</div></div></div>';
  }

  // What the couple's scene says above its row of rings: the title card, or one question.
  var WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  function coupleHtml(info, step) {
    var c = info.couple, n = c.questions.length;
    if (step) {
      return '<div class="c-head"><div class="w-kicker">' + esc(c.title) + '</div><div class="c-no">Question ' + step + '</div></div>' +
        '<div class="c-box"><div class="c-text">' + c.questions[step - 1].split(/\s*\n\s*/).map(function (line) { return '<p>' + esc(line) + '</p>'; }).join('') + '</div></div>';
    }
    var brand = window.EVENT_BRAND || {};
    var logo = brand.logoAnimated || brand.logo || '';
    return (logo ? '<img class="w-logo" alt="" src="' + esc(logo) + '">' : '') + '<h1 class="w-names">' + esc(c.title) + '</h1><div class="w-rule"><i></i></div>' +
      '<div class="w-line">' + (n ? WORDS[n] + (n === 1 ? ' question for ' : ' questions for ') : 'For ') + esc(info.names || 'the couple') + '</div>';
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
    document.title = ONLY ? 'Event Wall scene' : 'Event Wall · Programme';
    app.innerHTML = '<div class="stage" id="stage"></div>' + (ONLY ? ''
      : '<div class="catch" id="catch" aria-label="Click or press F for full screen"></div><div class="hint gone" id="hint"></div>');
    var stage = byId('stage');
    var layers = {};
    var liveId = '';
    var swapTimer = 0;
    var first = true;
    var info = eventInfo(null);
    var infoKey = '';
    var turn = { step: 0, lit: [] };      // where the couple's scene is
    var coupleShown = '';
    var state = {};

    // The frame has the requested aspect, even on a differently shaped projector.
    // Only the content scales. Text and QR modules stay square at every ratio.
    function fitCard(el) {
      var inner = el.querySelector('.w-inner');
      if (!inner || !stage.clientHeight || !inner.offsetHeight) return;
      var k = Math.min(1, stage.clientHeight * .85 / inner.offsetHeight);
      inner.style.transform = k < 1 ? 'scale(' + k + ')' : '';
    }
    function fitCards() {
      ['welcome', 'thanks'].forEach(function (id) { if (layers[id]) fitCard(layers[id]); });
      fitCouple();
    }
    if (window.ResizeObserver) new ResizeObserver(fitCards).observe(stage);

    function layerFor(id) {
      if (layers[id]) return layers[id];
      var scene = sceneOf(id);
      if (!scene) return null;
      var el;
      if (id === 'welcome' || id === 'thanks') {
        el = document.createElement('div');
        el.className = 'layer welcome';
        el.innerHTML = cardHtml(id, info);
      } else if (id === 'couple') {
        el = document.createElement('div');
        el.className = 'layer welcome couple';
        el.innerHTML = '<div class="w-frame"></div><div class="c-card"><div class="c-main"></div><div class="c-rings"></div></div>';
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
      if (id === 'couple') paintCouple();
      if (el.classList.contains('welcome')) fitCard(el);
      return el;
    }

    // Only the part that changed is drawn again, so a ring can light up while its question stays on the screen.
    // Nothing is drawn before the event's settings are here, so a wrong title never shows.
    function paintCouple() {
      var el = layers.couple;
      if (!el || !infoKey) return;
      var list = info.couple.questions, step = Math.min(turn.step, list.length);
      var main = el.querySelector('.c-main'), rings = el.querySelector('.c-rings');
      if (rings.children.length !== list.length) {
        rings.style.setProperty('--n', list.length);
        rings.innerHTML = list.map(function (q, i) { return '<i class="c-ring"><span></span><b>' + (i + 1) + '</b></i>'; }).join('');
      }
      Array.prototype.forEach.call(rings.children, function (ring, i) {
        ring.classList.toggle('lit', info.couple.match ? turn.lit.indexOf(i + 1) >= 0 : i < step);
        ring.classList.toggle('now', i + 1 === step);
      });
      var html = coupleHtml(info, step);
      if (html !== coupleShown) {
        coupleShown = html;
        main.className = 'c-main' + (step ? '' : ' opening');
        main.innerHTML = html;
      }
      fitCouple();
    }
    // The largest type that still fits: a short question fills the screen and a long one stays whole.
    function fitCouple() {
      var box = layers.couple && layers.couple.querySelector('.c-box');
      if (!box || !box.clientHeight) return;
      var type = box.firstChild;
      var lo = 8, hi = Math.min(stage.clientWidth * 0.056, stage.clientHeight * 0.1);
      for (var i = 0; i < 10; i++) {
        var size = (lo + hi) / 2;
        type.style.fontSize = size + 'px';
        if (type.offsetHeight <= box.clientHeight && type.scrollWidth <= box.clientWidth) lo = size;
        else hi = size;
      }
      // Rounded down: a hair more can push a word onto one line too many.
      var fitted = Math.floor(lo * 2) / 2;
      do { type.style.fontSize = fitted + 'px'; fitted -= 0.5; } while (fitted > 8 && (type.offsetHeight > box.clientHeight || type.scrollWidth > box.clientWidth));
    }
    function follow(program) {
      if (!program) return;
      turn = { step: program.step, lit: program.lit };
      paintCouple();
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
      el.style.transition = Date.now() - heardAt < 1500 ? 'none' : 'opacity .09s linear';   // steps from the server are further apart
      el.style.zIndex = '3';
      el.style.visibility = 'visible';
      el.style.opacity = String(Math.min(99, mix) / 100);
    }
    function apply(program) {
      if (!program) return;
      follow(program);
      if (program.next) layerFor(program.next);   // loaded ahead of the take
      show(program.live, first ? 0 : program.fade);
      first = false;
      setMix(program);
    }

    var stateStamp = '';
    function renderInfo() {
      var next = eventInfo(state);
      var key = JSON.stringify(next);
      if (key === infoKey) return;
      infoKey = key;
      info = next;
      stage.style.width = info.aspect ? 'min(100vw, ' + (100 * info.aspect) + 'vh)' : '';
      stage.style.height = info.aspect ? 'min(100vh, ' + (100 / info.aspect) + 'vw)' : '';
      ['welcome', 'thanks'].forEach(function (id) { if (layers[id]) layers[id].innerHTML = cardHtml(id, info); });
      paintCouple();
      fitCards();
    }
    function refreshInfo() {
      api('./api/state?notes=0' + (stateStamp ? '&since=' + encodeURIComponent(stateStamp) : '')).then(function (data) {
        if (data.unchanged) return;
        stateStamp = data.stamp || '';
        state = data;
        renderInfo();
      }).catch(function () {});
    }

    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fitCouple);

    // ---------- following the control room ----------
    // A control room in this browser is heard at once. The server brings what was changed in another browser
    // or on the other laptop. After a word from this browser the server has to wait a moment, so that an
    // older answer never puts an older scene back on the screen.
    var started = false;
    var heardAt = 0;
    var playing = '';        // which of the server's programmes is on the screen
    var settings = '';
    var quickUntil = 0;
    var linked = true;
    function play(program) {
      if (ONLY) follow(program);
      else apply(program);
    }
    function start(program) {
      if (started) return;
      started = true;
      play(program || cleanProgram({ live: 'welcome', next: '', fade: 0 }));
      if (ONLY) show(sceneOf(ONLY) ? ONLY : 'welcome', 0);
    }
    function heard(program) {
      heardAt = Date.now();
      if (started) play(program);
      else start(program);
    }
    function listen() {
      askServer('out').then(function (a) {
        var program = cleanProgram(a.program);
        var key = a.boot + '.' + a.rev;
        setLinked(true);
        if (!started) {
          if (program) playing = key;
          start(program || loadProgram());
        } else if (program && key !== playing && Date.now() - heardAt > 1500) {
          playing = key;
          quickUntil = Date.now() + 1500;
          play(program);
        }
        if (settings && settings !== a.settings) refreshInfo();
        settings = a.settings;
        return Date.now() < quickUntil ? pace(40, 250) : pace(200, 700);
      }, function (err) {
        if (err.status === 403) setLinked(false);
        start(loadProgram());
        return err.status === 403 || err.status === 404 ? 5000 : pace(1000, 2000);
      }).then(function (wait) { setTimeout(listen, wait); });
    }
    // A computer that has not been let in cannot know what is on air. The page says so, but never inside OBS:
    // that picture may be on the big screen.
    function setLinked(yes) {
      var hint = byId('hint');
      if (yes === linked || !hint || IN_OBS) return;
      linked = yes;
      if (!yes) hint.textContent = 'This screen does not follow the control room yet. On the main computer press Output, then On the other laptop, and open that link here.';
      hint.classList.toggle('gone', yes);
    }

    if (bus) {
      bus.onmessage = function (ev) {
        var m = ev.data || {};
        if (m.type === 'program') { if (!SHARED || m.via !== 'server') heard(cleanProgram(m.program)); }
        else if (m.type === 'info') refreshInfo();
        else if (m.type === 'who' && !ONLY) ping();
      };
    } else window.addEventListener('storage', function (ev) { if (ev.key === PROGRAM_KEY) heard(loadProgram()); });
    if (SHARED) {
      listen();
      setTimeout(function () { start(loadProgram()); }, 1500);
    } else start(loadProgram());

    if (!ONLY) {
      ping();
      window.addEventListener('resize', ping);
      setInterval(ping, 2000);
      window.addEventListener('pagehide', function () { say({ type: 'out-closed' }); });

      var idleTimer = 0;
      var toggleFull = function () {
        try {
          var p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
          if (p && p.catch) p.catch(function () {});
        } catch (err) {}
      };
      byId('catch').addEventListener('click', toggleFull);
      document.addEventListener('keydown', function (ev) { if (ev.key === 'f' || ev.key === 'F') toggleFull(); });
      // The words show only while the mouse moves over a window that is not full screen yet, so the room never sees them.
      var hint = byId('hint');
      var hush = function () { if (linked) hint.classList.add('gone'); };
      document.addEventListener('fullscreenchange', hush);
      document.addEventListener('mousemove', function () {
        document.body.classList.remove('idle');
        if (linked && !IN_OBS && !document.fullscreenElement) { hint.textContent = 'Click for full screen'; hint.classList.remove('gone'); }
        clearTimeout(idleTimer);
        idleTimer = setTimeout(function () { document.body.classList.add('idle'); hush(); }, 2500);
      });
    }
    function ping() { say({ type: 'out', at: Date.now(), width: innerWidth, height: innerHeight }); }

    refreshInfo();
    setInterval(refreshInfo, 5000);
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
    couple: { icon: 'rings', bg: '#0f9d8a', fg: '#fff', thumb: '<rect width="80" height="45" fill="#0a1030"/><circle cx="40" cy="-8" r="30" fill="#3d6fe0" opacity=".4"/>' +
      '<rect x="14" y="20" width="52" height="3.5" rx="1.75" fill="#f4f6ff"/><rect x="24" y="26" width="32" height="2.5" rx="1.25" fill="#c3cae7" opacity=".75"/>' +
      '<g fill="none" stroke-width="1.6"><path stroke="#eef2fb" d="M10.2 36.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M19.2 36.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M28.2 36.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0"/>' +
      '<path stroke="#59648f" d="M37.2 36.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M46.2 36.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M55.2 36.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M64.2 36.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0"/></g>' },
    thanks: { icon: 'heart', bg: '#901f93', fg: '#fff', thumb: '<rect width="80" height="45" fill="#0a1030"/><circle cx="40" cy="54" r="34" fill="#3d6fe0" opacity=".35"/>' +
      '<path d="M40 32c-7.5-5-10.5-8.3-10.5-12.3a5.3 5.3 0 0 1 10.5-1.4 5.3 5.3 0 0 1 10.5 1.4c0 4-3 7.3-10.5 12.3Z" fill="#e9c98b"/>' },
    black: { icon: 'moon', bg: '#c6bcd0', fg: '#572c5f', thumb: '<rect width="80" height="45" fill="#000"/>' }
  };

  function startRoom() {
    document.title = REHEARSAL ? 'Rehearsal' : 'Control Room';
    var BRAND = window.EVENT_BRAND || {};
    var prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (err) {}
    var stored = loadProgram();
    var staleMix = !!(stored && stored.mix);
    var P = stored || { live: 'welcome', next: 'wall', fade: 800, mix: 0, at: 0, step: 0, stepAt: 0, lit: [] };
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
      online: ONLINE, connected: null,
      filter: 'all', armed: '', busy: false, outSeen: 0, search: '', sel: '',
      view: 'show', max: '',
      liveView: prefs.liveView !== false,
      fade: FADES.indexOf(Number(prefs.fade)) >= 0 ? Number(prefs.fade) : 800,
      list: prefs.list === true, rail: prefs.rail !== false,
      layout: goodLayout(prefs.layout) || copy(DEFAULT_LAYOUT),
      hidden: goodHidden(prefs.hidden),
      autoLeft: prefs.autoLeft ?? !prefs.sizes?.left,
      sizes: goodSizes(prefs.sizes)
    };
    var outWin = null;
    // An operator's desktop can be ultrawide or portrait. Only the event
    // canvas or a connected display in Fit mode can change the monitor format.
    var defaultSize = { width: 1920, height: 1080 };
    var outputSize = null;       // of a window of this browser. The server knows the size of the others
    var monitorAspect = 0;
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
    var stepped = 0;        // when the couple's scene last moved, so a double press moves one question only

    function savePrefs() {
      try {
        var raw = JSON.stringify({ liveView: S.liveView, fade: S.fade, list: S.list, rail: S.rail, layout: S.layout, hidden: S.hidden, sizes: S.sizes, autoLeft: S.autoLeft });
        localStorage.setItem(PREFS_KEY, raw);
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
      scenes: '<div class="sc-rail"><div class="sc-dock"><div class="dockhead"><span class="grow">Scenes</span>' + sq('scene-view', 'grid', 'Show scene thumbnails', ' aria-controls="scenes"') + '</div>' +
        '<div id="scenes"></div><p class="sc-note">Click a scene to line it up in Preview, then Take. Double-click puts it on air. The cog opens its settings.</p></div></div>',
      pvw: '<div class="mon"><div class="mh"><strong>Preview</strong><span class="mon-size"></span><span class="grow"></span><span class="sub" id="next-name"></span>' +
        key('open-next', 'Open', 'Open this scene in a new tab, for a second screen') + '</div>' +
        '<div class="viewport"><div class="frame pvw"><div class="scr" id="mon-next"></div></div></div></div>',
      pgm: '<div class="mon"><div class="mh"><strong>Programme</strong><span class="mon-size"></span><span class="sub" id="live-name"></span><span class="grow"></span>' +
        '<span class="flag" id="flag"><i></i><span id="flag-text">Off air</span></span>' +
        '<button type="button" class="hk pgm-open" data-do="output" title="Open Programme on a separate display. Click the display for full screen." aria-label="Open Programme display">' + icon('screen') + '<span>Display</span></button></div>' +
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
      guests: '<div class="mh"><strong>Guests</strong><span class="grow"></span><span class="sub" id="g-count"></span>' + (REHEARSAL ? '' : key('invites', 'Invitations…', 'Who can play the quiz: the list of invitations')) + key('x-guests', 'Export', 'Save the guest list as a spreadsheet file') + '</div>' +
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
              '<button type="button" class="tb guest" data-do="guest-win" title="Open the guest screen">' + icon('screen') + '<span>Guest screen</span></button>' +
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
    // The guest phone has a place in the room itself: below the notes, beside Programme or floating. On the live wall it
    // is a real guest page. In a rehearsal it is private. The online room keeps the older window, and so does a room
    // that is itself shown beside a phone.
    var phone = null;
    if (!S.online && !BESIDE_PHONE) {
      import('./dock.js').then(function (dock) {
        phone = dock.mountPhone({ rehearsal: REHEARSAL, origin: location.origin }, {
          windows: !NO_WINDOWS,
          layout: function () { applyLayout(); paintTop(); paintStatus(); },
          notify: function (message) { toast(message); },
          preview: function () { setView('ws:led'); }
        });
        applyLayout();
        paintTop();
      }).catch(function () { phone = null; });
    }
    function applySizes() {
      var st = byId('ws').style, z = S.sizes;
      st.setProperty('--w-left', S.autoLeft ? 'clamp(232px,16vw,420px)' : Math.round(z.left) + 'px');
      st.setProperty('--w-right', Math.round(z.right) + 'px');
      st.setProperty('--f-top', z.top.toFixed(4));
      st.setProperty('--h-links', Math.round(z.links) + 'px');
      st.setProperty('--h-insp', Math.round(z.insp) + 'px');
      st.setProperty('--phone-insp', z.insp === DEFAULT_SIZES.insp ? '10%' : Math.round(z.insp) + 'px');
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
      phone?.sync(!S.max && S.view === 'show');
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
      keep('');
      shared.changedAt = Date.now();
      push();
    }
    // Remembered in this browser and told to its other pages.
    function keep(via) {
      P.at = Date.now();
      try { localStorage.setItem(PROGRAM_KEY, JSON.stringify(P)); } catch (err) {}
      say({ type: 'program', program: P, via: via });
    }

    // ---------- one programme for every control room and screen ----------
    // A control room sends only what it changed and takes everything else from the wall server, so two of them
    // can work side by side. A change that could not be sent within a few seconds is dropped: it must not
    // reach the big screen when the connection comes back minutes later.
    var FIELDS = ['live', 'next', 'fade', 'mix', 'step', 'lit'];
    var shared = { base: fieldsOf(P), boot: '', rev: 0, busy: false, joined: false, up: false, changedAt: 0, quickUntil: 0, screens: [], size: null };
    function fieldsOf(from) {
      var out = {};
      FIELDS.forEach(function (f) { out[f] = copy(from[f]); });
      return out;
    }
    function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    function push(whole) {
      if (!SHARED || !shared.joined || shared.busy) return;
      var sent = fieldsOf(P), set = {};
      FIELDS.forEach(function (f) { if (!same(sent[f], shared.base[f])) set[f] = sent[f]; });
      if (!whole && !Object.keys(set).length) return;
      shared.busy = true;
      askServer('room', whole ? { seed: sent, roundAge: P.stepAt ? Date.now() - P.stepAt : 0 } : { set: set }).then(function (a) {
        shared.busy = false;
        hear(a, sent);
      }, function () { shared.busy = false; });
    }
    function hear(a, sent) {
      if (a.boot === shared.boot && a.rev < shared.rev) return;      // overtaken by a newer answer
      shared.boot = a.boot;
      shared.rev = a.rev;
      shared.screens = a.screens || [];
      if (!same(shared.size, a.size || null)) { shared.size = a.size || null; layoutFrames(); }
      var theirs = cleanProgram(a.program);
      if (!theirs) { if (!sent) push(true); return; }                // the server was started again: it gets ours
      var base = sent || shared.base;
      var late = Date.now() - shared.changedAt > 4000;
      var moved = false, lost = false;
      FIELDS.forEach(function (f) {
        if (same(P[f], theirs[f])) return;
        if (!same(P[f], base[f])) {
          if (!late) return;                                         // changed here a moment ago: it goes out next
          lost = true;
        }
        P[f] = theirs[f];
        moved = true;
      });
      shared.base = fieldsOf(theirs);
      if (moved) {
        P.stepAt = Date.now() - (Number(a.roundAge) || 0);
        shared.quickUntil = Date.now() + 1500;
        keep('server');
        paintProgram();
        paintQuiz();
      }
      if (lost) toast('The connection was lost, so your last change was not sent. This is what is on air now.', true);
      push();
    }
    function join() {
      askServer('room').then(function (a) {
        shared.joined = shared.up = true;
        if (a.program) {
          hear(a);
          if (dropOldRound()) commit();
          return;
        }
        if (dropOldRound() || !stored || staleMix) commit();
        push(true);
      }, function () {
        shared.joined = true;
        if (dropOldRound() || !stored || staleMix) commit();
      }).then(function () { setTimeout(keepUp, pace(400, 1000)); });
    }
    function keepUp() {
      (shared.busy ? Promise.resolve(null) : askServer('room')).then(function (a) {
        if (a) {
          shared.up = true;
          if (!shared.busy) hear(a);
        }
        return Date.now() < shared.quickUntil ? pace(60, 250) : pace(400, 1000);
      }, function (err) {
        shared.up = false;
        return err.status === 404 ? 5000 : pace(800, 2000);
      }).then(function (wait) { setTimeout(keepUp, wait); });
    }
    // Where the output is open, as far as the server can tell.
    function screenNames() {
      return [['obs', 'OBS'], ['main', 'main computer'], ['other', ONLINE ? 'output window' : 'laptop']].filter(function (s) { return shared.screens.indexOf(s[0]) >= 0; })
        .map(function (s) { return s[1]; });
    }

    function commit() {
      send();
      paintProgram();
      paintQuiz();
    }
    function setNext(id) {
      if (!sceneOf(id) || id === P.live || id === P.next) return;
      if (id === 'couple') dropOldRound();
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
    function monitorLabel(size) {
      var label = size.width + ' × ' + size.height;
      var a = size.width, b = size.height;
      while (b) { var remainder = a % b; a = b; b = remainder; }
      return a > 1 ? label + ' · ' + size.width / a + ':' + size.height / a : label;
    }
    // The moving previews are real pages, laid over the two monitors. A page keeps running when its
    // scene moves from Preview to Programme, so nothing reloads at a take.
    function layoutFrames() {
      var cfg = S.wall && S.wall.cfg;
      var fixed = aspect(cfg);
      var size = fixed ? { width: Number(cfg.outputWidth), height: Number(cfg.outputHeight) }
        : (outputHere() && outputSize) || shared.size || defaultSize;
      var ratio = size.width / size.height;
      var label = monitorLabel(size);
      var source = fixed ? 'The size set for the event' : size === defaultSize ? 'The usual size, until the output is open' : 'The size of the output that is open';
      var title = source + ' · ' + label;
      app.querySelectorAll('.mon-size').forEach(function (badge) {
        if (badge.textContent !== label) badge.textContent = label;
        if (badge.title !== title) badge.title = title;
      });
      if (ratio !== monitorAspect) {
        monitorAspect = ratio;
        app.style.setProperty('--monitor-ratio', ratio);
      }
      // Render Full HD at native resolution. Keep large LED previews bounded
      // and use the same scale on both axes when fitting the dock.
      var scale = Math.min(1, 2400 / Math.max(size.width, size.height));
      var w = size.width * scale, h = size.height * scale;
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
        var k = Math.min(r.width / w, r.height / h);
        if (!(k > 0)) {
          if (frame) frame.style.visibility = 'hidden';
          return;
        }
        if (!frame) {
          frame = document.createElement('iframe');
          frame.setAttribute('title', scene.name + ' preview');
          frame.setAttribute('tabindex', '-1');
          frame.setAttribute('aria-hidden', 'true');
          frame.src = pageUrl(scene);
          byId('frames').appendChild(frame);
          frames[id] = frame;
        }
        frame.style.width = w + 'px';
        frame.style.height = h + 'px';
        var x = r.left + (r.width - k * w) / 2;
        var y = r.top + (r.height - k * h) / 2;
        frame.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px) scale(' + k.toFixed(6) + ')';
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
      if (q.mode !== 'open') return { idle: 'Not started', lobby: 'The lobby is open', scores: 'Leaderboard', ended: 'Final results' }[q.status] || 'Question ' + ((q.index || 0) + 1) + ' of ' + (q.total || 0);
      if (q.status === 'play') return 'Open: ' + (q.playing || 0) + ' started';
      if (q.status === 'show') return 'Results show is running';
      if (q.status === 'closed') return 'Closed to answers';
      return 'Not open yet';
    }
    function sceneHint(scene) {
      if (scene.id === 'wall' && S.wall) return plural(counts().live, 'note on the wall', 'notes on the wall');
      if (scene.id === 'quiz' && S.quiz) return quizShort(S.quiz);
      if (scene.id === 'couple' && S.wall) {
        var r = round();
        return !r.n ? 'No questions yet' : r.step ? 'Question ' + r.step + ' of ' + r.n + (r.match && r.lit.length ? DOT + r.lit.length + ' lit' : '') : 'Title card' + DOT + plural(r.n, 'question', 'questions');
      }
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
      var list = byId('scenes'), toggle = list.parentNode.querySelector('[data-do="scene-view"]');
      var focused = list.contains(document.activeElement) ? document.activeElement : null;
      var oldRow = focused && focused.closest('[data-scene]');
      list.className = S.list ? 'list' : '';
      if (toggle.getAttribute('aria-pressed') !== String(!S.list)) {
        toggle.setAttribute('aria-pressed', String(!S.list));
        toggle.title = S.list ? 'Show scene thumbnails' : 'Show the short list';
        toggle.innerHTML = icon(S.list ? 'grid' : 'menu');
      }
      put('scenes', SCENES.map(function (scene) {
        var live = scene.id === P.live;
        var next = !live && !none && scene.id === P.next;
        var hint=esc(sceneHint(scene));
        return '<div class="scn' + (live ? ' live' : next ? ' next' : '') + '" data-scene="' + scene.id + '">' +
          '<button type="button" class="scn-cue" aria-pressed="' + next + '" title="' + esc(scene.name) + ' · ' + hint + '">' +
          '<span class="thumb"><svg viewBox="0 0 80 45" aria-hidden="true">' + ART[scene.id].thumb + '</svg></span>' +
          '<span class="nm"><span class="scn-flags"><span class="scn-index">' + scene.key + '</span>' +
          (live ? '<span class="tg air">ON AIR</span>' : next ? '<span class="tg nx">NEXT</span>' : '') +
          '</span><b>' + esc(scene.name) + '</b><small>' + hint + '</small></span></button>' +
          '<button type="button" class="scn-gear" data-do="scene-set" data-id="' + scene.id + '" title="Settings for this scene" aria-label="Settings for ' + esc(scene.name) + '">' + icon('gear') + '</button></div>' +
          (scene.id === 'couple' ? coupleKeys() : scene.id === 'wall' ? wallBox() : scene.id === 'quiz' && isUp('quiz') ? quizBox() : '');
      }).join(''));
      // Keep Enter on the same control when a new preview or note count redraws the list.
      if (oldRow && !focused.isConnected) {
        var control = focused.classList.contains('scn-gear') ? '.scn-gear' : '.scn-cue';
        list.querySelector('[data-scene="' + oldRow.dataset.scene + '"] ' + control)?.focus({preventScroll:true});
      }
    }

    // ---------- the box under a scene ----------
    // A scene with steps opens a box while it is on air or lined up: what is showing, then its two keys, always in the same places.
    function isUp(id) { return P.live === id || (!idle() && P.next === id); }
    function sceneBox(head, line, back, next, foot, full) {
      return '<div class="cq"><div><em>' + head + '</em><p' + (full ? ' title="' + esc(full) + '"' : '') + '>' + line + '</p></div>' +
        '<div class="cq-row">' + back + next + '</div><div class="cq-foot">' + foot + '</div></div>';
    }
    function wallBox() {
      if (!isUp('wall') || !S.wall) return '';
      var c = counts(), m = waitingNotes()[0], all = bulk(), id = ' data-id="' + (m ? esc(m.id) : '') + '"' + (m ? '' : ' disabled');
      var said = !m ? '' : m.channel === 'pen' ? 'Handwritten note' : String(m.text || '').trim() || 'A photo';
      var approval = !(S.wall.cfg && S.wall.cfg.moderation === false);
      var foot = (m ? key('note-sel', 'Read in full', 'Open this note in the Note inspector', '', ' data-id="' + esc(m.id) + '"') : key('scene-set', icon('gear') + 'Wall settings', 'The look of the wall, approval and channels', '', ' data-id="wall"')) +
        key('approve-all', S.armed === 'approve-all' ? 'Press again' : all.label, all.left ? 'Put the notes of guests on the list on the wall. The others stay here for you to read' : 'Put every waiting note on the wall', '', c.waiting ? '' : ' disabled');
      return sceneBox(c.waiting ? plural(c.waiting, 'note waiting', 'notes waiting') + (offList(m) ? ' ' + outTag(m, true) : m && m.selfie ? DOT + 'with a selfie' : '') : approval ? 'No notes waiting' : 'Approval is off',
        m ? '<b>' + esc(m.name || 'A guest') + ':</b> ' + esc(said) : approval ? 'New notes from guests wait here for your approval.' : 'Notes go straight to the wall.',
        key('note-del', m && S.armed === 'note:' + m.id ? 'Press again' : 'Remove', 'Take this note away', m && S.armed === 'note:' + m.id ? 'sure' : '', id),
        key('note-ok', 'Approve' + icon('check'), 'Put this note on the wall (F9)', 'go', id), foot, said);
    }
    // The live quiz moves on with one key; the quiz guests play any time has its own steps.
    function quizBox() {
      var q = S.quiz;
      if (!q) return '';
      var st = q.status, n = (q.index || 0) + 1, name = 'Question ' + n + ' of ' + (q.total || 0), ask_ = (q.question && q.question.text) || '';
      var check = (S.host && S.host.check) || {};
      var ready = plural(q.total || 0, 'question', 'questions') + ' ready. ' + plural(q.players || 0, 'guest', 'guests') + (check.on ? ' can play' + (check.waiting ? ', ' + check.waiting + ' to check under Guests' : '') + '.' : ' signed in.');
      var leaders = (q.leaderboard || []).slice(0, 3).map(function (row, i) { return (i + 1) + '. ' + row.name; }).join('   ') || 'Nobody has points yet.';
      var head, line, full = '', back, next;
      if (q.mode !== 'open') {
        back = qKey('scores', 'Leaderboard', 'Show the leaderboard on the big screen', '', st !== 'reveal');
        next = q.isLast ? qKey('end', 'Final results' + icon('next'), 'Show the final results', 'go') : qKey('next', 'Question ' + (n + 1) + icon('next'), 'Start the next question', 'go');
        if (st === 'idle') { head = 'Not started'; line = ready; next = qKey('lobby', 'Open the lobby' + icon('next'), 'Tells the guests that the quiz is about to start', 'go'); }
        else if (st === 'lobby') { head = 'The lobby is open'; line = ready; next = qKey('start', 'Question 1' + icon('next'), 'Start the first question', 'go'); }
        else if (st === 'ready' || st === 'open') { head = name + DOT + count(q.answered) + ' of ' + count(q.players) + ' answered'; line = esc(ask_); full = ask_; next = qKey('reveal', 'Show the answer' + icon('next'), 'Stops the clock and shows the answer', 'go'); }
        else if (st === 'reveal') { head = name + DOT + count(q.correctCount) + ' of ' + count(q.answered) + ' right'; full = (q.question && q.question.options[q.correct]) || ''; line = 'The answer is showing: <b>' + esc(full) + '</b>'; }
        else if (st === 'scores') { head = 'The leaderboard is showing'; line = esc(leaders); }
        else { head = 'Final results'; line = esc(leaders); next = qKey('end', 'Finished', 'The quiz is over', '', true); }
      } else if (st === 'show') {
        head = 'Results show' + DOT + 'step ' + (((q.show || {}).step || 0) + 1) + ' of ' + (((q.show || {}).last || 0) + 1);
        line = 'On the screen: ' + esc(showLabel(q.show || {})) + '.';
        back = qKey('show-back', icon('previous') + 'Back', 'Back one step');
        next = qKey('show-next', 'Next' + icon('next'), 'The next step of the results show', 'go');
      } else {
        head = quizLine(q).title; line = st === 'play' ? count(q.playing) + ' started, ' + count(q.finished) + ' finished.' : ready;
        back = st === 'play' ? qKey('close', 'Close answers', 'Stop taking answers') : qKey('open', 'Open again', 'Open the quiz to guests again', '', st !== 'closed');
        next = st === 'idle' ? qKey('open', 'Open the quiz' + icon('next'), 'Open the quiz to guests', 'go') : qKey('show', 'Results show' + icon('next'), 'Start the results show', 'go');
      }
      return sceneBox(head, line, back, next, key('scene-set', icon('edit') + 'Edit questions', 'Questions, prizes and quiz settings', '', ' data-id="quiz"') +
        (st === 'show' ? qKey('show-exit', 'End the show', 'The results leave the big screen') : qKey('reset', 'Start again', 'Deletes all answers and goes back to the start', '', st === 'idle')), full);
    }

    // ---------- the questions for the couple ----------
    // Its keys sit under its scene while that scene is on air or lined up.
    function round() {
      var c = coupleOf(S.wall), list = c.questions, n = list.length, step = Math.min(P.step, n);
      return { list: list, n: n, step: step, match: c.match, lit: c.match ? P.lit.filter(function (i) { return i <= n; }) : [], up: isUp('couple') };
    }
    function coupleKey(act, label, title, cls, off) {
      var armed = S.armed === 'couple:' + act;
      return '<button type="button" class="k' + (cls ? ' ' + cls : '') + (armed ? ' sure' : '') + '" data-do="couple" data-act="' + act + '" title="' + esc(title) + '"' + (off ? ' disabled' : '') + '>' +
        (armed ? 'Press again' : label) + '</button>';
    }
    function coupleKeys() {
      var r = round();
      if (!r.up || !S.wall) return '';
      if (!r.n) return '<div class="cq"><p>There are no questions yet.</p>' + key('couple-set', 'Write the questions', 'The title and the questions', 'go') + '</div>';
      var lit = r.lit.indexOf(r.step) >= 0;
      return '<div class="cq"><div><em>' + (r.step ? 'Question ' + r.step + ' of ' + r.n : 'Title card') + (r.match ? DOT + r.lit.length + ' matched' : '') + '</em>' +
        '<p' + (r.step ? ' title="' + esc(r.list[r.step - 1]) + '"' : '') + '>' + (r.step ? esc(r.list[r.step - 1]) : 'Press Next to show question 1.') + '</p></div>' +
        '<div class="cq-row">' + coupleKey('back', icon('previous') + 'Back', 'The question before (Left arrow)', '', !r.step) +
          coupleKey('next', 'Next' + icon('next'), 'The next question (Right arrow)', 'go', r.step >= r.n) + '</div>' +
        (r.match ? coupleKey('match', lit ? icon('check') + 'Ring ' + r.step + ' is lit' : icon('rings') + 'Answers match', lit ? 'Press to put this ring out (M)' : 'Light the ring for this question (M)', lit ? 'lit' : '', !r.step) : '') +
        '<div class="cq-foot">' + key('couple-set', icon('edit') + 'Edit questions', 'Change, add or remove questions') +
          coupleKey('restart', 'Start again', 'Back to the title card', '', !r.step && !r.lit.length) + '</div></div>';
    }
    function coupleItems() {
      var r = round(), lit = r.lit.indexOf(r.step) >= 0;
      var item = function (act, label, kb, off, tick) { return ['couple', label, kb, !!tick, !r.up || off, ' data-act="' + act + '"']; };
      return [item('next', 'Next question', 'Right arrow', r.step >= r.n), item('back', 'Previous question', 'Left arrow', !r.step)].concat(r.match ? [item('match', 'Answers match', 'M', !r.step, lit)] : []);
    }
    // A round left from a rehearsal hours ago is cleared, so the scene opens on its title card.
    function dropOldRound() {
      if ((!P.step && !P.lit.length) || Date.now() - P.stepAt < 3 * 3600000) return false;
      P.step = 0;
      P.lit = [];
      return true;
    }
    function coupleAction(what, sure) {
      var r = round(), now = Date.now();
      if (what === 'next' || what === 'back') {
        var to = clamp(r.step + (what === 'next' ? 1 : -1), 0, r.n);
        if (to === r.step || now - stepped < 350) return;
        stepped = now;
        P.step = to;
        if (!r.match) P.lit = [];
      } else if (what === 'match') {
        if (!r.step || !r.match) return;
        P.lit = r.lit.indexOf(r.step) >= 0 ? r.lit.filter(function (i) { return i !== r.step; }) : r.lit.concat(r.step);
      } else if (what === 'restart') {
        if (!sure && !arm('couple:restart')) return;
        P.step = 0;
        P.lit = [];
      } else return;
      P.stepAt = now;
      commit();
    }
    // The title from the settings is also the scene's name everywhere in the room.
    function nameCouple() {
      var scene = sceneOf('couple'), name = coupleOf(S.wall).name;
      if (scene.name === name) return;
      scene.name = name;
      paintProgram();
    }
    function openCouple() {
      if (!S.wall || !S.wall.project) return toast('Wait for the wall to connect, then open the questions.', true);
      var old = byId('couple-dialog');
      if (old && old.open) return;
      if (old) old.remove();
      var projectId = S.wall.project.id;
      var saved = (S.wall.cfg && S.wall.cfg.couple) || {};
      var arrow = function (d) { return '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; };
      var box = document.createElement('dialog');
      box.id = 'couple-dialog';
      box.setAttribute('aria-labelledby', 'couple-h');
      box.innerHTML = '<form><h3 id="couple-h">Questions for the couple</h3><p>The big screen shows them one at a time. Someone reads the question out, the couple answer, and you press Next. Press Enter in a box to start a new line on the screen.</p>' +
        '<label class="wide"><span>Title</span><input class="fld" data-title type="text" maxlength="60" placeholder="Questions for the couple" autocomplete="off"></label>' +
        '<div class="cd-list"></div><button type="button" class="k cd-add" data-add>' + icon('plus') + 'Add a question</button>' +
        '<label class="cd-tick"><input type="checkbox" data-match><span><b>Count matching answers</b>Adds the button “Answers match”, which lights one silver ring on the screen each time the couple give the same answer.</span></label>' +
        '<footer><span class="note" role="status"></span><button type="button" class="k" data-cancel>Cancel</button><button type="submit" class="k go">Save</button></footer></form>';
      var title = box.querySelector('[data-title]'), rows = box.querySelector('.cd-list'), more = box.querySelector('[data-add]'), match = box.querySelector('[data-match]');
      var note = box.querySelector('.note'), send = box.querySelector('[type=submit]');
      var boxes = function () { return Array.prototype.slice.call(rows.querySelectorAll('textarea')); };
      var addRow = function (text) {
        var row = document.createElement('div');
        row.className = 'cd-q';
        row.innerHTML = '<span class="num"></span><textarea class="fld" rows="2" maxlength="300" placeholder="Write the question here"></textarea><span class="cd-tools">' +
          '<button type="button" class="k" data-move="-1" title="Move up" aria-label="Move up">' + arrow('m4 9.5 4-4 4 4') + '</button>' +
          '<button type="button" class="k" data-move="1" title="Move down" aria-label="Move down">' + arrow('m4 6.5 4 4 4-4') + '</button>' +
          '<button type="button" class="k" data-drop title="Remove this question" aria-label="Remove this question">' + icon('close') + '</button></span>';
        row.querySelector('textarea').value = text || '';
        rows.appendChild(row);
        return row;
      };
      var count = function () {
        var list = Array.prototype.slice.call(rows.children);
        list.forEach(function (row, i) {
          row.querySelector('.num').textContent = i + 1;
          row.querySelector('textarea').setAttribute('aria-label', 'Question ' + (i + 1));
          row.querySelector('[data-move="-1"]').disabled = !i;
          row.querySelector('[data-move="1"]').disabled = i === list.length - 1;
        });
        more.disabled = list.length >= COUPLE_MAX;
        more.title = more.disabled ? COUPLE_MAX + ' questions is the most' : '';
      };
      title.value = saved.title || '';
      match.checked = saved.match === true;
      coupleOf(S.wall).questions.forEach(addRow);
      if (!rows.children.length) addRow('');
      count();
      more.addEventListener('click', function () {
        var row = addRow('');
        count();
        row.scrollIntoView({ block: 'nearest' });
        row.querySelector('textarea').focus();
      });
      rows.addEventListener('click', function (ev) {
        var button = ev.target.closest('button'), row = button && button.closest('.cd-q');
        if (!row) return;
        if (button.hasAttribute('data-drop')) {
          var near = row.nextElementSibling || row.previousElementSibling;
          row.remove();
          if (near) near.querySelector('[data-drop]').focus();
          else more.focus();
        } else {
          var up = button.getAttribute('data-move') === '-1', other = up ? row.previousElementSibling : row.nextElementSibling;
          if (!other) return;
          rows.insertBefore(up ? row : other, up ? other : row);
          button.focus();
        }
        count();
      });
      box.querySelector('[data-cancel]').addEventListener('click', function () { box.close(); });
      box.addEventListener('close', function () { box.remove(); });
      box.querySelector('form').addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (send.disabled) return;
        send.disabled = true;
        note.className = 'note';
        note.textContent = 'Saving';
        var couple = { title: title.value.trim(), match: match.checked, questions: boxes().map(function (el) { return el.value.trim(); }).filter(Boolean) };
        api('./api/scan-board', { projectId: projectId, patch: { couple: couple } }).then(function (state) {
          epoch += 1;
          S.wall = state;
          say({ type: 'info' });
          box.close();
          paintAll();
          toast('The questions are saved.');
        }, function (err) {
          send.disabled = false;
          note.className = 'note bad';
          note.textContent = err.message;
        });
      });
      document.body.appendChild(box);
      box.showModal();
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
    // Is the sender of a note on the guest list? Only the host is told, and only while the list is in use. A guest has one
    // name everywhere, so a note is matched by its name. A name that nobody signed in with is not on the list either.
    var listed = { from: null, on: {}, known: {} }, firstSeen = {};
    function low(name) { return String(name || '').trim().toLowerCase(); }
    function offList(m) {
      var host = S.host;
      if (!m || !host || !host.check || !host.check.on) return false;
      if (listed.from !== host) {
        listed = { from: host, on: {}, known: {} };
        (host.guestList || []).forEach(function (g) { listed.known[low(g.name)] = 1; if (g.play !== false) listed.on[low(g.name)] = 1; });
      }
      var name = low(m.name);
      if (listed.on[name]) return false;
      if (listed.known[name]) return true;
      // Perhaps this guest signed in a moment ago: the newest list is fetched before the note is marked.
      if (!firstSeen[m.id]) { firstSeen[m.id] = Date.now(); S.hostAt = 0; }
      return S.hostAt > firstSeen[m.id];
    }
    function outTag(m, short) {
      return offList(m) ? '<i class="tg out" title="This name is not on the guest list. If the message is good, approve it as usual. Guests never see this mark.">' + (short ? 'Not on list' : 'Not on the guest list') + '</i>' : '';
    }
    // Approve all takes the notes of guests on the list first. Notes from anybody else stay until the host has read them.
    function bulk() {
      var w = waitingNotes(), on = w.filter(function (m) { return !offList(m); }), part = on.length > 0 && on.length < w.length;
      return { list: part ? on : w, left: part ? w.length - on.length : 0, label: part ? 'Approve ' + on.length + ' invited' : 'Approve all' + (w.length > 1 ? ' ' + w.length : '') };
    }
    function approveBulk() {
      var b = bulk();
      if (b.list.length) noteAction('approve', '', b);
    }
    function noteBody(m) {
      if (m.channel !== 'pen') return '<p>' + esc(m.text || '') + '</p>';
      var ink = safeSrc(m.inkImg);
      var drawn = ink ? '' : strokesSvg(m.strokes);
      return ink ? '<div class="ink"><img alt="Handwritten note" loading="lazy" decoding="async" src="' + esc(ink) + '"></div>'
        : drawn ? '<div class="ink">' + drawn + '</div>' : '<p>Handwritten note</p>';
    }
    function spotlightButton(m) {
      if (m.status !== 'live' || !S.wall || !S.wall.cfg) return '';
      var active = S.wall.cfg.featuredNoteId === m.id;
      return '<button type="button" class="k go" data-do="' + (active ? 'rotate' : 'show-note') +
        '" data-id="' + esc(m.id) + '" title="' + (active ? 'Let the notes take turns again' : 'Put this note on the big screen and hold it there') +
        '">' + (active ? 'Resume' : 'Show now') + '</button>';
    }
    function noteKeys(m, hot) {
      var armed = S.armed === 'note:' + m.id;
      return (isWaiting(m) ? '<button type="button" class="k go" data-do="note-ok" data-id="' + esc(m.id) + '" title="Put this note on the wall">' + icon('check') + 'Approve' + (hot ? '<kbd>F9</kbd>' : '') + '</button>' : '') +
        spotlightButton(m) +
        '<button type="button" class="k' + (armed ? ' sure' : '') + '" data-do="note-del" data-id="' + esc(m.id) + '" title="Remove this note for good">' + (armed ? 'Press again to remove' : icon('remove') + 'Remove') + '</button>';
    }
    function paintNotes() {
      var c = counts();
      var waiting = waitingNotes();
      var first = waiting[0] || null;
      var approval = !(S.wall && S.wall.cfg && S.wall.cfg.moderation === false);
      put('n-top', '<b class="num">' + c.live + ' of ' + c.all + ' on the wall</b><span class="bar"><i style="--p:' + (c.all ? Math.round(c.live / c.all * 100) : 0) + '%"></i></span>' +
        (c.waiting ? '<button type="button" class="sgd-btn" data-do="approve-all">' + (S.armed === 'approve-all' ? 'Press again: approve ' + bulk().list.length : bulk().label + '…') + '</button>'
          : '<button type="button" class="sgd-btn" data-menu="export">All notes…</button>'));
      byId('n-hero').className = 'hero' + (first ? ' is-next' : '');
      put('n-hero', first
        ? avatar(first) + '<div class="sgd-text"><div class="kicker">Up next' + DOT + c.waiting + ' waiting</div><div class="who2">' + esc(first.name || 'A guest') + '</div>' +
          '<div class="role">' + esc(CHANNELS[first.channel] || 'Note') + DOT + esc(clock(first.ts)) + ' ' + outTag(first) + '</div>' + noteBody(first) +
          '<div class="dots">' + waiting.slice(0, 24).map(function (m, i) { return '<i' + (i ? '' : ' class="up"') + '></i>'; }).join('') + '</div></div>' +
          '<div class="split2">' + noteKeys(first, true) + '</div>'
        : '<span class="mono">' + icon('check') + '</span><div class="sgd-text"><div class="kicker">' + (S.wall ? 'All clear' : 'Loading') + '</div>' +
          '<div class="who2">' + (S.wall ? 'No notes are waiting' : 'Loading the notes') + '</div>' +
          '<div class="role">' + (approval ? 'New notes wait here for your approval.' : 'Approval is off: notes go straight to the wall.') + '</div></div>');
      put('n-rail', [['all', 'layers', 'All notes'], ['waiting', 'locked', 'Only notes waiting for approval'], ['live', 'visible', 'Only notes on the wall']].map(function (f) {
        return sq('filter', f[1], f[2], ' data-filter="' + f[0] + '"', S.filter === f[0] ? 'on' : '');
      }).join('') + '<i class="gap"></i>' + sq('x-notes', 'import', 'Save every note as a spreadsheet file') + sq('x-book', 'book', 'Keepsake for the couple: a book, the photos and every message as a picture'));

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
          '<span class="n">' + esc(m.name || 'A guest') + '</span>' + outTag(m, true) + '<span class="t">' + esc(m.channel === 'pen' ? 'Handwritten note' : String(m.text || '').slice(0, 140)) + '</span></button>' +
          (w ? sq('note-ok', 'check', 'Approve: put this note on the wall', ' data-id="' + id + '"') : spotlightButton(m)) +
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
      put('i-body', '<div class="i-top">' + avatar(m) + '<div><b>' + esc(m.name || 'A guest') + '</b><small>' + esc(CHANNELS[m.channel] || 'Note') + DOT + esc(clock(m.ts)) + '</small>' + outTag(m) + '</div></div>' +
        noteBody(m) + (selfie ? '<img class="i-selfie" alt="Selfie" loading="lazy" decoding="async" src="' + esc(selfie) + '">' : '') +
        '<div class="i-keys">' + noteKeys(m, false) + (picked ? key('note-sel', 'Close', 'Stop showing this note here', '', ' data-id=""') : '') + '</div>');
    }
    function noteAction(action, id, many) {
      if (S.busy) return;
      S.busy = true;
      api('./api/message-action', { action: action, id: id, ids: many ? many.list.map(function (m) { return m.id; }) : undefined }).then(function (state) {
        epoch += 1;
        S.wall = state;
        if (action === 'delete' && S.sel === String(id)) S.sel = '';
        if (action === 'show-note') {
          S.sel = String(id);
          if (P.live !== 'wall') { P.next = 'wall'; take(0); }
          toast('This note stays on the big screen. Press Resume to let the notes take turns again.');
        }
        if (action === 'rotate') toast('The notes take turns again.');
        if (many) toast(many.left ? plural(many.list.length, 'note is', 'notes are') + ' on the wall. ' + plural(many.left, 'note', 'notes') + ' from people not on the guest list ' + (many.left === 1 ? 'waits' : 'wait') + ' for you.' : 'All waiting notes are on the wall.');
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
      if (q.mode !== 'open') return { title: 'Live quiz: ' + quizShort(q).toLowerCase(), sub: 'Everyone answers the same question together. Move on with the green key.' };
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
      if (!open) rows += '<div class="cq-in">' + quizBox() + '</div>';
      if (inShow) {
        rows += '<div class="frow step">' + qKey('show-back', icon('previous') + 'Back', 'Back one step') + qKey('show-next', 'Next step' + icon('next'), 'The next step of the results show', 'go') +
          qKey('show-auto', show.auto ? 'Auto: on' : 'Auto: off', 'Move through the steps by itself', show.auto ? 'on' : '') + qKey('show-exit', 'End', 'End the results show') + '</div>';
        if (P.live !== 'quiz') rows += '<p class="fnote warn">The big screen is not on the Quiz scene yet. Line it up in Scenes and press Take.</p>';
      }
      rows += '<div class="fhead">Right now</div>' + statRow('audience', 'Signed in', count(q.players));
      if (open) rows += statRow('play', 'Started', count(q.playing)) + statRow('check', 'Finished', count(q.finished)) + statRow('text', 'Answers', count(q.answers));
      rows += statRow('help', 'Questions', count(q.total));
      if (h && h.gameId && q.total) rows += '<p class="fnote">' + esc(h.title) + ' · Edit the answer key under Questions.</p>';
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
      if ((action === 'close' || action === 'show-exit' || action === 'reset') && !sure && !arm('q:' + action)) return;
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
      if (find) list = list.filter(function (g) { return (String(g.name) + ' ' + String(g.phone || '') + ' ' + String(g.inv || '') + ' ' + String(g.asked || '')).toLowerCase().indexOf(find) >= 0; });
      // Guests who are not matched to an invitation cannot play the quiz yet. They come first, each with a key to let them in.
      var out = all.filter(function (g) { return g.play === false; }).length;
      if (out) list = list.filter(function (g) { return g.play === false; }).concat(list.filter(function (g) { return g.play !== false; }));
      text('g-count', !S.host ? 'Loading' : find ? list.length + ' found of ' + all.length : plural(all.length, 'guest', 'guests') + ' signed in' + (out ? DOT + out + ' to check' : ''));
      put('g-list', list.length ? list.slice(0, 200).map(function (g) {
        var wait = g.play === false, from = g.by === 'host' ? 'let in by you' : g.inv && g.inv.toLowerCase() !== String(g.name).toLowerCase() ? 'invitation: ' + g.inv : '';
        var more = wait ? (g.by === 'no' ? 'kept out of the quiz' : g.asked ? 'not on the list' + DOT + 'said: ' + g.asked : 'not on the guest list') : [from, g.phone].filter(Boolean).join(DOT);
        return '<div class="frow"><span class="k sq ini">' + esc(initials(g.name)) + '</span><span class="k nmb sel-text" title="' + esc(g.name + (more ? DOT + more : '')) + '"><span class="n">' + esc(g.name) + '</span><span class="t">' + esc(more) + '</span></span>' +
          (wait ? '<button type="button" class="k go" data-do="let-in" data-id="' + esc(g.id) + '" title="Let ' + esc(g.name) + ' play the quiz">Let in</button>'
            : g.by === 'host' || g.by === 'card' ? '<button type="button" class="k" data-do="keep-out" data-id="' + esc(g.id) + '" title="Keep ' + esc(g.name) + ' out of the quiz. Messages stay open">Keep out</button>' : '') +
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
      }).join('') + (REHEARSAL ? '' : key('laptop', 'Other laptop…', 'Let the other laptop run the wall too') + key('resolume', 'Resolume…', 'Show the wall as a clip in Resolume Arena')));
    }
    function outputOpen() { return shared.screens.length > 0 || outputHere(); }
    function outputHere() {
      if (Date.now() - S.outSeen < 5000) return true;
      try { return !bus && !!outWin && !outWin.closed; } catch (err) { return false; }
    }
    function paintTop() {
      var info = eventInfo(S.wall);
      var project = (S.wall && S.wall.project && S.wall.project.name) || '';
      var design = S.view.indexOf('design:') === 0;
      var open = outputOpen();
      text('names', (REHEARSAL ? 'Rehearsal' + DOT : '') + (info.names || project || 'Control Room'));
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
      byId('r-out').title = open ? 'The output is open' + (shared.screens.length ? ': ' + screenNames().join(', ') : '') : 'The output window is closed';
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
      text('kick', (project || 'Message wall') + DOT + (REHEARSAL ? 'only a rehearsal' : S.online ? 'online' : 'this computer'));
      put('sb-cells',
        '<span class="c"><i class="dot' + (S.connected === false ? ' off' : '') + '"></i><span class="v">' + (S.connected === null ? 'Connecting' : S.connected ? 'Connected' : 'Reconnecting') + '</span></span>' +
        cell('On the wall', c.live + ' of ' + c.all, '<span class="pbar"><i style="--p:' + share + '%"></i></span>') +
        cell('Waiting', c.waiting) +
        cell('Guests', q ? count(q.players) : 0) +
        cell('Quiz', esc(q ? quizShort(q).toLowerCase() : 'loading')) +
        cell('Output', open ? 'open' + (shared.screens.length ? DOT + screenNames().join(', ') : '') : 'closed') + cell('Guest screen', guestOpen() ? 'open' : 'closed'));
      put('sb-links', '<a href="' + esc(DIR + (S.online ? '?host=1' : '')) + '" target="wall-host" title="The wall settings in a tab of their own">Classic host page</a>' +
        (S.online ? DOT + '<a href="?signout=1">Sign out</a>' : ''));
    }
    function paintAll() {
      nameCouple();
      layoutFrames();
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
      if (phone && view === 'ws:guest') {
        S.max = '';
        setView('show');
        phone.show();
        return;
      }
      var frame = byId('embed-frame');
      var url = viewUrl(view);
      S.view = view;
      phone?.sync(!S.max && S.view === 'show');
      byId('embed').hidden = !url;
      byId('host').classList.toggle('other', view.indexOf('ws:') === 0);
      if (url) {
        text('embed-title', VIEW_NAMES[view]);
        text('embed-url', view.indexOf('design:') === 0 ? 'What you change here is saved by this page and reaches the screens by itself.' : 'The page as guests or the big screen see it.');
        byId('embed-box').className = 'embed-box' + (view === 'ws:guest' ? ' phone' : '');
        if (embedUrl !== url) {
          embedUrl = url;
          frame.src = url;
        }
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
        return [V('design:wall', 'Wall settings…'), V('design:quiz', 'Quiz questions…')].concat(REHEARSAL ? [] : [['invites', 'Invitations: who can play…']], ['-', ['x-notes', 'Export notes'], ['x-guests', 'Export guest list'],
          ['x-quiz', 'Export quiz results'], ['x-book', 'Keepsake for the couple…'], '-', ['guest', 'Guest link and code…']], REHEARSAL ? [] : ['-', ['ev-save', 'Save this event as a file…'], ['ev-load', 'Load an event file…']],
          S.online ? ['-', ['signout', 'Sign out']] : []);
      }
      if (kind === 'show') {
        return sceneItems().concat(['-'], keys, ['-', esc(sceneOf('couple').name)], coupleItems(), [['couple', 'Start again…', '', false, !round().up || (!round().step && !round().lit.length), ' data-act="restart"'],
          ['couple-set', 'Edit the questions…'], '-', ['line-black', 'Line up Blackout', '', false, P.live === 'black' || P.next === 'black'], ['mix-reset', 'Put the fader back', '', false, !P.mix]]);
      }
      if (kind === 'notes') {
        return [['approve-next', 'Approve the next note', 'F9', false, !c.waiting], ['approve-all', 'Approve all waiting…', '', false, !c.waiting], '-',
          ['filter', 'All notes', '', S.filter === 'all', false, ' data-filter="all"'], ['filter', 'Waiting for approval', '', S.filter === 'waiting', false, ' data-filter="waiting"'],
          ['filter', 'On the wall', '', S.filter === 'live', false, ' data-filter="live"'], '-', ['x-notes', 'Export notes'], ['x-book', 'Keepsake for the couple…'], '-', V('design:wall', 'Approval and wall settings…')];
      }
      if (kind === 'quiz') {
        return [Q('open', 'Open the quiz to guests', !(open && st !== 'play' && !inShow)), Q('close', 'Close answers…', !(open && st === 'play')),
          Q('show', 'Start the results show', !(open && (st === 'play' || st === 'closed'))), '-', Q('show-back', 'Back one step', !inShow), Q('show-next', 'Next step', !inShow),
          Q('show-auto', 'Auto steps', !inShow, inShow && q.show && q.show.auto), Q('show-exit', 'End the show…', !inShow), '-', V('design:quiz', 'Questions and prizes…'), ['chart-demo', 'Preview the result charts'], ['x-quiz', 'Export quiz results']];
      }
      if (kind === 'output') {
        return [['output', 'Open the output window'], ['guest-win', 'Open the guest screen'], '-', ['open-live', 'Open the scene on air in a new tab'], ['open-next', 'Open the next scene in a new tab', '', false, none], '-',
          ['live', 'Moving previews', '', S.liveView, false, live], '-', ['link', 'Wall display on its own…', '', false, false, ' data-link="1"'], ['link', 'Quiz screen on its own…', '', false, false, ' data-link="2"']]
          .concat(REHEARSAL ? [] : ['-', ['round', 'Open the page for the round screens'], ['laptop', 'On the other laptop…'], ['resolume', 'Into Resolume Arena…']]);
      }
      if (kind === 'export') {
        return [['x-notes', 'Notes, as a spreadsheet file'], ['x-guests', 'Guest list, names and phones'], ['x-quiz', 'Quiz results, the full leaderboard'], '-', ['x-book', 'Keepsake for the couple: book, photos, messages…']];
      }
      if (kind === 'keys') {
        return sceneItems().concat(['-'], keys, ['-', esc(sceneOf('couple').name)], coupleItems(), ['-', ['approve-next', 'Approve the next note', 'F9', false, !c.waiting], ['full', 'Full screen', 'F11'], ['none', 'Close a menu', 'Esc', false, true]]);
      }
      if (kind === 'view') {
        return [V('show', 'Control desk'), V('design:wall', 'Wall settings'), V('design:quiz', 'Quiz questions'), '-', V('ws:guest', 'Guest app'), V('ws:led', 'Wall display'), V('ws:quiz', 'Quiz screen'), '-',
          ['rail', 'Side rail', '', S.rail], ['scene-view', 'Scene thumbnails', '', !S.list], ['live', 'Moving previews', '', S.liveView, false, live], '-', ['layout-reset', 'Reset the windows'], ['full', 'Full screen', 'F11']];
      }
      if (kind === 'tools') {
        return [V('design:wall', 'Admin settings…'), V('design:quiz', 'Quiz questions…'), '-', ['guest', 'Guest link and code…']].concat(
          linkRows().slice(1).map(function (row, i) { return ['link', esc(row[0]) + '…', '', false, false, ' data-link="' + (i + 1) + '"']; }), ['-', ['x-book', 'Keepsake for the couple…']]);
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
        (local ? '<p>This address only works on this computer, because it is not on a network. Connect it to the event Wi-Fi or router, then look here again.</p>' : '<p>Scan with Camera or Google Lens, then tap the link.</p>') + linkKeys(url, 'Open the guest page'));
    }
    function popLink(anchor, index) {
      var row = linkRows()[index];
      if (!row) return;
      var id = 'pop:link:' + index;
      if (popKind === id) { closeFloat(); return; }
      floatEl('pop', id, anchor, '<h3>' + esc(row[0]) + '</h3><p>' + esc(row[1]) + '</p><span class="url">' + esc(row[2]) + '</span>' + linkKeys(row[2], 'Open'));
    }
    // The private link that lets the other laptop run the wall. Only the main computer can show it.
    function popLaptop(anchor, action) {
      var id = 'pop:laptop';
      if (popKind === id && !action) { closeFloat(); return; }
      var head = '<h3>On the other laptop</h3>';
      if (S.online) {
        var room = location.origin + DIR + 'studio.html';
        floatEl('pop', id, anchor, head + '<p>Open this address there, in Chrome or Edge, and sign in with the same username and password. Both computers then run the same programme, and each can have its own output window.</p>' +
          '<span class="url">' + esc(room) + '</span><div class="row">' + key('copy', icon('duplicate') + 'Copy the address', '', 'go', ' data-copy="' + esc(room) + '"') + '</div>' +
          '<p class="after">Any internet connection will do. If one computer stops, carry on with the other.</p>');
        return;
      }
      var el = floatEl('pop', id, anchor, head + '<p>Getting the link</p>');
      api('./api/control-link', action ? { action: action } : undefined).then(function (a) {
        var url = a.links[0];
        return url ? '<p>Put it on the same network as this computer and open this link there, in Chrome or Edge. It can then run this control room and its own output, and both computers stay in step.</p>' +
          '<span class="url">' + esc(url) + '</span><div class="row">' + key('copy', icon('duplicate') + 'Copy the link', '', 'go', ' data-copy="' + esc(url) + '"') + key('laptop-new', 'Make a new link') + '</div>' +
          '<p class="after">Keep it to yourselves: whoever opens it can run the wall.</p>'
          : '<p>This computer is not on a network yet. Connect it to the same router or Wi-Fi as the laptop, then open this again.</p>';
      }, function (err) {
        return '<p>' + (err.status === 403 ? 'This is the other laptop. The link is shown on the main computer only.' : 'The link did not come. Try again.') + '</p>';
      }).then(function (html) {
        if (popKind !== id) return;
        el.innerHTML = head + html;
        place(el, anchor);
      });
    }
    function popResolume(anchor) {
      var id = 'pop:resolume';
      if (popKind === id) { closeFloat(); return; }
      var on = shared.screens.indexOf('obs') >= 0;
      floatEl('pop', id, anchor, '<h3>Into Resolume Arena</h3><p>1. On the computer with Arena, double-click <b>Start ' + (S.online ? 'ONLINE ' : '') + 'Event Wall for Resolume</b> in the wall folder. It opens OBS in the background.</p>' +
        '<p>2. In Arena open Sources, then NDI. <b>Event Wall</b> is the wide picture. <b>Event Wall Round</b> is for the two round side screens, with a see-through background.</p><p>3. Drag one onto a clip. The clip shows whatever is on air here.</p>' +
        '<p class="after"><i class="dot' + (on ? '' : ' off') + '"></i> ' + (on ? 'OBS is showing the wall now.' : 'OBS is not showing the wall at the moment.') + '</p>');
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
        try { existing = window.open('', OUTPUT_NAME); } catch (err) {}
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
      try {
        outWin = window.open(withPin(DIR + 'studio.html?out=1'), OUTPUT_NAME, 'popup=yes,width=1280,height=720,left=120,top=80');
      } catch (err) { outWin = null; }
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
    // The newest notes, so that an export never misses what another computer approved a moment ago.
    function newest() {
      return api('./api/state').then(function (state) {
        if (!state || state.unchanged || !state.messages) return;
        epoch += 1;
        S.wall = state;
        paintAll();
      }).catch(function () { /* no connection: the notes that are here are used */ });
    }
    function exportNotes() {
      var list = ((S.wall && S.wall.messages) || []).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      if (!list.length) return toast('There are no notes to export yet.');
      var check = S.host && S.host.check && S.host.check.on;
      saveCsv('notes', [['Time', 'Name', 'Sent by', 'Status', 'Message', 'Selfie'].concat(check ? ['Guest list'] : [])].concat(list.map(function (m) {
        return [stamp(m.ts), m.name || 'A guest', CHANNELS[m.channel] || '', m.status === 'pending' ? 'Waiting' : 'On the wall',
          m.channel === 'pen' ? '(handwritten note)' : (m.text || ''), m.selfie ? 'Yes' : 'No'].concat(check ? [offList(m) ? 'Not on the list' : 'On the list'] : []);
      })));
    }
    function withHost(then) {
      api('./api/quiz/state', { role: 'host' }).then(function (view) {
        S.host = view;
        S.hostAt = Date.now();
        then(view);
      }, function (err) { toast(err.message, true); });
    }
    function guestAct(action, id) {
      api('./api/quiz/host', { action: action, id: id }).then(function (view) {
        epoch += 1;
        S.host = S.quiz = view;
        S.hostAt = Date.now();
        paintAll();
        var g = (view.guestList || []).filter(function (one) { return one.id === id; })[0];
        toast((g ? g.name : 'The guest') + (action === 'let-in' ? ' can play the quiz now.' : ' is out of the quiz. Messages stay open.'));
      }, function (err) { toast(err.message, true); });
    }
    // Who can play the quiz: the list of invitations. Guests never see it.
    function openInvites() {
      var old = byId('invite-dialog');
      if (old && old.open) return;
      if (old) old.remove();
      api('./api/quiz/invites', { action: 'read' }).then(function (saved) {
        var box = document.createElement('dialog');
        box.id = 'invite-dialog';
        box.setAttribute('aria-labelledby', 'invite-h');
        box.innerHTML = '<form><h3 id="invite-h">Invitations</h3><p>Messages and selfies are open to every guest who signs in. Choose here who can play the quiz. Guests never see this list, and are never told who is on it.</p>' +
          '<label class="cd-tick"><input type="radio" name="iv-on" value="1"><span><b>Invited guests and the people they bring</b>A guest types their own name, or the name on the card they came with. You can let anyone else in with one key.</span></label>' +
          '<label class="cd-tick"><input type="radio" name="iv-on" value=""><span><b>Everyone who signs in</b>The list is not used.</span></label>' +
          '<label class="iv-spare"><span><b>Extra people per invitation</b>How many may join on top of the places on the card.</span><input class="fld num" data-spare type="number" min="0" max="10" step="1"></label>' +
          '<div class="iv-bar"><input class="fld" data-find type="search" placeholder="Find an invitation" aria-label="Find an invitation" autocomplete="off"><span data-sum></span></div>' +
          '<div class="iv-q iv-head"><span>Name on the card</span><span>Places</span><span>Here</span><span></span></div><div class="iv-list"></div>' +
          '<button type="button" class="k cd-add" data-add>' + icon('plus') + 'Add an invitation</button>' +
          '<footer><span class="note" role="status"></span><button type="button" class="k" data-cancel>Cancel</button><button type="submit" class="k go">Save</button></footer></form>';
        var find = function (sel) { return box.querySelector(sel); };
        var rows = find('.iv-list'), note = find('.note'), send = find('[type=submit]');
        var all = function () { return Array.prototype.slice.call(rows.children); };
        var addRow = function (inv, top) {
          var row = document.createElement('div');
          row.className = 'iv-q';
          row.setAttribute('data-id', inv.id || '');
          row.innerHTML = '<input class="fld" data-name type="text" maxlength="90" aria-label="Name on the card" autocomplete="off"><input class="fld num" data-places type="number" min="1" max="50" step="1" aria-label="Places"><em' + (inv.here ? ' class="in"' : '') + '>' + (inv.here || '') + '</em>' +
            '<button type="button" class="k" data-drop title="Remove this invitation" aria-label="Remove this invitation">' + icon('close') + '</button>';
          row.querySelector('[data-name]').value = inv.name || '';
          row.querySelector('[data-places]').value = inv.places || 1;
          rows.insertBefore(row, top ? rows.firstChild : null);
          return row;
        };
        var sum = function () {
          var list = all().filter(function (row) { return row.querySelector('[data-name]').value.trim(); });
          var places = list.reduce(function (n, row) { return n + (Number(row.querySelector('[data-places]').value) || 1); }, 0);
          find('[data-sum]').textContent = plural(list.length, 'invitation', 'invitations') + DOT + plural(places, 'person', 'people');
        };
        saved.list.forEach(function (inv) { addRow(inv); });
        find('[name="iv-on"][value="' + (saved.on ? '1' : '') + '"]').checked = true;
        find('[data-spare]').value = saved.spare;
        sum();
        find('[data-find]').addEventListener('input', function (ev) {
          var want = ev.target.value.trim().toLowerCase();
          all().forEach(function (row) { row.hidden = !!want && row.querySelector('[data-name]').value.toLowerCase().indexOf(want) < 0; });
        });
        find('[data-find]').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.preventDefault(); });
        rows.addEventListener('input', sum);
        rows.addEventListener('click', function (ev) {
          var button = ev.target.closest('[data-drop]');
          if (!button) return;
          button.closest('.iv-q').remove();
          sum();
        });
        find('[data-add]').addEventListener('click', function () {
          find('[data-find]').value = '';
          all().forEach(function (row) { row.hidden = false; });
          var row = addRow({}, true);
          rows.scrollTop = 0;
          row.querySelector('[data-name]').focus();
          sum();
        });
        find('[data-cancel]').addEventListener('click', function () { box.close(); });
        box.addEventListener('close', function () { box.remove(); });
        box.querySelector('form').addEventListener('submit', function (ev) {
          ev.preventDefault();
          if (send.disabled) return;
          send.disabled = true;
          note.className = 'note';
          note.textContent = 'Saving';
          var list = all().map(function (row) { return { id: row.getAttribute('data-id'), name: row.querySelector('[data-name]').value.trim(), places: Number(row.querySelector('[data-places]').value) || 1 }; }).filter(function (inv) { return inv.name; });
          api('./api/quiz/invites', { action: 'save', projectKey: saved.projectKey, on: !!find('[name="iv-on"]:checked').value, spare: Number(find('[data-spare]').value) || 0, list: list }).then(function () {
            box.close();
            S.hostAt = 0;
            withHost(function (view) { S.host = S.quiz = view; paintAll(); });
            toast('The invitations are saved.');
          }, function (err) {
            send.disabled = false;
            note.className = 'note bad';
            note.textContent = err.message;
          });
        });
        document.body.appendChild(box);
        box.showModal();
        find('[data-find]').focus();
      }, function (err) { toast(err.message, true); });
    }
    // ---------- the whole event as one file ----------
    // The look, the quiz with its answers, the questions for the couple and the invitations. It carries an event
    // from this computer to the online wall, or back. Guests who signed in and their notes are not in it.
    var picked = null;
    function pictureData(src) {
      return window.wallFetch(src).then(function (res) {
        if (!res.ok) throw new Error('A picture of the wall could not be read. Try again.');
        return res.blob();
      }).then(function (blob) {
        return new Promise(function (done, fail) {
          var reader = new FileReader();
          reader.onload = function () { done(reader.result); };
          reader.onerror = function () { fail(new Error('A picture of the wall could not be read. Try again.')); };
          reader.readAsDataURL(blob);
        });
      });
    }
    function eventData() {
      return Promise.all([api('./api/state?notes=0'), api('./api/quiz/state', { role: 'host' }), api('./api/quiz/invites', { action: 'read' })]).then(function (got) {
        var cfg = copy(got[0].cfg || {});
        delete cfg.featuredNoteId;
        return Promise.all(['cardBgImage', 'stageBgImage', 'lowerThirdPhoto', 'eventLogo'].map(function (field) {
          if (!cfg[field] || /^data:/.test(cfg[field])) return null;
          return pictureData(cfg[field]).then(function (data) { cfg[field] = data; });
        })).then(function () {
          return {
            kind: 'event-wall', version: 1, saved: new Date().toISOString(), name: got[0].project.name, cfg: cfg,
            quiz: { settings: got[1].settings, questions: got[1].questions },
            invites: { on: got[2].on, spare: got[2].spare, list: got[2].list.map(function (inv) { return { id: inv.id, name: inv.name, places: inv.places }; }) }
          };
        });
      });
    }
    function saveEvent() {
      eventData().then(function (d) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }));
        a.download = 'event-' + (String(d.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'wall') + '-' + stamp(Date.now()).slice(0, 10) + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        toast('Saved ' + a.download + '. Keep it to yourselves: it holds the invitations and the quiz answers.');
      }).catch(function (err) { toast(err.message, true); });
    }
    function pickEvent(anchor) {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.addEventListener('change', function () {
        if (!input.files[0]) return;
        input.files[0].text().then(function (raw) {
          var d = null;
          try { d = JSON.parse(raw); } catch (err) {}
          if (!d || d.kind !== 'event-wall' || !d.cfg || !d.quiz || !Array.isArray(d.quiz.questions)) throw new Error('That is not an event file. Choose one that was saved with Save this event as a file.');
          picked = d;
          var couple = ((d.cfg.couple || {}).questions || []).length, guests = ((d.invites || {}).list || []).length;
          floatEl('pop', 'pop:event', anchor, '<h3>Load ' + esc(d.name || d.cfg.names || 'this event') + '?</h3><p>The file has the look, ' + plural(d.quiz.questions.length, 'quiz question', 'quiz questions') + ', ' +
            plural(couple, 'question', 'questions') + ' for the couple and ' + plural(guests, 'invitation', 'invitations') + '.</p>' +
            '<div class="row">' + key('ev-new', 'As a new event', 'It becomes the active event. The other events stay in the list', 'go') + key('ev-into', 'Into this event', 'Guests who signed in and their notes stay') + '</div>' +
            '<p class="after">Into this event replaces its look, questions and invitations. Guests who signed in and their notes stay.</p>');
        }).catch(function (err) { toast(err.message, true); });
      });
      input.click();
    }
    function loadEvent(fresh) {
      var d = picked;
      closeFloat();
      if (!d || S.busy) return;
      S.busy = moving = true;
      toast('Loading the event. This takes a few seconds.');
      var tell = function (path, body) {
        return window.wallFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw new Error(data.error || 'The wall did not answer (' + res.status + ')');
            return data;
          });
        });
      };
      var into = projectKey;
      (fresh ? tell('./api/project', { action: 'create', name: d.name || d.cfg.names }) : Promise.resolve(null)).then(function (state) {
        if (state) into = state.project.key;
        return tell('./api/quiz/host', { action: 'save', projectKey: into, settings: d.quiz.settings || {}, questions: d.quiz.questions });
      }).then(function () {
        return tell('./api/state', { projectKey: into, cfg: d.cfg });
      }).then(function () {
        var inv = d.invites || {};
        return tell('./api/quiz/invites', { action: 'save', projectKey: into, on: inv.on === true, spare: inv.spare, list: inv.list || [] });
      }).then(function () { location.reload(); }, function (err) {
        S.busy = moving = false;
        toast(err.message, true);
      });
    }
    function exportGuests() {
      withHost(function (view) {
        var list = (view.guestList || []).slice().sort(function (a, b) { return new Date(a.at).getTime() - new Date(b.at).getTime(); });
        if (!list.length) return toast('Nobody has signed in yet.');
        var checked = view.check && view.check.on;
        saveCsv('guests', [['Name', 'Phone', 'Signed in'].concat(checked ? ['Invitation'] : [])].concat(list.map(function (g) {
          return [g.name, { phone: g.phone || '' }, stamp(g.at)].concat(checked ? [g.play === false ? 'Not on the list' : g.inv || 'Let in by the host'] : []);
        })));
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
    // The keepsake for the couple (keepsake.js): a book, every photo and a picture of every message, in one ZIP file.
    function openKeepsake() {
      var old = byId('keep-dialog');
      if (old && old.open) return;
      if (old) old.remove();
      var state = S.wall || {}, cfg = state.cfg || {}, info = eventInfo(state), notes = [], busy = false, stop = false, link = null;
      var look = function () {
        var list = (S.wall && S.wall.messages) || [];
        notes = list.filter(function (m) { return m.status !== 'pending'; }).sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
        var waiting = list.length - notes.length;
        return plural(notes.length, 'note', 'notes') + ' from the wall and ' + plural(notes.filter(function (m) { return m.selfie; }).length, 'photo', 'photos') + ', in one folder to give to the couple. It has no phone numbers in it.' +
          (waiting ? ' ' + plural(waiting, 'note is', 'notes are') + ' still waiting for approval and ' + (waiting === 1 ? 'stays' : 'stay') + ' out.' : '');
      };
      var words = look();
      if (!notes.length) return toast('There are no notes on the wall yet.');
      var box = document.createElement('dialog');
      box.id = 'keep-dialog';
      box.setAttribute('aria-labelledby', 'keep-h');
      var tick = function (name, title, text) { return '<label class="cd-tick"><input type="checkbox" name="' + name + '" checked><span><b>' + title + '</b>' + text + '</span></label>'; };
      box.innerHTML = '<form><h3 id="keep-h">Keepsake for ' + esc(info.names || 'the couple') + '</h3><p class="kp-what">' + esc(words) + '</p>' +
        tick('book', 'The book', 'Every message with its photo on designed pages. A PDF for the phone, the TV or the printer (A4).') +
        tick('photos', 'The photos', 'Every photo as it came in, with the name of the guest.') +
        tick('cards', 'The messages as pictures', 'One picture for each message, ready to send on WhatsApp.') +
        '<div class="kp-bar" hidden><i></i></div>' +
        '<footer><span class="note" role="status"></span><button type="button" class="k" data-cancel>Cancel</button><button type="submit" class="k go">Make the keepsake</button></footer></form>';
      var find = function (sel) { return box.querySelector(sel); };
      var form = find('form'), note = find('.note'), go = find('[type=submit]'), bar = find('.kp-bar'), cancel = find('[data-cancel]');
      var ticks = Array.prototype.slice.call(box.querySelectorAll('input'));
      var tell = function (text, bad) { note.textContent = text; note.classList.toggle('bad', !!bad); };
      var save = function () {
        var a = document.createElement('a');
        a.href = link.href;
        a.download = link.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
      var ready = function () { if (!busy) { go.disabled = !ticks.some(function (t) { return t.checked; }); go.textContent = 'Make the keepsake'; link = null; } };
      ticks.forEach(function (t) { t.addEventListener('change', ready); });
      cancel.addEventListener('click', function () { box.close(); });
      box.addEventListener('close', function () {
        stop = true;
        if (link) setTimeout(function (href) { URL.revokeObjectURL(href); }, 60000, link.href);
        box.remove();
      });
      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (busy) return;
        if (link) return save();
        busy = true;
        go.disabled = true;
        ticks.forEach(function (t) { t.disabled = true; });
        bar.hidden = false;
        tell('Getting ready');
        await newest();
        find('.kp-what').textContent = look();
        var fill = bar.firstChild, view = null, art = (window.EVENT_BRAND || {}).keepsake || {}, names = [], seen = {};
        try { view = await api('./api/quiz/state', { role: 'host' }); } catch (err) { /* the book is made without the quiz and the guests */ }
        var add = function (name) { name = String(name || '').trim(); if (name && !seen[name.toLowerCase()]) { seen[name.toLowerCase()] = 1; names.push(name); } };
        ((view && view.guestList) || []).forEach(function (g) { if (g.play !== false) add(g.name); });
        notes.forEach(function (m) { add(m.name); });
        names.sort(function (a, b) { return a.localeCompare(b); });
        try {
          var out = await window.WallKeepsake.make({
            names: info.names, date: info.date, occasion: cfg.eventType === 'jubilee' ? 'Silver Jubilee' : '', wedding: info.type === 'wedding',
            notes: notes.map(function (m) {
              var pen = m.channel === 'pen', drawn = pen ? safeSrc(m.inkImg) : '';
              if (pen && !drawn && m.strokes) { drawn = strokesSvg(m.strokes); drawn = drawn ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(drawn) : ''; }
              return { name: m.name, ts: m.ts, text: m.text, ink: drawn, selfie: safeSrc(m.selfie) };
            }),
            guests: names, board: ((view && view.leaderboard) || []).filter(function (row) { return row.points > 0; }), questions: view ? view.total : 0, art: art,
            parts: { book: ticks[0].checked, photos: ticks[1].checked, cards: ticks[2].checked },
            step: function (n, all, words) { fill.style.width = (100 * n / all).toFixed(1) + '%'; tell(words); },
            stopped: function () { return stop; }
          });
          link = { href: URL.createObjectURL(out.blob), name: out.name };
          save();
          tell('Saved in Downloads: ' + out.name + ' (' + (out.blob.size > 9.5e6 ? Math.round(out.blob.size / 1e6) : (out.blob.size / 1e6).toFixed(1)) + ' MB)' + (out.missing ? '. ' + plural(out.missing, 'picture', 'pictures') + ' could not be opened.' : ''), !!out.missing);
          go.textContent = 'Save it again';
          cancel.textContent = 'Close';
        } catch (err) {
          if (!err.stopped) tell('The keepsake could not be made: ' + err.message, true);
        }
        busy = false;
        go.disabled = false;
        ticks.forEach(function (t) { t.disabled = false; });
      });
      document.body.appendChild(box);
      box.showModal();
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
      if (phone) return phone.visible();
      if (dwins.guest || BESIDE_PHONE) return true;
      try { return !!guestWin && !guestWin.closed; } catch (err) { return false; }
    }
    function openGuest() {
      if (phone) {
        if (phone.visible()) phone.hide();
        else setView('ws:guest');
        return;
      }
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
        if (real || outputHere()) return;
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
      openPage(withPin(DIR + 'studio.html?out=1&only=' + encodeURIComponent(scene.id)), scene.name);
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
      else if (act === 'laptop') popLaptop(anchor);
      else if (act === 'laptop-new') ask(anchor, 'Make a new link?', 'The old link stops working, also on a laptop that is using it now.', 'Make a new link', function () { popLaptop(anchor, 'new'); });
      else if (act === 'resolume') popResolume(anchor);
      else if (act === 'output') showOutput();
      else if (act === 'open-next') openScene(P.next);
      else if (act === 'open-live') openScene(P.live);
      else if (act === 'round') window.open(withPin(DIR + 'round.html'), '_blank');
      else if (act === 'embed-open') { if (embedUrl) openPage(embedUrl, VIEW_NAMES[S.view] || 'Page'); }
      else if (act === 'scene') { if (id === P.live) toast(sceneOf(id).name + ' is on air now.'); else setNext(id); }
      else if (act === 'scene-set') { if (id === 'couple') openCouple(); else setView(id === 'quiz' ? 'design:quiz' : 'design:wall'); }
      else if (act === 'couple-set') openCouple();
      else if (act === 'couple') {
        if (from && d('act') === 'restart') ask(anchor, 'Start the questions again?', 'The screen goes back to the title card.', 'Start again', function () { coupleAction('restart', true); });
        else coupleAction(d('act'));
      }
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
      else if (act === 'show-note' || act === 'rotate') noteAction(act, id);
      else if (act === 'note-del') { if (arm('note:' + id)) noteAction('delete', id); }
      else if (act === 'approve-next') approveNext();
      else if (act === 'approve-all') {
        var b = bulk(), n = b.list.length;
        if (!n) toast('No notes are waiting.');
        else if (from) ask(anchor, b.left ? 'Approve ' + plural(n, 'note', 'notes') + ' from invited guests?' : 'Approve all ' + n + ' waiting notes?',
          'They go on the wall at once.' + (b.left ? ' ' + plural(b.left, 'note', 'notes') + ' from people not on the guest list ' + (b.left === 1 ? 'stays' : 'stay') + ' here for you to read.' : ''), b.left ? 'Approve ' + n : 'Approve all', approveBulk);
        else if (arm('approve-all')) approveBulk();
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
      else if (act === 'x-notes') newest().then(exportNotes);
      else if (act === 'x-guests') exportGuests();
      else if (act === 'invites') openInvites();
      else if (act === 'let-in' || act === 'keep-out') guestAct(act, id);
      else if (act === 'x-quiz') exportQuiz();
      else if (act === 'x-book') newest().then(openKeepsake);
      else if (act === 'ev-save') saveEvent();
      else if (act === 'ev-load') pickEvent(anchor);
      else if (act === 'ev-new' || act === 'ev-into') loadEvent(act === 'ev-new');
      else if (act === 'area-max') { if (slot) { S.max = S.max === slot ? '' : slot; applyLayout(); } }
      else if (act === 'area-hide') { if (slot) showPanel(S.layout[slot], false); }
      else if (act === 'area-swap') { if (slot) swapArea(slot, d('type')); }
      else if (act === 'panel-toggle') showPanel(d('type'), !!S.hidden[d('type')]);
      else if (act === 'layout-reset') {
        S.layout = copy(DEFAULT_LAYOUT);
        S.sizes = copy(DEFAULT_SIZES);
        S.autoLeft = true;
        S.hidden = {};
        S.max = '';
        phone?.resetLayout();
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
      if (kind === 'left') drag.from = byId('c-left').getBoundingClientRect().width;
      el.classList.add('drag');
      try { el.setPointerCapture(ev.pointerId); } catch (err) {}
    });
    app.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      var v = drag.kind === 'left' ? drag.from + dx : drag.kind === 'right' ? drag.from - dx : drag.kind === 'top' ? drag.from + dy / drag.h : drag.from - dy;
      S.sizes[drag.kind] = clamp(v, LIMITS[drag.kind][0], LIMITS[drag.kind][1]);
      if (drag.kind === 'left' && dx) S.autoLeft = false;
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
      if (kind === 'left') S.autoLeft = true;
      savePrefs();
      applySizes();
      layoutFrames();
    });

    document.addEventListener('keydown', function (ev) {
      if (document.querySelector('dialog[open]')) return;
      if (ev.key === 'Escape') { closeFloat(); if (phone) phone.restore(); return; }
      if (phone && phone.expanded()) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || S.view !== 'show') return;
      if (ev.key === 'F9') { ev.preventDefault(); approveNext(); return; }
      var el = ev.target;
      var tag = el && el.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
      var scene = SCENES.filter(function (s) { return s.key === ev.key; })[0];
      if (scene) { ev.preventDefault(); setNext(scene.id); return; }
      var move = { ArrowRight: 'next', PageDown: 'next', ArrowLeft: 'back', PageUp: 'back', m: 'match', M: 'match' }[ev.key];
      if (move && round().up && (move !== 'match' || round().match)) { ev.preventDefault(); coupleAction(move); return; }
      if (ev.key === 'Enter') { ev.preventDefault(); take(ev.shiftKey ? 0 : S.fade); }
    });
    window.addEventListener('resize', function () { closeFloat(); layoutFrames(); });
    if (window.ResizeObserver) {
      var watcher = new ResizeObserver(function () { layoutFrames(); });
      ['mon-live', 'mon-next', 'ws'].forEach(function (id) { watcher.observe(byId(id)); });
    }
    window.addEventListener('storage', function (ev) {
      if (ev.key !== PROGRAM_KEY || shared.up) return;
      var other = loadProgram();
      if (other && other.at > P.at) { P = other; if (!P.next) P.next = P.live; paintProgram(); }
    });
    if (bus) {
      bus.onmessage = function (ev) {
        var m = ev.data || {};
        if (m.type === 'out') {
          S.outSeen = Date.now();
          outputSize = Number.isSafeInteger(m.width) && m.width > 0 && Number.isSafeInteger(m.height) && m.height > 0
            ? { width: m.width, height: m.height } : null;
        } else if (m.type === 'out-closed') {
          S.outSeen = 0;
          outputSize = null;
        }
        else return;
        layoutFrames();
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
        api('./api/state' + (S.wall && S.wall.stamp ? '?since=' + encodeURIComponent(S.wall.stamp) : '')).then(function (state) {
          good += 1;
          if (mine === epoch && !state.unchanged) S.wall = state;
        }),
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
        setTimeout(poll, S.quiz && S.quiz.mode !== 'open' && (S.quiz.status === 'ready' || S.quiz.status === 'open') ? pace(1000, 1500) : 3000);   // a running question is followed closely
      });
    }
    function tick() {
      if (outputSize && !outputHere()) { outputSize = null; layoutFrames(); }
      var d = new Date();
      text('clock', two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()));
      paintTop();
      paintStatus();
    }
    function begin() {
      if (SHARED) join();
      else if (dropOldRound() || !stored || staleMix) commit();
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
        el.innerHTML = '<div><h1>The control room runs on the main computer</h1><p>To run it here too, open the private link shown there: press Output, then On the other laptop. Guests use the guest page.</p>' +
          '<a class="k go" href="' + esc(withPin(DIR + 'quiz.html?view=home')) + '">Go to the guest page</a></div>';
        document.body.appendChild(el);
      });
    }
  }

  try { bus = new BroadcastChannel(CHANNEL); } catch (err) {}
  if (OUT) startOutput();
  else startRoom();
})();
