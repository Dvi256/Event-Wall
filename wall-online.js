/*
 * Message Wall, guest sign-in and quiz - online mode.
 *
 * When the pages are published on GitHub Pages there is no local server,
 * so this script answers their /api/... requests itself and stores
 * everything in Supabase (database + photo storage + host sign-in).
 * The pages themselves are unchanged: they still ask for /api/state,
 * /api/guest-access, /api/quiz/state and so on.
 *
 * Needs window.WALL_ONLINE = { supabaseUrl, supabaseKey } (wall-config.js),
 * where supabaseKey is the PUBLIC anon / publishable key, never a secret key.
 */
(function () {
  'use strict';

  var C = window.WALL_ONLINE || {};
  if (!C.supabaseUrl || !C.supabaseKey) return;

  var BASE = String(C.supabaseUrl).trim().replace(/\/+$/, '');
  var KEY = String(C.supabaseKey).trim();
  var JWT_KEY = /^eyJ/.test(KEY);
  var BUCKET = 'wall-media';
  var STORAGE_REL = '/storage/v1/object/public/';
  var SESSION_KEY = 'wall_online_session_v1';
  var OAUTH_KEY = 'wall_online_oauth_v1';
  var PROVIDERS_KEY = 'wall_online_providers_v1';
  // Other ways to sign in that Supabase can offer. A button shows only for one that is switched on there.
  var PROVIDER_NAMES = { github: 'GitHub' };
  // A host can also sign in with a short username, for example "admin". The username is the
  // start of the account's email and the rest is this Supabase project's own address, which
  // takes no mail: "admin" is the account admin@<project>.supabase.co. The owner makes that
  // account in Supabase (Authentication > Users); its password is kept only by Supabase.
  var USERNAME_DOMAIN = (function () {
    try { return new URL(BASE).hostname || 'event-wall.invalid'; } catch (e) { return 'event-wall.invalid'; }
  })();
  function accountEmail(login) {
    var v = String(login || '').trim().toLowerCase();
    return !v || v.indexOf('@') >= 0 ? v : v + '@' + USERNAME_DOMAIN;
  }
  var PROVIDER_ICONS = {
    github: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>'
  };
  var OAUTH_MAX_MS = 15 * 60 * 1000;
  var GUEST_REFRESH_MS = 60000;
  var OFFLINE = 'No internet connection. Check your mobile data or Wi-Fi and try again.';
  var NOT_SET_UP = 'The wall database is not set up yet. Run supabase/setup.sql in the Supabase SQL editor.';
  var realFetch = window.fetch.bind(window);

  // Coming back from "Sign in with GitHub", Supabase adds ?code=... (or ?error=...) to the
  // address. It is taken out again here, before anything below reads the address, and the
  // sign-in is finished at the end of this file.
  var oauthBack = takeOAuthReturn();

  var params = new URLSearchParams(location.search);
  // The quiz page has its own views: guests by default, ?view=host and ?view=screen.
  var onQuizPage = /\/quiz(\.html)?$/i.test(location.pathname);
  // The control room (studio.html) is a host page; its output window (?out) is a screen.
  var onStudio = /\/studio(\.html)?$/i.test(location.pathname);
  // The page for the two round side screens (round.html) is a screen.
  var onRound = /\/round(\.html)?$/i.test(location.pathname);
  // The wall page itself (not the quiz, the control room or the round screens).
  var onWall = !onQuizPage && !onStudio && !onRound;
  // The control room shows the wall page in its own frame (Wall settings); that frame keeps it.
  var inRoom = false;
  try { inRoom = !!(window.frameElement && window.frameElement.id === 'embed-frame'); } catch (e) {}
  var quizView = onQuizPage ? params.get('view') : '';
  var guestMode = onQuizPage ? (quizView !== 'host' && quizView !== 'screen')
    : !onRound && (params.get('guest') === '1' || params.get('view') === 'guest');
  var ledMode = onQuizPage ? quizView === 'screen'
    : onRound || params.get('display') === 'led' || params.get('view') === 'led' || (onStudio && params.has('out'));
  var hostMode = !guestMode && !ledMode;
  // Guests and screens can be pinned to one wall with ?e=<wall-id>;
  // otherwise they follow the wall the host made active.
  var pinnedWall = hostMode ? null : (cleanId(params.get('e') || params.get('wall')) || null);

  function cleanId(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64);
  }

  // ---------- small helpers ---------------------------------------------------

  function apiError(status, message) {
    var e = new Error(message);
    e.status = status;
    return e;
  }

  function respond(status, obj) {
    return new Response(JSON.stringify(obj), {
      status: status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  function canon(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; })
      .map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }

  function withoutMeta(m) {
    var o = {};
    Object.keys(m || {}).forEach(function (k) {
      if (k !== '_rev' && k !== 'via' && m[k] !== undefined) o[k] = m[k];
    });
    return o;
  }

  function absUrl(v) {
    return typeof v === 'string' && v.indexOf(STORAGE_REL) === 0 ? BASE + v : v;
  }

  function relUrl(v) {
    return typeof v === 'string' && v.indexOf(BASE + STORAGE_REL) === 0 ? v.slice(BASE.length) : v;
  }

  function fromServerMsg(n) {
    var m = {};
    Object.keys(n).forEach(function (k) { m[k] = n[k]; });
    m.selfie = absUrl(m.selfie);
    m.inkImg = absUrl(m.inkImg);
    if (!m.channel) m.channel = (m.inkImg || m.strokes) ? 'pen' : 'type';
    return m;
  }

  // Pictures the host puts in the settings: kept in photo storage, with only their address in the settings.
  var CFG_PICTURES = ['lowerThirdPhoto', 'cardBgImage', 'stageBgImage'];
  function fromServerCfg(cfg) {
    if (!cfg || typeof cfg !== 'object') return cfg || null;
    var c = {};
    Object.keys(cfg).forEach(function (k) { c[k] = cfg[k]; });
    CFG_PICTURES.forEach(function (k) { if (c[k] !== undefined) c[k] = absUrl(c[k]); });
    return c;
  }

  function byTime(a, b) {
    return ((a.ts || 0) - (b.ts || 0)) || (String(a.id) < String(b.id) ? -1 : 1);
  }

  function whenReady(fn) {
    if (document.body) fn();
    else document.addEventListener('DOMContentLoaded', fn, { once: true });
  }

  // ---------- host session (Supabase Auth) ------------------------------------

  function loadSession() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return s && s.access_token && s.refresh_token ? s : null;
    } catch (e) {
      return null;
    }
  }

  // "via" is given at a new sign-in ('email' or 'github'); a refresh keeps what was stored.
  // Only Supabase's own two tokens are kept, never a token for the GitHub account itself.
  function storeSession(d, via, label) {
    var prev = via ? {} : (loadSession() || {});
    var about = (d.user && d.user.user_metadata) || {};
    var s = {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at || (Math.floor(Date.now() / 1000) + (d.expires_in || 3600)),
      email: (d.user && d.user.email) || prev.email || '',
      via: via || prev.via || '',
      name: via ? (via === 'email' ? String(label || '').slice(0, 80) : String(about.user_name || about.preferred_username || '').slice(0, 80)) : (prev.name || '')
    };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
    return s;
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  var refreshing = null;
  function hostToken(force) {
    var s = loadSession();
    if (!s) return Promise.resolve(null);
    if (!force && s.expires_at && Date.now() / 1000 < s.expires_at - 90) {
      return Promise.resolve(s.access_token);
    }
    if (refreshing) return refreshing;
    refreshing = (async function () {
      var r;
      try {
        r = await realFetch(BASE + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { apikey: KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: s.refresh_token })
        });
      } catch (e) {
        throw apiError(503, OFFLINE);
      }
      var d = await r.json().catch(function () { return {}; });
      if (r.ok && d.access_token) return storeSession(d).access_token;
      // Another tab may have refreshed the session a moment ago.
      var again = loadSession();
      if (again && again.refresh_token !== s.refresh_token) return again.access_token;
      clearSession();
      sessionEnded('Your host sign-in has ended. Please sign in again.');
      return null;
    })();
    refreshing.then(clear, clear);
    function clear() { refreshing = null; }
    return refreshing;
  }

  // "login" is a username or a full email.
  async function signIn(login, password) {
    var email = accountEmail(login);
    var r;
    try {
      r = await realFetch(BASE + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password })
      });
    } catch (e) {
      throw new Error(OFFLINE);
    }
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok || !d.access_token) {
      throw new Error(d.error_description || d.msg || d.message || 'Sign-in failed');
    }
    storeSession(d, 'email', String(login).indexOf('@') >= 0 ? '' : String(login).trim().toLowerCase());
  }

  // ---------- signing in with GitHub (through Supabase) ------------------------
  // The usual safe way for a page that has no server of its own (PKCE): the page keeps a
  // one-time secret in this browser and sends only its fingerprint along. Supabase then
  // hands the sign-in over only to the page that still holds the secret.

  function readOAuthStart() {
    try {
      var p = JSON.parse(localStorage.getItem(OAUTH_KEY) || 'null');
      return p && typeof p.verifier === 'string' && typeof p.redirect === 'string' ? p : null;
    } catch (e) {
      return null;
    }
  }

  function forgetOAuthStart() {
    try { localStorage.removeItem(OAUTH_KEY); } catch (e) {}
  }

  function takeOAuthReturn() {
    var p = readOAuthStart();
    if (!p) return null;
    if (!(Date.now() - p.at < OAUTH_MAX_MS)) {
      forgetOAuthStart();
      return null;
    }
    // Supabase sends people back to the page they started from; when it does not know that
    // page's address it falls back to the site's front page, and that return counts too.
    var here = location.origin + location.pathname;
    if (here !== p.redirect && here !== p.redirect.replace(/[^/]*$/, '')) return null;
    var q = new URLSearchParams(location.search);
    var h = new URLSearchParams(location.hash.replace(/^#/, ''));
    var code = q.get('code') || '';
    var error = q.get('error') || h.get('error') || '';
    // Guest links carry a short ?code= of their own; the one from Supabase is long.
    if (code.length < 16 && !error) return null;
    forgetOAuthStart();
    var back = location.pathname;
    try {
      var u = new URL(p.back, location.href);
      if (u.origin === location.origin) back = u.pathname + u.search + u.hash;
    } catch (e) {}
    try {
      history.replaceState(null, '', back);
    } catch (e) {
      try { history.replaceState(null, '', location.pathname); } catch (e2) {}
    }
    return {
      provider: PROVIDER_NAMES[p.provider] ? p.provider : '',
      verifier: p.verifier,
      code: error ? '' : code,
      error: q.get('error_code') || h.get('error_code') || error,
      text: q.get('error_description') || h.get('error_description') || ''
    };
  }

  // The tab that carries the sign-in: the whole tab, also when this page is shown inside
  // the control room. Inside somebody else's page there is none, so no button is offered.
  function signInWindow() {
    try {
      if (window.top.location.origin === location.origin) return window.top;
    } catch (e) {}
    return null;
  }

  function randomText(len) {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    var bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    var out = '';
    for (var i = 0; i < len; i++) out += chars.charAt(bytes[i] & 63);
    return out;
  }

  async function startOAuth(provider) {
    var win = signInWindow();
    if (!win) throw new Error('Open this page in a tab of its own to sign in with ' + PROVIDER_NAMES[provider] + '.');
    var verifier = randomText(64);
    var challenge = verifier;
    var method = 'plain';
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      var hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
      var bin = '';
      for (var i = 0; i < hash.length; i++) bin += String.fromCharCode(hash[i]);
      challenge = btoa(bin).split('+').join('-').split('/').join('_').replace(/=+$/, '');
      method = 's256';
    }
    var back = new URL(win.location.href);
    back.searchParams.delete('signout');
    var redirect = back.origin + back.pathname;
    try {
      localStorage.setItem(OAUTH_KEY, JSON.stringify({
        provider: provider, verifier: verifier, redirect: redirect, back: back.toString(), at: Date.now()
      }));
    } catch (e) {
      throw new Error('This browser does not let this page keep anything, so the sign-in cannot finish here.');
    }
    win.location.assign(BASE + '/auth/v1/authorize?provider=' + encodeURIComponent(provider) +
      '&redirect_to=' + encodeURIComponent(redirect) +
      '&code_challenge=' + challenge + '&code_challenge_method=' + method);
  }

  function oauthProblem(code, text, label) {
    code = String(code || '');
    text = String(text || '');
    if (code === 'signup_disabled' || /signups? not allowed/i.test(text)) {
      return 'That ' + label + ' account has no login on this wall yet, and new logins are switched off in Supabase.';
    }
    if (/^flow_state|bad_code_verifier/.test(code)) {
      return 'The ' + label + ' sign-in took too long or was started twice. Please try again.';
    }
    if (/exchange external code/i.test(text)) {
      return label + ' did not accept the secret key saved in Supabase. The owner of the wall pastes the Client Secret ' +
        'again there, under Authentication > Sign In / Providers > ' + label + '.';
    }
    if (/email/i.test(code + ' ' + text)) {
      return label + ' did not pass on a confirmed email address. Confirm your email with ' + label + ' and try again.';
    }
    if (code === 'access_denied' || /denied|cancel/i.test(text)) return 'The ' + label + ' sign-in was cancelled.';
    return 'The ' + label + ' sign-in did not finish' + (text ? ' (' + text.slice(0, 160) + ')' : '') + '. Please try again.';
  }

  async function finishOAuth(back) {
    var label = PROVIDER_NAMES[back.provider] || 'account';
    if (hostMode) showSignIn('Signing you in with ' + label + '...', true);
    var problem;
    if (!back.code) {
      problem = oauthProblem(back.error, back.text, label);
    } else {
      try {
        var r = await realFetch(BASE + '/auth/v1/token?grant_type=pkce', {
          method: 'POST',
          headers: { apikey: KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ auth_code: back.code, code_verifier: back.verifier })
        });
        var d = await r.json().catch(function () { return {}; });
        if (r.ok && d.access_token && d.refresh_token) {
          storeSession(d, back.provider || 'other');
          location.replace(pageUrl(onWall ? { host: '1' } : null));
          return;
        }
        problem = oauthProblem(d.error_code || d.error, d.msg || d.error_description || d.message, label);
      } catch (e) {
        problem = OFFLINE;
      }
    }
    if (hostMode) showSignIn(problem);
    else console.warn('[wall online]', problem);
  }

  // Which of those ways are switched on: remembered from the last visit, then asked again.
  function knownProviders() {
    try {
      var c = JSON.parse(localStorage.getItem(PROVIDERS_KEY) || 'null');
      if (!c || c.base !== BASE || !Array.isArray(c.list)) return [];
      return c.list.filter(function (p) { return !!PROVIDER_NAMES[p]; });
    } catch (e) {
      return [];
    }
  }

  var providersAsked = null;
  function askProviders() {
    if (providersAsked) return providersAsked;
    providersAsked = (async function () {
      try {
        var r = await realFetch(BASE + '/auth/v1/settings', { headers: { apikey: KEY }, cache: 'no-store' });
        if (!r.ok) return knownProviders();
        var d = await r.json();
        var list = Object.keys(PROVIDER_NAMES).filter(function (p) {
          return !!(d && d.external && d.external[p] === true);
        });
        try { localStorage.setItem(PROVIDERS_KEY, JSON.stringify({ base: BASE, list: list })); } catch (e) {}
        return list;
      } catch (e) {
        return knownProviders();
      }
    })();
    return providersAsked;
  }

  async function signOut() {
    var s = loadSession();
    clearSession();
    if (s) {
      try {
        // scope=local ends only this device's sign-in. Without it Supabase signs the account out on
        // every device, so pressing Sign out on a phone would drop the control room within the hour.
        await realFetch(BASE + '/auth/v1/logout?scope=local', {
          method: 'POST',
          headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token }
        });
      } catch (e) {}
    }
    location.replace(pageUrl({ host: '1' }));
  }

  // ---------- Supabase requests ----------------------------------------------

  async function call(path, opts, asHost) {
    var headers = { apikey: KEY };
    Object.keys(opts.headers || {}).forEach(function (k) { headers[k] = opts.headers[k]; });
    var r = null;
    for (var attempt = 0; attempt < 2; attempt++) {
      var token = asHost ? await hostToken(attempt > 0) : null;
      if (token) headers.Authorization = 'Bearer ' + token;
      else if (JWT_KEY) headers.Authorization = 'Bearer ' + KEY;
      else delete headers.Authorization;
      try {
        r = await realFetch(BASE + path, {
          method: opts.method || 'POST',
          headers: headers,
          body: opts.body,
          cache: 'no-store',
          signal: opts.signal
        });
      } catch (e) {
        throw apiError(503, OFFLINE);
      }
      if (r.status === 401 && token && attempt === 0) continue;
      break;
    }
    return r;
  }

  async function rpc(fn, args, asHost, signal) {
    var r = await call('/rest/v1/rpc/' + fn, {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {}),
      signal: signal
    }, asHost);
    var text = await r.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) {}
    if (!r.ok) {
      var code = data && data.code;
      var msg = (data && (data.message || data.error_description || data.msg || data.error))
        || ('The wall service answered ' + r.status);
      if (code === 'PGRST202' || code === '42883') msg = NOT_SET_UP;
      // PT401 is the database asking a guest to sign in with their name; its own words are kept.
      else if (r.status === 401 && code !== 'PT401') msg = 'Please sign in again as the wall host';
      throw apiError(r.status === 401 ? 401 : (r.status || 500), msg);
    }
    return data;
  }

  // ---------- photos (Supabase Storage) --------------------------------------

  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
  var uploaded = new Map();

  async function sha256Hex(bytes) {
    if (window.crypto && crypto.subtle) {
      var h = await crypto.subtle.digest('SHA-256', bytes);
      return Array.prototype.map.call(new Uint8Array(h), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    }
    var rnd = new Uint8Array(16);
    crypto.getRandomValues(rnd);
    return Array.prototype.map.call(rnd, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  async function uploadDataUrl(dataUrl, wallId, folder, asHost, label) {
    var memo = wallId + '|' + folder + '|' + dataUrl.length + '|' + dataUrl.slice(-64);
    if (uploaded.has(memo)) return uploaded.get(memo);
    var m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]*)$/i.exec(dataUrl);
    var mime = m ? m[1].toLowerCase().replace('image/jpg', 'image/jpeg') : '';
    if (!m || !EXT[mime]) throw apiError(400, label + ' is not a supported image');
    var bin = atob(m[2].replace(/\s+/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.length > 6 * 1024 * 1024) throw apiError(413, label + ' is too large');
    var path = wallId + '/' + folder + '/' + (await sha256Hex(bytes)).slice(0, 32) + '.' + EXT[mime];
    var r = await call('/storage/v1/object/' + BUCKET + '/' + path, {
      headers: { 'Content-Type': mime, 'x-upsert': 'false', 'cache-control': 'max-age=31536000' },
      body: new Blob([bytes], { type: mime })
    }, asHost);
    if (!r.ok) {
      var d = await r.json().catch(function () { return {}; });
      var dup = r.status === 409 || String(d.statusCode) === '409'
        || /already exists|duplicate/i.test(String(d.message || d.error || ''));
      if (!dup) {
        throw apiError(r.status === 413 ? 413 : 502,
          label + ' could not be uploaded' + (d.message ? ' (' + d.message + ')' : '') + '. Please try again.');
      }
    }
    var rel = STORAGE_REL + BUCKET + '/' + path;
    uploaded.set(memo, rel);
    return rel;
  }

  async function removeWallPhotos(wallId) {
    var folders = [wallId + '/guest', wallId + '/host'];
    for (var f = 0; f < folders.length; f++) {
      for (var round = 0; round < 50; round++) {
        var r = await call('/storage/v1/object/list/' + BUCKET, {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefix: folders[f], limit: 1000, offset: 0 })
        }, true);
        if (!r.ok) return;
        var items = (await r.json().catch(function () { return []; })) || [];
        var names = items.map(function (it) { return it && it.name; }).filter(Boolean);
        if (!names.length) break;
        await call('/storage/v1/object/' + BUCKET, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: names.map(function (n) { return folders[f] + '/' + n; }) })
        }, true);
        if (names.length < 1000) break;
      }
    }
  }

  // ---------- local copy of the wall ------------------------------------------

  var store = {
    loaded: false, withNotes: false, wallId: null, rev: -1, cfg: null,
    project: null, projects: [], canUndo: false, isHost: false, lastSync: 0,
    notes: new Map(), canon: new Map()
  };
  // What the page was last given: only notes the page has seen may be
  // removed when it saves, so a guest note that just arrived is never lost.
  // The settings are kept too, to see which of them the page changed itself.
  var delivered = { token: null, ids: new Set(), cfg: null };

  function noteCanon(id) {
    if (!store.canon.has(id)) store.canon.set(id, canon(withoutMeta(store.notes.get(id))));
    return store.canon.get(id);
  }

  function meta(extra) {
    var out = {
      updatedAt: delivered.token,
      project: store.project,
      projects: store.isHost ? store.projects : [],
      canUndo: !!store.canUndo,
      baseUrl: '',
      lanUrls: [],
      projectsRoot: 'Online'
    };
    Object.keys(extra || {}).forEach(function (k) { out[k] = extra[k]; });
    return out;
  }

  function deliver(extra) {
    var list = Array.from(store.notes.values()).sort(byTime).map(fromServerMsg);
    delivered = {
      token: (store.wallId || 'none') + '@' + store.rev + (store.withNotes ? '' : ':settings'),
      ids: new Set(list.map(function (m) { return String(m.id); })),
      cfg: store.cfg
    };
    var out = meta(extra);
    out.cfg = fromServerCfg(store.cfg);
    out.messages = list;
    return out;
  }

  async function doSync(force) {
    var asHost = hostMode && !!loadSession();
    var withNotes = !guestMode;
    var since = store.loaded && store.withNotes === withNotes ? store.rev : 0;
    if (store.loaded && !force) {
      var v = await rpc('wall_version', { p_wall: pinnedWall }, false);
      if (v && v.id === store.wallId && v.rev === store.rev) {
        store.lastSync = Date.now();
        return;
      }
      if (!v || v.id !== store.wallId) since = 0;
    }
    var d = await rpc('wall_sync', { p_wall: pinnedWall, p_since: since, p_notes: withNotes }, asHost);
    if (since > 0 && d.project.id !== store.wallId) {
      since = 0;
      d = await rpc('wall_sync', { p_wall: pinnedWall, p_since: 0, p_notes: withNotes }, asHost);
    }
    if (since === 0) {
      store.notes = new Map();
      store.canon = new Map();
    }
    (d.notes || []).forEach(function (n) {
      var id = String(n.id);
      if (n.removed) store.notes.delete(id);
      else store.notes.set(id, n);
      store.canon.delete(id);
    });
    store.loaded = true;
    store.withNotes = withNotes;
    store.wallId = d.project.id;
    store.rev = d.rev;
    store.cfg = d.cfg || null;
    store.project = d.project;
    store.projects = d.projects || [];
    store.canUndo = !!d.canUndo;
    store.isHost = !!d.isHost;
    store.lastSync = Date.now();
    // (A sign-in that ended during the request has already put the sign-in form up.)
    if (hostMode && asHost && !d.isHost && loadSession()) notAHost();
  }

  // Every change to the local copy runs one at a time, in order.
  var chain = Promise.resolve();
  function queued(task) {
    var p = chain.then(task);
    chain = p.catch(function () {});
    return p;
  }

  var pendingGet = null;
  function getState() {
    if (pendingGet) return pendingGet;
    pendingGet = queued(async function () {
      if (hostMode && !loadSession()) throw apiError(401, 'Sign in as the wall host');
      if (guestMode && store.loaded && Date.now() - store.lastSync < GUEST_REFRESH_MS) return deliver();
      await doSync(false);
      return deliver();
    });
    pendingGet.then(done, done);
    function done() { pendingGet = null; }
    return pendingGet;
  }

  function requireHost() {
    if (!hostMode || !loadSession()) throw apiError(403, 'Sign in as the wall host to change the wall');
  }

  async function cfgToServer(cfg, wallId) {
    if (!cfg || typeof cfg !== 'object') return cfg || null;
    var c = {};
    Object.keys(cfg).forEach(function (k) { if (cfg[k] !== undefined) c[k] = cfg[k]; });
    for (var i = 0; i < CFG_PICTURES.length; i++) {
      var k = CFG_PICTURES[i];
      if (typeof c[k] === 'string' && c[k].indexOf('data:') === 0) c[k] = await uploadDataUrl(c[k], wallId, 'host', true, 'Picture');
      else if (c[k] !== undefined) c[k] = relUrl(c[k]);
    }
    return c;
  }

  async function msgToServer(m, wallId) {
    var o = withoutMeta(m);
    o.id = String(m.id);
    var fields = ['selfie', 'inkImg'];
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (typeof o[f] === 'string' && o[f].indexOf('data:') === 0) {
        o[f] = await uploadDataUrl(o[f], wallId, 'host', true, f === 'selfie' ? 'Selfie' : 'Handwritten note');
      } else if (o[f] !== undefined) {
        o[f] = relUrl(o[f]);
      }
    }
    return o;
  }

  // The settings to save: the newest ones, with only what this page changed. So two computers can
  // work side by side, and a change of colour here never takes back something the other one just did.
  function mergedCfg(sent) {
    if (!sent || !store.cfg) return sent || store.cfg;
    var before = delivered.cfg || store.cfg;
    var next = Object.assign({}, store.cfg);
    Object.keys(sent).forEach(function (k) {
      if (canon(sent[k]) !== canon(before[k])) next[k] = sent[k];
    });
    Object.keys(before).forEach(function (k) {
      if (sent[k] === undefined && k !== 'couple') delete next[k];
    });
    // Which note is held on the big screen changes with the notes only.
    if (store.cfg.featuredNoteId !== undefined) next.featuredNoteId = store.cfg.featuredNoteId;
    return next;
  }

  // The host page saves the wall; send only what actually changed. Without a list of notes, the notes
  // stay as they are. Notes the wall already has are never overwritten: approving them has its own way.
  function saveState(body) {
    return queued(async function () {
      requireHost();
      if (!store.loaded || !store.withNotes) {
        await doSync(true);
        throw apiError(409, 'The wall was still loading. Please make that change again.');
      }
      var wallId = store.wallId;
      var sent = await cfgToServer(body && body.cfg, wallId);
      await doSync(false);
      if (store.wallId !== wallId || (body && body.projectKey && body.projectKey !== wallId)) {
        throw apiError(409, 'The active event changed. This page will show the new one in a moment.');
      }
      var cfgOut = mergedCfg(sent);
      var cfgChanged = canon(cfgOut) !== canon(store.cfg);
      var posted = new Set();
      var upserts = [];
      var deletes = [];
      if (body && Array.isArray(body.messages)) {
        for (var i = 0; i < body.messages.length; i++) {
          var m = body.messages[i];
          if (!m || typeof m !== 'object' || m.id === undefined || m.id === null) continue;
          var id = String(m.id);
          if (posted.has(id)) continue;
          posted.add(id);
          if (!store.notes.has(id) && !delivered.ids.has(id)) upserts.push(await msgToServer(m, wallId));
        }
        delivered.ids.forEach(function (id) {
          if (!posted.has(id) && store.notes.has(id)) deletes.push(id);
        });
      }
      if (cfgChanged || upserts.length || deletes.length) {
        await rpc('wall_host_apply', {
          p_wall: wallId,
          p_cfg: cfgOut,
          p_cfg_changed: cfgChanged,
          p_upserts: upserts,
          p_deletes: deletes
        }, true);
        store.cfg = cfgOut;
        store.canUndo = true;
        upserts.forEach(function (sm) {
          var prev = store.notes.get(sm.id);
          var n = {};
          Object.keys(sm).forEach(function (k) { n[k] = sm[k]; });
          n.via = prev && prev.via ? prev.via : 'host';
          store.notes.set(sm.id, n);
          store.canon.delete(sm.id);
        });
        deletes.forEach(function (id) {
          store.notes.delete(id);
          store.canon.delete(id);
        });
        if (body && Array.isArray(body.messages)) delivered.ids = posted;
      }
      if (sent) delivered.cfg = sent;
      return meta();
    });
  }

  // A studio change only carries scan settings. Passing it through saveState
  // would interpret the missing messages as a request to remove every note.
  var SCAN_FIELDS = new Set([
    'showQr', 'qrItems', 'qrSourceCode', 'qrRhythm', 'qrBoardScale', 'qrBoardX', 'qrBoardY',
    'qrStyle', 'qrTitle', 'qrSubtitle', 'qrShowSeconds', 'qrRestSeconds', 'qrStartedAt',
    'lowerThirdPhoto', 'lowerThirdPhotoEnabled', 'waNumber', 'tgHandle', 'couple'
  ]);

  function saveScanBoard(body) {
    return queued(async function () {
      requireHost();
      var patch = body.patch;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length ||
          Object.keys(patch).some(function (k) { return !SCAN_FIELDS.has(k); })) {
        throw apiError(400, 'Invalid scan board settings');
      }
      if (patch.qrItems !== undefined && (!patch.qrItems || typeof patch.qrItems !== 'object' ||
          Array.isArray(patch.qrItems) || Object.keys(patch.qrItems).some(function (k) {
            return ['guest', 'whatsapp', 'telegram'].indexOf(k) < 0 || typeof patch.qrItems[k] !== 'boolean';
          }))) throw apiError(400, 'Invalid scan board channels');

      if (patch.couple !== undefined && (!patch.couple || typeof patch.couple !== 'object' ||
          !Array.isArray(patch.couple.questions) ||
          patch.couple.questions.some(function (q) { return typeof q !== 'string'; }))) {
        throw apiError(400, 'The questions are missing');
      }

      function checkWall() {
        if (!store.isHost) throw apiError(403, 'Sign in as the wall host to change the wall');
        if (body.projectId !== store.wallId) throw apiError(409, 'The event changed. Reopen the scan board settings.');
      }
      await doSync(true);
      checkWall();
      var changes = await cfgToServer(patch, store.wallId);
      if (typeof patch.lowerThirdPhoto === 'string' && patch.lowerThirdPhoto.indexOf('data:') === 0) {
        // A photo upload can take time. Recheck the active event and fetch any
        // design changes made while it was uploading before merging the patch.
        await doSync(true);
        checkWall();
      }
      var prev = store.cfg || {};
      if (changes.qrItems) changes.qrItems = Object.assign({}, prev.qrItems, changes.qrItems);
      var next = Object.assign({}, prev, changes);
      if (canon(next) !== canon(prev)) {
        await rpc('wall_host_apply', {
          p_wall: store.wallId, p_cfg: next, p_cfg_changed: true, p_upserts: [], p_deletes: []
        }, true);
        await doSync(true);
      }
      return deliver();
    });
  }

  function guestMessage(body) {
    return queued(async function () {
      var msg = body && body.message;
      if (!msg || typeof msg !== 'object') throw apiError(400, 'A guest message is required');
      if (!store.loaded) await doSync(true);
      var wallId = store.wallId;
      var note = {};
      ['channel', 'text', 'font', 'fontStyle', 'name', 'tint', 'inkHex', 'rot', 'sourceCode',
        'selfieCrops', 'strokes'].forEach(function (k) {
        if (msg[k] !== undefined) note[k] = msg[k];
      });
      // The guest's sign-in travels with the note; the database checks it.
      if (body.guestToken) note.guestToken = String(body.guestToken).slice(0, 96);
      if (msg.selfie) {
        note.selfie = String(msg.selfie).indexOf('data:') === 0
          ? await uploadDataUrl(msg.selfie, wallId, 'guest', false, 'Your photo')
          : relUrl(msg.selfie);
      }
      if (msg.inkImg) {
        note.inkImg = String(msg.inkImg).indexOf('data:') === 0
          ? await uploadDataUrl(msg.inkImg, wallId, 'guest', false, 'Your handwriting')
          : relUrl(msg.inkImg);
      }
      var res = await rpc('wall_submit_note', { p_wall: wallId, p_note: note }, hostMode && !!loadSession());
      return deliver({ submitted: fromServerMsg(res.submitted) });
    });
  }

  function messageAction(body) {
    return queued(async function () {
      requireHost();
      if (!store.loaded) await doSync(true);
      if (body && body.action === 'approve' && Array.isArray(body.ids)) {      // the notes the host saw, in one go
        var many = body.ids.map(String), got = [];
        for (var i = 0; i < many.length; i += 6) {
          (await Promise.all(many.slice(i, i + 6).map(function (id) {
            return rpc('wall_moderate', { p_wall: store.wallId, p_action: 'approve', p_id: id }, true)
              .catch(function (err) { if (err.status === 404) return null; throw err; });      // removed by the other operator
          }))).forEach(function (one) { if (one) got = got.concat(one.affectedIds || []); });
        }
        await doSync(false);
        return deliver({ action: 'approve', affectedIds: got });
      }
      var res = await rpc('wall_moderate', {
        p_wall: store.wallId,
        p_action: body && body.action,
        p_id: body && body.id ? String(body.id) : null
      }, true);
      await doSync(false);
      return deliver({ action: res.action, affectedIds: res.affectedIds || [] });
    });
  }

  function projectAction(body) {
    return queued(async function () {
      requireHost();
      if (!store.loaded) await doSync(true);
      var action = body && body.action;
      if (action === 'create') {
        await rpc('wall_create', { p_name: String(body.name || '') }, true);
      } else if (action === 'select') {
        await rpc('wall_select', { p_id: String(body.id || '') }, true);
      } else if (action === 'delete') {
        var gone = String(body.id || store.wallId || '');
        await rpc('wall_delete', { p_id: gone }, true);
        removeWallPhotos(gone).catch(function () {});
      } else if (action === 'clear') {
        await rpc('wall_clear', { p_wall: store.wallId }, true);
      } else if (action === 'undo') {
        await rpc('wall_undo', { p_wall: store.wallId }, true);
      } else {
        throw apiError(400, 'Unknown project action');
      }
      if (action === 'create' || action === 'select' || action === 'delete') store.loaded = false;
      await doSync(true);
      return deliver();
    });
  }

  // ---------- guest sign-in, the invitations and the quiz ------------------------

  // Each of these is one database function, which gets the page's own request.
  var QUIZ_FN = {
    'guest-access': 'wall_guest_access',
    'guest-register': 'wall_guest_register',
    'guest-name': 'wall_guest_name',
    'guest-invite': 'wall_guest_invite',
    'quiz/state': 'wall_quiz_state',
    'quiz/play': 'wall_quiz_play',
    'quiz/answer': 'wall_quiz_answer',
    'quiz/host': 'wall_quiz_host',
    'quiz/invites': 'wall_quiz_invites'
  };

  async function quizCall(route, body, signal) {
    var asHost = route === 'quiz/host' || route === 'quiz/invites' ||
      (route === 'quiz/state' && (body.role === 'host' || body.role === 'demo'));
    if (asHost && !loadSession()) throw apiError(403, 'Sign in as the wall host to run the quiz');
    var args = { p_wall: pinnedWall, p_body: body };
    try {
      return await rpc(QUIZ_FN[route], args, asHost, signal);
    } catch (err) {
      if (asHost && err.status === 403 && loadSession()) notAHost();
      // A tap on an answer is worth a second try when the network or the service hiccups. The first answer counts, so it is safe.
      if ((route === 'quiz/answer' || route === 'quiz/play') && (err.status >= 500 || err.status === 429)) {
        await new Promise(function (go) { setTimeout(go, 400 + Math.random() * 600); });
        return rpc(QUIZ_FN[route], args, asHost, signal);
      }
      throw err;
    }
  }

  // ---------- one programme for every control room and screen ---------------------
  // Which scene is on air is kept in the database, so a control room on another computer and every screen
  // follow it. Only a signed-in host changes it. A screen says which one it is, so the host sees what is open.
  function programCall(query, body, signal) {
    var ask = { as: query.get('as') || '', me: query.get('me') || '', in: query.get('in') || '', size: query.get('size') || '' };
    ['set', 'seed', 'roundAge'].forEach(function (k) { if (body[k] !== undefined) ask[k] = body[k]; });
    var changes = !!(ask.set || ask.seed);
    if (changes) requireHost();
    return rpc('wall_program_state', { p_wall: pinnedWall, p_body: ask }, changes, signal);
  }

  // ---------- answer the pages' /api requests --------------------------------

  var API_RE = /\/api\/(state|scan-board|guest-message|message-action|projects|project|info|program|guest-access|guest-register|guest-name|guest-invite|quiz\/(?:state|play|answer|host|invites))$/;

  async function handle(route, method, rawBody, query, signal) {
    try {
      var body = {};
      if (typeof rawBody === 'string' && rawBody) body = JSON.parse(rawBody);
      if (!body || typeof body !== 'object') body = {};
      if (method === 'GET' && (route === 'state' || route === 'info')) {
        return respond(200, await getState());
      }
      if (method === 'GET' && route === 'projects') {
        requireHost();
        return respond(200, await getState());
      }
      if (method === 'POST' && route === 'state') return respond(200, await saveState(body));
      if (method === 'POST' && route === 'scan-board') return respond(200, await saveScanBoard(body));
      if (method === 'POST' && route === 'guest-message') return respond(200, await guestMessage(body));
      if (method === 'POST' && route === 'message-action') return respond(200, await messageAction(body));
      if (method === 'POST' && route === 'project') return respond(200, await projectAction(body));
      if (route === 'program') return respond(200, await programCall(query, body, signal));
      if (method === 'POST' && QUIZ_FN[route]) return respond(200, await quizCall(route, body, signal));
      return respond(404, { error: 'Not found' });
    } catch (err) {
      if (!err.status) console.error('[wall online]', err);
      return respond(err.status || 500, { error: err.message || 'Something went wrong' });
    }
  }

  window.fetch = function (input, init) {
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var u = new URL(url, location.href);
      var match = u.origin === location.origin && API_RE.exec(u.pathname);
      if (match) {
        var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        return handle(match[1], method, init && init.body, u.searchParams, init && init.signal);
      }
    } catch (e) {}
    return realFetch(input, init);
  };

  // ---------- host sign-in screen ----------------------------------------------

  function pageUrl(set) {
    var u = new URL(location.href);
    u.searchParams.delete('host');
    u.searchParams.delete('signout');
    Object.keys(set || {}).forEach(function (k) { u.searchParams.set(k, set[k]); });
    return u.toString();
  }

  // Where guests start: the home page, with Messages and Quiz.
  function homeUrl() {
    var u = new URL(location.pathname.replace(/[^/]*$/, '') + 'quiz.html', location.origin);
    u.searchParams.set('view', 'home');
    var e = cleanId(params.get('e') || params.get('wall'));
    if (e) u.searchParams.set('e', e);
    return u.toString();
  }

  var CSS = [
    '#wall-signin{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;',
    'padding:20px;background:radial-gradient(circle at 50% 30%,#2a1620,#0d0a10 70%);font-family:Jost,system-ui,sans-serif}',
    '#wall-signin .card{width:100%;max-width:380px;background:#17121a;border:1px solid #3a2b33;border-radius:16px;',
    'padding:28px 26px;color:#f4ece4;box-shadow:0 20px 60px rgba(0,0,0,.5)}',
    '#wall-signin .kicker{font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#d9a77a;margin:0 0 8px}',
    '#wall-signin h1{font-size:26px;font-weight:500;margin:0 0 6px}',
    '#wall-signin p.sub{font-size:14px;color:#b9aaa0;margin:0 0 20px;line-height:1.5}',
    '#wall-signin label{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b9aaa0;margin:12px 0 6px}',
    '#wall-signin input{width:100%;box-sizing:border-box;padding:12px 13px;border-radius:10px;border:1px solid #4a3a42;',
    'background:#0f0c11;color:#f4ece4;font-size:16px;outline:none}',
    '#wall-signin input:focus{border-color:#e0763a}',
    '#wall-signin button{width:100%;margin-top:20px;padding:13px;border:0;border-radius:10px;font-size:15px;font-weight:500;',
    'letter-spacing:.04em;color:#fff;background:linear-gradient(90deg,#e0763a,#c7372f);cursor:pointer}',
    '#wall-signin button[disabled]{opacity:.6;cursor:wait}',
    '#wall-signin .err{min-height:20px;margin:12px 0 0;font-size:14px;color:#ff9b94;line-height:1.4}',
    '#wall-signin .alt{display:block;margin-top:16px;font-size:13px;color:#b9aaa0;text-align:center}',
    '#wall-signin .alt a{color:#e9b48a}',
    '#wall-signin .ways .or{display:flex;align-items:center;gap:12px;margin:18px 0 0;font-size:11px;letter-spacing:.2em;',
    'text-transform:uppercase;color:#8d7f78}',
    '#wall-signin .ways .or:before,#wall-signin .ways .or:after{content:"";flex:1;height:1px;background:#3a2b33}',
    '#wall-signin button.way{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:14px;',
    'color:#1b1620;background:#f4ece4;letter-spacing:.02em}',
    '#wall-signin button.way svg{width:20px;height:20px;flex:none}',
    '#wall-signin button.plain{margin-top:10px;color:#f4ece4;background:none;border:1px solid #4a3a42}',
    '#wall-signin .err.calm{color:#d9c9bd}',
    '#wall-signin .busy input{opacity:.6}',
    '#wall-signin p.sub.how{margin-bottom:10px}',
    '#wall-signin code.cmd{display:block;padding:10px 12px;border-radius:10px;border:1px solid #3a2b33;background:#0f0c11;',
    'color:#f4ece4;font:13px/1.5 ui-monospace,Consolas,monospace;word-break:break-all;user-select:all}',
    '#wall-host-pill{position:fixed;left:12px;bottom:12px;z-index:2147482000;font:12px Jost,system-ui,sans-serif;',
    'color:#f4ece4;background:rgba(20,14,20,.82);border:1px solid #3a2b33;border-radius:999px;padding:6px 12px;',
    'opacity:.55;transition:opacity .2s}',
    '#wall-host-pill:hover{opacity:1}',
    '#wall-host-pill a{color:#e9b48a;margin-left:8px;cursor:pointer;text-decoration:underline}'
  ].join('');

  function addCss() {
    if (document.getElementById('wall-online-css')) return;
    var st = document.createElement('style');
    st.id = 'wall-online-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function say(wrap, text, calm) {
    var err = wrap.querySelector('.err');
    err.textContent = text;
    err.classList.toggle('calm', !!calm);
  }

  function setBusy(wrap, on) {
    wrap.classList.toggle('busy', on);
    Array.prototype.forEach.call(wrap.querySelectorAll('input, button'), function (el) { el.disabled = on; });
  }

  // One button for each other way to sign in that is switched on in Supabase.
  function paintWays(wrap, list) {
    var box = wrap.querySelector('.ways');
    if (!box) return;
    if (!signInWindow()) list = [];
    var want = list.join(',');
    if (box.getAttribute('data-list') === want) return;
    box.setAttribute('data-list', want);
    Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.remove(); });
    list.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'way';
      b.innerHTML = (PROVIDER_ICONS[p] || '') + '<span></span>';
      b.querySelector('span').textContent = 'Sign in with ' + PROVIDER_NAMES[p];
      b.disabled = wrap.classList.contains('busy');
      b.addEventListener('click', function () {
        setBusy(wrap, true);
        say(wrap, 'Opening ' + PROVIDER_NAMES[p] + '...', true);
        startOAuth(p).catch(function (e) {
          setBusy(wrap, false);
          say(wrap, (e && e.message) || 'Sign-in failed');
        });
      });
      box.appendChild(b);
    });
    box.hidden = !list.length;
  }

  function showSignIn(message, busy) {
    whenReady(function () {
      addCss();
      var wrap = document.getElementById('wall-signin');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'wall-signin';
        wrap.innerHTML =
          '<form class="card" novalidate>' +
          '<p class="kicker">Event Wall</p>' +
          '<h1>Host sign in</h1>' +
          '<p class="sub">Sign in to run the wall and the quiz: approve notes, change the look and open the screens.</p>' +
          '<label for="wall-email">Username or email</label>' +
          '<input id="wall-email" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required>' +
          '<label for="wall-pass">Password</label>' +
          '<input id="wall-pass" type="password" autocomplete="current-password" required>' +
          '<button type="submit">Sign in</button>' +
          '<div class="ways" hidden><p class="or">or</p></div>' +
          '<p class="err" role="alert"></p>' +
          '<span class="alt">Not the host? <a class="guest-link">Go to the guest page</a></span>' +
          '</form>';
        document.body.appendChild(wrap);
        wrap.querySelector('.guest-link').href = homeUrl();
        var form = wrap.querySelector('form');
        form.addEventListener('submit', async function (ev) {
          ev.preventDefault();
          if (wrap.classList.contains('busy')) return;
          var btn = form.querySelector('button[type="submit"]');
          var login = form.querySelector('#wall-email').value.trim();
          var pass = form.querySelector('#wall-pass').value;
          if (!login || !pass) {
            say(wrap, 'Enter the username (or email) and the password.');
            return;
          }
          if (login.indexOf('@') < 0 && !/^[a-z0-9._-]{1,40}$/i.test(login)) {
            say(wrap, 'A username has only letters, numbers, dots and dashes.');
            return;
          }
          setBusy(wrap, true);
          btn.textContent = 'Signing in...';
          say(wrap, '');
          try {
            await signIn(login, pass);
            location.replace(pageUrl(onWall ? { host: '1' } : null));
          } catch (e) {
            say(wrap, e.message || 'Sign-in failed');
            setBusy(wrap, false);
            btn.textContent = 'Sign in';
          }
        });
        // Back from GitHub with the browser's Back button: the form must work again.
        window.addEventListener('pageshow', function (ev) {
          if (!ev.persisted) return;
          setBusy(wrap, false);
          say(wrap, '');
        });
        paintWays(wrap, knownProviders());
        askProviders().then(function (list) { paintWays(wrap, list); });
      }
      setBusy(wrap, !!busy);
      say(wrap, message || '', !!busy);
      var first = wrap.querySelector('#wall-email');
      if (first && !first.value && !busy) first.focus();
    });
  }

  function showHostPill() {
    whenReady(function () {
      addCss();
      if (document.getElementById('wall-host-pill')) return;
      var s = loadSession() || {};
      var pill = document.createElement('div');
      pill.id = 'wall-host-pill';
      var who = s.via === 'email' && s.name ? s.name : (s.email || s.name);
      pill.appendChild(document.createTextNode('Host' + (who ? ': ' + who : '')));
      var a = document.createElement('a');
      a.textContent = 'Sign out';
      a.addEventListener('click', function () { signOut(); });
      pill.appendChild(a);
      document.body.appendChild(pill);
    });
  }

  var endedShown = false;
  function sessionEnded(message) {
    if (!hostMode || endedShown) return;
    endedShown = true;
    showSignIn(message);
  }

  var notHostShown = false;
  function notAHost() {
    if (notHostShown) return;
    notHostShown = true;
    whenReady(function () {
      addCss();
      var s = loadSession() || {};
      var old = document.getElementById('wall-signin');
      if (old) old.remove();
      var wrap = document.createElement('div');
      wrap.id = 'wall-signin';
      wrap.innerHTML =
        '<div class="card"><p class="kicker">Event Wall</p><h1>Not a host yet</h1>' +
        '<p class="sub who"></p><p class="sub how"></p><code class="cmd"></code>' +
        '<button type="button" class="again">Check again</button>' +
        '<button type="button" class="plain out">Sign out</button></div>';
      var account = s.name && PROVIDER_NAMES[s.via]
        ? 'The ' + PROVIDER_NAMES[s.via] + ' account ' + s.name
        : s.via === 'email' && s.name ? 'The username ' + s.name
        : (s.email || 'This account');
      wrap.querySelector('.who').textContent = account + ' is signed in, but it is not a host of this wall yet.';
      wrap.querySelector('.how').textContent = 'The owner of the wall makes it one in Supabase, in the SQL Editor, with:';
      wrap.querySelector('.cmd').textContent = 'select public.wall_add_host(\'' + (s.email || 'you@example.com') + '\');';
      wrap.querySelector('.again').addEventListener('click', function () { location.reload(); });
      wrap.querySelector('.out').addEventListener('click', function () { signOut(); });
      document.body.appendChild(wrap);
    });
  }

  // ---------- where to go on load -------------------------------------------------

  if (oauthBack) {
    finishOAuth(oauthBack);
  } else if (hostMode) {
    if (params.has('signout')) {
      clearSession();
      location.replace(pageUrl({ host: '1' }));
    } else if (!loadSession()) {
      // The quiz host page asks for the sign-in; the plain address takes guests to their home page.
      if (params.has('host') || onQuizPage || onStudio) showSignIn('');
      else location.replace(homeUrl());
    } else if (onWall && !params.has('host') && !inRoom) {
      // A signed-in host who opens the plain address gets the guests' Home page too. The
      // event is run from the control room (studio.html); ?host=1 still opens this wall page.
      location.replace(homeUrl());
    } else {
      // The wall page keeps ?host=1 in its address, so a refresh stays on it.
      if (params.has('host') && !onWall) history.replaceState(null, '', pageUrl());
      showHostPill();
    }
  }

  window.WALL_ONLINE_ACTIVE = true;
})();
