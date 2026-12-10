/* Guest sign-in for the event wall and the quiz.
   A guest gives their name once per phone. The phone remembers it, and it is sent
   with their notes and quiz answers. Does nothing on a server without sign-in. */
(function () {
  'use strict';

  var KEY = 'wall_guest_v1';
  var CHECK_EVERY_MS = window.WALL_ONLINE_ACTIVE ? 20000 : 8000;   // the online site is asked less often
  var params = new URLSearchParams(window.location.search);
  var onQuizPage = /\/quiz(\.html)?$/i.test(window.location.pathname);
  var quizView = params.get('view');
  var quizGuest = onQuizPage && quizView !== 'host' && quizView !== 'screen';
  var wallGuest = !onQuizPage && (params.get('guest') === '1' || params.get('view') === 'guest');
  var onHome = quizGuest && quizView === 'home';
  // A link can be kept on one event with ?e=<event id>; the menu passes it along.
  var pinned = String(params.get('e') || params.get('wall') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64);

  // The plain address is the guests' front door: it opens their Home page, with Messages
  // and Quiz. The big screen (?display=led), the message page (?guest=1), ?host=1 and the
  // control room's own Wall settings panel keep the wall page. Online, wall-online.js does this.
  var inRoom = false;
  try { inRoom = !!(window.frameElement && window.frameElement.id === 'embed-frame'); } catch (err) {}
  if (!window.WALL_ONLINE_ACTIVE && !onQuizPage && !wallGuest && !inRoom &&
      !params.has('display') && !params.has('view') && !params.has('host')) {
    window.location.replace(withWall('./quiz.html?view=home'));
    return;
  }

  // ---------- phone size ----------
  // Phones show the guest pages smaller than their natural size: the page is laid out
  // wider than the screen and the browser fits it in. This one number sets how small
  // (1 = natural size). To try another size on a phone, add &scale=0.7 to a guest link.
  var PHONE_SCALE = 0.75;

  function phoneScale() {
    var size = PHONE_SCALE;
    try {
      var trial = parseFloat(params.get('scale') || window.sessionStorage.getItem('wall_phone_scale'));
      if (trial >= 0.5 && trial <= 1) {
        size = trial;
        window.sessionStorage.setItem('wall_phone_scale', String(trial));
      }
    } catch (err) {}
    return size;
  }

  function fitPhone() {
    if (!document.head || Math.min(window.screen.width, window.screen.height) > 600) return;   // tablets and computers keep their size
    var size = phoneScale();
    // An iPhone zooms in on a text box whose letters look small to it; this keeps the page still.
    var still = /iP(hone|od)/.test(window.navigator.userAgent) ? ['maximum-scale=' + size] : [];
    var metas = document.querySelectorAll('meta[name="viewport"]');
    if (!metas.length) {
      var made = document.createElement('meta');
      made.name = 'viewport';
      made.setAttribute('content', 'width=device-width');
      document.head.appendChild(made);
      metas = [made];
    }
    for (var i = 0; i < metas.length; i += 1) {
      var base = metas[i].getAttribute('data-wg-base') || metas[i].getAttribute('content') || 'width=device-width';
      if (!metas[i].getAttribute('data-wg-base')) metas[i].setAttribute('data-wg-base', base);
      var content = base.split(',').map(function (part) { return part.trim(); }).filter(function (part) {
        return part && !/^(initial|maximum|minimum)-scales*=/.test(part);
      }).concat(['initial-scale=' + size], still).join(', ');
      if (metas[i].getAttribute('content') !== content) metas[i].setAttribute('content', content);
    }
    if (!document.getElementById('wg-fit')) {
      var fit = document.createElement('style');
      fit.id = 'wg-fit';
      fit.textContent = 'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}';   // stops Android making long text bigger again
      document.head.appendChild(fit);
    }
  }

  if (wallGuest || quizGuest) {
    fitPhone();
    document.addEventListener('DOMContentLoaded', fitPhone);
    window.addEventListener('load', fitPhone);
    // The wall page writes its own size line a little later; this puts ours back.
    try {
      new MutationObserver(fitPhone).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['content'] });
    } catch (err) {}
  }

  var current = null;   // { id, name, token }
  var access = null;    // last answer from /api/guest-access; null when sign-in is not available
  var overlay = null;
  var banner = null;
  var bannerClosed = false;
  var bannerKind = '';
  var nav = null;
  var navWanted = true;
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICONS = {
    home: SVG + '<path d="M3.5 11.5 12 4.2l8.5 7.3"/><path d="M5.8 10v9.6h12.4V10"/><path d="M10 19.6v-5.2h4v5.2"/></svg>',
    notes: SVG + '<path d="M4 5.2h16v11H10l-4.5 3.6v-3.6H4z"/><path d="M8 9.4h8M8 12.6h5"/></svg>',
    quiz: SVG + '<circle cx="12" cy="12" r="8.6"/><path d="M9.6 9.7a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.3 1-1.3 1.9"/><path d="M12 16.9v.1"/></svg>'
  };

  function read() {
    try {
      var value = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      return value && typeof value.token === 'string' && typeof value.name === 'string' ? value : null;
    } catch (err) {
      return null;
    }
  }

  function remember(guest) {
    current = guest;
    window.WALL_GUEST = guest;
    try {
      if (guest) window.localStorage.setItem(KEY, JSON.stringify(guest));
      else window.localStorage.removeItem(KEY);
    } catch (err) {}
    try { window.dispatchEvent(new CustomEvent('wall-guest', { detail: guest })); } catch (err) {}
  }

  current = read();
  window.WALL_GUEST = current;

  function post(path, body) {
    return window.fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        return { ok: r.ok, status: r.status, data: data };
      });
    });
  }

  // Asks the server whether sign-in is on, whether this phone is still signed in, and if a quiz is live.
  function check() {
    return post('/api/guest-access', { token: current ? current.token : '' }).then(function (res) {
      if (!res.ok || !res.data || res.data.ok !== true) {
        access = null;
        return null;
      }
      access = res.data;
      if (current && !access.guest) remember(null);
      else if (current && access.guest.name !== current.name) {
        remember({ id: access.guest.id, name: access.guest.name, token: current.token });
      }
      return access;
    }).catch(function () {
      return null;
    });
  }

  function addStyles() {
    if (document.getElementById('wg-style')) return;
    var style = document.createElement('style');
    style.id = 'wg-style';
    style.textContent = [
      ".wg-back{position:fixed;inset:0;z-index:2147483000;display:flex;padding:20px;overflow:auto;box-sizing:border-box;background:var(--wg-bg,radial-gradient(900px 600px at 80% 10%,rgba(255,60,0,.16),transparent 60%),#0e0918);font-family:'Jost',system-ui,-apple-system,'Segoe UI',sans-serif;color:#d1cece;-webkit-text-size-adjust:100%}",
      ".wg-card{width:100%;max-width:420px;margin:auto;box-sizing:border-box;background:var(--wg-card,#171020);border:1px solid var(--wg-line,#393247);border-radius:18px;padding:28px 22px 22px;display:flex;flex-direction:column;gap:12px;box-shadow:0 28px 72px rgba(5,2,10,.6)}",
      ".wg-logo{display:block;height:92px;width:auto;max-width:74%;margin:0 auto 14px;object-fit:contain}",
      ".wg-names{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-size:30px;line-height:1.1;color:#f5f3f7;text-align:center}",
      ".wg-title{margin:0;font-size:21px;font-weight:500;line-height:1.2;color:#f5f3f7;text-align:center}",
      ".wg-lead{margin:0 0 4px;font-size:15.5px;line-height:1.45;color:#a9a5ad;text-align:center}",
      ".wg-label{display:flex;flex-direction:column;gap:6px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#a9a5ad}",
      ".wg-label i{font-style:normal;text-transform:none;letter-spacing:0;color:#8f8998}",
      ".wg-input{box-sizing:border-box;width:100%;border:1px solid #ddd2ba;background:#fffdf6;border-radius:10px;padding:13px 14px;font-family:inherit;font-size:17px;color:#3a3226;outline:none}",
      ".wg-input:focus{border-color:var(--wg-focus,#ff5c20);box-shadow:0 0 0 3px var(--wg-ring,rgba(255,92,32,.3))}",
      ".wg-error{min-height:20px;font-size:14.5px;line-height:1.35;color:#ff9b94}",
      ".wg-btn{border:none;border-radius:12px;padding:15px 12px;font-family:inherit;font-size:17px;font-weight:600;letter-spacing:.03em;color:#fff;background:var(--wg-grad,linear-gradient(30deg,#fd8925,#ff0c00));cursor:pointer}",
      ".wg-btn:disabled{opacity:.6;cursor:default}",
      ".wg-btn:focus-visible,.wg-link:focus-visible,.wg-quiz a:focus-visible,.wg-quiz button:focus-visible{outline:2px solid #fff;outline-offset:2px}",
      ".wg-link{border:none;background:none;color:#a9a5ad;font-family:inherit;font-size:15px;padding:8px;cursor:pointer;text-decoration:underline}",
      ".wg-note{margin:0;font-size:13px;line-height:1.4;color:#8f8998;text-align:center}",
      ".wg-quiz{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147482000;display:flex;align-items:center;gap:8px;max-width:520px;margin:0 auto;padding:6px 6px 6px 16px;border-radius:14px;background:var(--wg-grad,linear-gradient(30deg,#fd8925,#ff0c00));box-shadow:0 14px 34px rgba(5,2,10,.55);font-family:'Jost',system-ui,-apple-system,'Segoe UI',sans-serif}",
      ".wg-quiz a{flex:1;color:#fff;text-decoration:none;font-size:16px;font-weight:600;padding:8px 0}",
      ".wg-quiz a span{display:block;font-size:13px;font-weight:400;opacity:.92}",
      ".wg-quiz button{flex:none;width:40px;height:40px;border:none;border-radius:10px;background:rgba(0,0,0,.2);color:#fff;font-size:18px;cursor:pointer}",
      ".wg-nav{position:fixed;left:0;right:0;bottom:0;z-index:2147481000;display:flex;justify-content:center;gap:6px;padding:6px 10px calc(6px + env(safe-area-inset-bottom,0px));box-sizing:border-box;background:var(--wg-nav,rgba(16,11,26,.96));border-top:1px solid var(--wg-line,#393247);font-family:'Jost',system-ui,-apple-system,'Segoe UI',sans-serif}",
      ".wg-nav a{position:relative;flex:1;max-width:160px;min-height:50px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:12px;color:#a9a5ad;text-decoration:none;font-size:12.5px;letter-spacing:.04em;-webkit-tap-highlight-color:transparent}",
      ".wg-nav a svg{width:23px;height:23px}",
      ".wg-nav a.on{color:#fff;background:rgba(255,255,255,.1)}",
      ".wg-nav a:focus-visible{outline:2px solid #fff;outline-offset:-2px}",
      ".wg-nav a i{position:absolute;top:6px;left:calc(50% + 9px);width:9px;height:9px;border-radius:50%;background:#4fd6a0;box-shadow:0 0 0 2px rgba(0,0,0,.45)}",
      "html.wg-has-nav .wg-quiz{bottom:calc(74px + env(safe-area-inset-bottom,0px))}",
      "html.wg-has-nav.wg-on-wall .n8n-guest-entry{bottom:calc(63px + var(--wg-strip,0px) + env(safe-area-inset-bottom,0px)) !important}",
      // On the messages page the menu sits above the note form and below its pop-ups and messages.
      "html.wg-on-wall .wg-nav{z-index:110}",
      "html.wg-on-wall .wg-quiz{z-index:115}"
    ].join('\n');
    document.head.appendChild(style);
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function field(labelText, hint, input) {
    var label = make('label', 'wg-label');
    var caption = make('span', '', labelText + ' ');
    if (hint) caption.appendChild(make('i', '', hint));
    label.appendChild(caption);
    label.appendChild(input);
    return label;
  }

  function closeSignIn() {
    if (!overlay) return;
    overlay.remove();
    overlay = null;
    updateBanner();
  }

  function showSignIn(options) {
    if (overlay || !document.body) return;
    var changing = !!(options && options.change && current);
    addStyles();
    hideBanner();

    overlay = make('div', 'wg-back');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'wg-title');

    var form = make('form', 'wg-card');
    form.noValidate = true;
    var names = access && access.event && access.event.names;
    var brand = window.EVENT_BRAND || {};
    if (brand.logoAnimated || brand.logo) {
      var logo = make('img', 'wg-logo');
      logo.alt = '';
      logo.src = brand.logoAnimated || brand.logo;
      form.appendChild(logo);
    }
    if (names) form.appendChild(make('div', 'wg-names', names));
    var title = make('h1', 'wg-title', changing ? 'Change your name' : 'Welcome! Please sign in');
    title.id = 'wg-title';
    form.appendChild(title);
    form.appendChild(make('p', 'wg-lead', changing
      ? 'This is the name shown with your notes and on the quiz screen.'
      : 'Enter your name to leave a note, add a selfie and play the quiz.'));

    var nameInput = make('input', 'wg-input');
    nameInput.type = 'text';
    nameInput.name = 'name';
    nameInput.maxLength = 40;
    nameInput.autocomplete = 'name';
    nameInput.placeholder = 'First and last name';
    nameInput.value = changing ? current.name : '';
    form.appendChild(field('Your name', '', nameInput));

    var phoneInput = make('input', 'wg-input');
    phoneInput.type = 'tel';
    phoneInput.name = 'phone';
    phoneInput.maxLength = 24;
    phoneInput.autocomplete = 'tel';
    phoneInput.placeholder = 'Phone number';
    form.appendChild(field('Phone', '(optional)', phoneInput));

    var error = make('div', 'wg-error');
    error.setAttribute('role', 'alert');
    form.appendChild(error);

    var label = changing ? 'Save' : 'Continue';
    var button = make('button', 'wg-btn', label);
    button.type = 'submit';
    form.appendChild(button);

    if (changing) {
      var cancel = make('button', 'wg-link', 'Cancel');
      cancel.type = 'button';
      cancel.addEventListener('click', closeSignIn);
      form.appendChild(cancel);
    } else {
      form.appendChild(make('p', 'wg-note', 'Your name is shown with your notes and on the quiz screen. Only the hosts see your phone number.'));
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var name = nameInput.value.replace(/\s+/g, ' ').trim();
      if (name.length < 2) {
        error.textContent = 'Please enter your name';
        nameInput.focus();
        return;
      }
      button.disabled = true;
      button.textContent = 'One moment...';
      error.textContent = '';
      post('/api/guest-register', { name: name, phone: phoneInput.value.trim(), token: current ? current.token : '' })
        .then(function (res) {
          if (!res.ok || !res.data || !res.data.token) {
            var problem = new Error((res.data && res.data.error) || 'Could not sign you in. Please try again');
            problem.fromServer = true;
            throw problem;
          }
          closeSignIn();
          remember({ id: res.data.guest.id, name: res.data.guest.name, token: res.data.token });
        })
        .catch(function (err) {
          button.disabled = false;
          button.textContent = label;
          error.textContent = err && err.fromServer ? err.message : 'No connection. Check your internet and try again';
        });
    });

    overlay.appendChild(form);
    document.body.appendChild(overlay);
    try { nameInput.focus(); } catch (err) {}
  }

  function hideBanner() {
    if (!banner) return;
    banner.remove();
    banner = null;
    document.documentElement.style.setProperty('--wg-strip', '0px');
  }

  // On the wall's guest page: a strip that takes the guest to the quiz while one is running.
  function updateBanner() {
    // 'play' and 'show' belong to the play-any-time quiz; the others to a live quiz.
    var state = access ? access.quiz : '';
    var live = ['lobby', 'ready', 'open', 'reveal', 'scores', 'play', 'show'].indexOf(state) >= 0;
    var kind = state === 'play' ? 'play' : state === 'show' ? 'show' : 'live';
    if (!live) bannerClosed = false;
    if (banner && bannerKind !== kind) hideBanner();
    if (!wallGuest || !live || overlay || bannerClosed || !document.body) {
      hideBanner();
      return;
    }
    if (banner) return;
    addStyles();
    bannerKind = kind;
    banner = make('div', 'wg-quiz');
    var link = make('a', '', kind === 'play' ? 'The quiz is open!' : kind === 'show' ? 'The quiz results are in!' : 'The quiz is on!');
    link.href = withWall('./quiz.html');
    link.appendChild(make('span', '', kind === 'show' ? 'Tap to see how you did' : 'Tap to play on this phone'));
    var close = make('button', '', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', 'Hide the quiz message');
    close.addEventListener('click', function () {
      bannerClosed = true;
      hideBanner();
    });
    banner.appendChild(link);
    banner.appendChild(close);
    document.body.appendChild(banner);
    // Room for the strip, so it never lies over the end of the note form.
    document.documentElement.style.setProperty('--wg-strip', (banner.offsetHeight + 19) + 'px');
  }

  function withWall(url) {
    return pinned ? url + (url.indexOf('?') >= 0 ? '&' : '?') + 'e=' + pinned : url;
  }

  // The guests' menu at the bottom of every guest page: Home, Messages, Quiz.
  function updateNav() {
    var show = (wallGuest || quizGuest) && !!access && navWanted && !!document.body;
    document.documentElement.classList.toggle('wg-has-nav', show);
    document.documentElement.classList.toggle('wg-on-wall', show && wallGuest);
    if (!show) {
      if (nav) nav.remove();
      nav = null;
      return;
    }
    if (!nav) {
      addStyles();
      nav = make('nav', 'wg-nav');
      nav.setAttribute('aria-label', 'Guest menu');
      [
        ['home', 'Home', './quiz.html?view=home', onHome],
        ['notes', 'Messages', './?guest=1&channel=type&code=menu', wallGuest],
        ['quiz', 'Quiz', './quiz.html', quizGuest && !onHome]
      ].forEach(function (item) {
        var a = make('a', item[3] ? 'on' : '');
        a.href = withWall(item[2]);
        a.setAttribute('data-k', item[0]);
        if (item[3]) a.setAttribute('aria-current', 'page');
        a.innerHTML = ICONS[item[0]];
        a.appendChild(make('span', '', item[1]));
        nav.appendChild(a);
      });
      document.body.appendChild(nav);
    }
    // A green dot on Quiz while the quiz can be played or its results are on show.
    var live = ['lobby', 'ready', 'open', 'play', 'show'].indexOf(access.quiz) >= 0;
    var quizLink = nav.querySelector('[data-k="quiz"]');
    var dot = quizLink.querySelector('i');
    if (live && !dot) quizLink.appendChild(make('i'));
    if (!live && dot) dot.remove();
    quizLink.setAttribute('aria-label', live ? 'Quiz, open now' : 'Quiz');
  }

  function afterCheck() {
    if (!access) {
      hideBanner();
      updateNav();
      return;
    }
    var mustSignIn = quizGuest || (wallGuest && access.registration);
    if (mustSignIn && !current) showSignIn();
    updateBanner();
    updateNav();
  }

  function whenReady(fn) {
    if (document.body) fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  window.WallGuest = {
    get: function () { return current; },
    isOpen: function () { return !!overlay; },
    // Shows the sign-in form if this phone is not signed in (or the server no longer knows it).
    require: function () {
      if (overlay) return;
      check().then(function () {
        if (!current) whenReady(function () { showSignIn(); });
      });
    },
    change: function () { showSignIn({ change: true }); },
    icons: ICONS,
    // The quiz page hides the menu while a question is on the phone, and passes on where the quiz is.
    nav: function (show, quizState) {
      navWanted = show !== false;
      if (access && typeof quizState === 'string') access.quiz = quizState;
      updateNav();
    }
  };

  if (wallGuest || quizGuest) {
    check().then(function () { whenReady(afterCheck); });
    if (wallGuest) {
      window.setInterval(function () {
        if (!document.hidden && access) check().then(afterCheck);
      }, CHECK_EVERY_MS);
    }
  }
})();
