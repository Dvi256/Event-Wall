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
  var root = document.documentElement;
  var android = /Android/i.test(window.navigator.userAgent);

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
    if (!document.head) return;
    var small = Math.min(window.screen.width, window.screen.height) <= 600;
    if (!small && !android) return;  // computers keep their size
    var size = small ? phoneScale() : 1;
    root.style.setProperty('--wg-scale', String(size));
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
        return part && !/^(?:(?:initial|maximum|minimum)-scale|interactive-widget|viewport-fit)\s*=/i.test(part);
      }).concat(['initial-scale=' + size, 'viewport-fit=cover', 'interactive-widget=resizes-content'], still).join(', ');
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
    root.classList.add('wg-guest');
    if (android) root.classList.add('wg-android');
    addStyles();
    fitPhone();
    document.addEventListener('DOMContentLoaded', fitPhone);
    window.addEventListener('load', fitPhone);
    // The wall page writes its own size line a little later; this puts ours back.
    try {
      new MutationObserver(fitPhone).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['content'] });
    } catch (err) {}
    // Safari and some Android webviews resize only the visible part when typing.
    // Ignore pinch zoom and browser toolbar movement.
    if (window.visualViewport && (android || navigator.maxTouchPoints > 0)) {
      var visual = window.visualViewport;
      function keyboardInset() {
        var scale = parseFloat(root.style.getPropertyValue('--wg-scale')) || 1;
        var covered = window.innerHeight - visual.height - visual.offsetTop;
        var typing = document.activeElement && document.activeElement.matches('input,textarea,[contenteditable="true"]');
        var open = typing && Math.abs(visual.scale - scale) < 0.05 && covered * scale > 100;
        root.style.setProperty('--wg-keyboard', (open ? Math.ceil(covered) : 0) + 'px');
      }
      visual.addEventListener('resize', keyboardInset);
      visual.addEventListener('scroll', keyboardInset);
      document.addEventListener('focusin', keyboardInset);
      document.addEventListener('focusout', keyboardInset);
    }
  }

  var current = null;   // { id, name, token }
  var access = null;    // last answer from /api/guest-access; null when sign-in is not available
  var overlay = null;
  var banner = null;
  var bannerClosed = false;
  var writing = false;      // a note has been started: nothing may lie over its Send key
  var bannerKind = '';
  var nav = null;
  var navWanted = true;
  var sizes = window.ResizeObserver ? new ResizeObserver(measureBars) : null;
  function measureBars() {
    root.style.setProperty('--wg-menu', (nav ? nav.offsetHeight : 0) + 'px');
    root.style.setProperty('--wg-strip', (banner ? banner.offsetHeight + 19 : 0) + 'px');
  }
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
      // A three-button bar can cover the page even when Android reports a zero inset.
      // Reserve 56 screen pixels, accounting for the guest page's initial zoom.
      "html.wg-android{--wg-android-bottom:calc(56px / var(--wg-scale,1))}",
      // Device insets are measured before the page is scaled. The keyboard
      // measurement from visualViewport is already in layout coordinates.
      "html.wg-guest{",
      "  --wg-device-top:env(safe-area-inset-top,0px);",
      "  --wg-device-right:env(safe-area-inset-right,0px);",
      "  --wg-device-bottom:env(safe-area-inset-bottom,0px);",
      "  --wg-device-left:env(safe-area-inset-left,0px);",
      "  --wg-safe-top:calc(var(--wg-device-top) / var(--wg-scale,1));",
      "  --wg-safe-right:calc(var(--wg-device-right) / var(--wg-scale,1));",
      "  --wg-safe-bottom:max(calc(var(--wg-device-bottom) / var(--wg-scale,1)),var(--wg-android-bottom,0px),var(--wg-keyboard,0px));",
      "  --wg-safe-left:calc(var(--wg-device-left) / var(--wg-scale,1));",
      "  --wg-nav-height:calc(var(--wg-safe-bottom) + var(--wg-menu,0px));",
      "  scroll-padding-bottom:var(--wg-nav-height);",
      "}",
      ".wg-back{position:fixed;inset:0;z-index:2147483000;display:flex;padding:20px;overflow:auto;box-sizing:border-box;background:var(--wg-bg,radial-gradient(900px 600px at 80% 10%,rgba(255,60,0,.16),transparent 60%),#0e0918);font-family:'Proxima Nova','Segoe UI','Jost',system-ui,-apple-system,'Segoe UI',sans-serif;color:#d1cece;-webkit-text-size-adjust:100%}",
      ".wg-back{padding:calc(20px + var(--wg-safe-top)) calc(20px + var(--wg-safe-right)) calc(20px + var(--wg-safe-bottom)) calc(20px + var(--wg-safe-left))}",
      ".wg-card{width:100%;max-width:420px;margin:auto;box-sizing:border-box;background:var(--wg-card,#171020);border:1px solid var(--wg-line,#393247);border-radius:18px;padding:28px 22px 22px;display:flex;flex-direction:column;gap:12px;box-shadow:0 28px 72px rgba(5,2,10,.6)}",
      ".wg-logo{display:block;height:92px;width:auto;max-width:74%;margin:0 auto 14px;object-fit:contain}",
      ".wg-names{font-family:'Proxima Nova','Segoe UI','Jost',sans-serif;font-weight:700;font-size:26px;line-height:1.1;color:#f5f3f7;text-align:center}",
      ".wg-title{margin:0;font-size:21px;font-weight:500;line-height:1.2;color:#f5f3f7;text-align:center}",
      ".wg-lead{margin:0 0 4px;font-size:15.5px;line-height:1.45;color:#a9a5ad;text-align:center}",
      ".wg-label{display:flex;flex-direction:column;gap:6px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#a9a5ad}",
      ".wg-label i{font-style:normal;text-transform:none;letter-spacing:0;color:#8f8998}",
      ".wg-input{box-sizing:border-box;width:100%;border:1px solid #ddd2ba;background:#fffdf6;border-radius:10px;padding:13px 14px;font-family:inherit;font-size:17px;color:#3a3226;outline:none}",
      ".wg-input:focus{border-color:var(--wg-focus,#ff5c20);box-shadow:0 0 0 3px var(--wg-ring,rgba(255,92,32,.3))}",
      ".wg-fill{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;box-sizing:border-box;margin-top:-4px;padding:11px 14px;border:1px solid var(--wg-focus,#ff5c20);border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-family:inherit;font-size:17px;font-weight:600;text-align:left;cursor:pointer}",
      ".wg-fill[hidden]{display:none}",
      ".wg-fill span{flex:none;font-size:13px;font-weight:400;color:#a9a5ad}",
      ".wg-error{min-height:20px;font-size:14.5px;line-height:1.35;color:#ff9b94}",
      ".wg-btn{border:none;border-radius:12px;padding:15px 12px;font-family:inherit;font-size:17px;font-weight:600;letter-spacing:.03em;color:#fff;background:var(--wg-grad,linear-gradient(30deg,#fd8925,#ff0c00));cursor:pointer}",
      ".wg-btn:disabled{opacity:.6;cursor:default}",
      ".wg-btn:focus-visible,.wg-link:focus-visible,.wg-quiz a:focus-visible,.wg-quiz button:focus-visible{outline:2px solid #fff;outline-offset:2px}",
      ".wg-link{border:none;border-radius:8px;background:#ffffff12;color:#dedce6;font-family:inherit;font-size:15px;padding:8px 12px;cursor:pointer}",
      ".wg-link:hover{background:#ffffff21}",
      ".wg-note{margin:0;font-size:13px;line-height:1.4;color:#8f8998;text-align:center}",
      ".wg-quiz{position:fixed;left:calc(12px + var(--wg-safe-left));right:calc(12px + var(--wg-safe-right));bottom:calc(11px + var(--wg-nav-height));z-index:2147482000;display:flex;align-items:center;gap:8px;max-width:520px;margin:0 auto;padding:6px 6px 6px 16px;border-radius:14px;background:var(--wg-grad,linear-gradient(30deg,#fd8925,#ff0c00));box-shadow:0 14px 34px rgba(5,2,10,.55);font-family:'Proxima Nova','Segoe UI','Jost',system-ui,-apple-system,'Segoe UI',sans-serif}",
      ".wg-quiz a{flex:1;color:#fff;text-decoration:none;font-size:16px;font-weight:600;padding:8px 0}",
      ".wg-quiz a span{display:block;font-size:13px;font-weight:400;opacity:.92}",
      ".wg-quiz button{flex:none;width:40px;height:40px;border:none;border-radius:10px;background:rgba(0,0,0,.2);color:#fff;font-size:18px;cursor:pointer}",
      ".wg-nav{position:fixed;left:0;right:0;bottom:var(--wg-safe-bottom);z-index:2147481000;display:flex;justify-content:center;gap:6px;padding:6px calc(10px + var(--wg-safe-right)) 6px calc(10px + var(--wg-safe-left));box-sizing:border-box;background:var(--wg-nav,rgba(16,11,26,.96));border-top:1px solid var(--wg-line,#393247);font-family:'Proxima Nova','Segoe UI','Jost',system-ui,-apple-system,'Segoe UI',sans-serif}",
      ".wg-nav::after{content:'';position:absolute;top:100%;left:0;right:0;height:var(--wg-safe-bottom);background:inherit;pointer-events:none}",
      ".wg-nav a{position:relative;flex:1;max-width:160px;min-height:50px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:12px;color:#a9a5ad;text-decoration:none;font-size:12.5px;letter-spacing:.04em;-webkit-tap-highlight-color:transparent}",
      ".wg-nav a svg{width:23px;height:23px}",
      ".wg-nav a.on{color:#fff;background:rgba(255,255,255,.1)}",
      ".wg-nav a:focus-visible{outline:2px solid #fff;outline-offset:-2px}",
      ".wg-nav a i{position:absolute;top:6px;left:calc(50% + 9px);width:9px;height:9px;border-radius:50%;background:#4fd6a0;box-shadow:0 0 0 2px rgba(0,0,0,.45)}",
      // The big screen is behind the guest's page. It showed faintly under the menu, and kept the phone busy.
      "html.wg-guest .n8n-stage{display:none}",
      "html.wg-guest .n8n-guest-entry{top:var(--wg-safe-top) !important;bottom:calc(var(--wg-nav-height) + var(--wg-strip,0px)) !important;padding-left:var(--wg-safe-left);padding-right:var(--wg-safe-right);scroll-padding-block:12px}",
      // On the messages page the menu sits above the note form and below its pop-ups and messages.
      "html.wg-on-wall .wg-nav{z-index:110}",
      "html.wg-on-wall .wg-quiz{z-index:115}",
      // Photo dialogs live inside the wall's fixed stacking context, below these siblings.
      "html.wg-guest:has(.n8n-photo-prompt,.n8n-photo-editor-backdrop,.n8n-selfie-camera) :is(.wg-nav,.wg-quiz){visibility:hidden;pointer-events:none}"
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

  // This phone's own number, so a full room behind one address is not counted as one phone.
  function device() {
    var id = '';
    try {
      id = window.localStorage.getItem('wall_device_v1') || '';
      if (!id) {
        id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        window.localStorage.setItem('wall_device_v1', id);
      }
    } catch (err) {}
    return id;
  }

  // Finishes a name while it is typed: a button under the field with the whole name.
  function finishName(input, button) {
    var timer = 0;
    var asked = '';
    function hide() { button.hidden = true; }
    input.addEventListener('input', function () {
      window.clearTimeout(timer);
      hide();
      var text = input.value.replace(/\s+/g, ' ').replace(/^ /, '');
      if (!access || !access.names || !/^\S{2,}.* \S{2,}$/.test(text)) return;
      timer = window.setTimeout(function () {
        asked = text;
        post('/api/guest-name', { text: text, device: device() }).then(function (res) {
          var name = res.ok && res.data && res.data.name;
          if (!name || asked !== text || input.value.replace(/\s+/g, ' ').replace(/^ /, '') !== text) return;
          button.textContent = name;
          button.appendChild(make('span', '', 'Tap to fill in'));
          button.setAttribute('data-name', name);
          button.hidden = false;
        }).catch(function () {});
      }, 260);
    });
    button.addEventListener('click', function () {
      input.value = button.getAttribute('data-name') || input.value;
      hide();
      try { input.focus(); } catch (err) {}
    });
    hide();
  }

  // For the quiz: whose invitation did this guest come with? Messages are open to everyone, so it can be skipped.
  function showCard(after) {
    if (!current || !document.body) return;
    closeSignIn();
    addStyles();
    hideBanner();
    overlay = make('div', 'wg-back');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'wg-title');
    var form = make('form', 'wg-card');
    form.noValidate = true;
    var title = make('h1', 'wg-title', 'Will you play the quiz too?');
    title.id = 'wg-title';
    form.appendChild(title);
    form.appendChild(make('p', 'wg-lead', 'The quiz is for our invited guests and everyone they brought along. Type the name written on the invitation card.'));
    var input = make('input', 'wg-input');
    input.type = 'text';
    input.name = 'card';
    input.maxLength = 80;
    input.autocomplete = 'off';
    input.placeholder = 'First and last name on the card';
    form.appendChild(field('Name on the card', '', input));
    var error = make('div', 'wg-error');
    error.setAttribute('role', 'alert');
    form.appendChild(error);
    var button = make('button', 'wg-btn', 'Continue');
    button.type = 'submit';
    form.appendChild(button);
    var skip = make('button', 'wg-link', after === 'signin' ? 'Skip, I will just send messages' : 'Not now');
    skip.type = 'button';
    skip.addEventListener('click', closeSignIn);
    form.appendChild(skip);
    form.appendChild(make('p', 'wg-note', 'Messages and selfies are open to everyone.'));
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var card = input.value.replace(/\s+/g, ' ').trim();
      if (card.length < 2) {
        error.textContent = 'Please type the name on the card';
        input.focus();
        return;
      }
      button.disabled = true;
      button.textContent = 'One moment...';
      error.textContent = '';
      post('/api/guest-invite', { token: current ? current.token : '', card: card }).then(function (res) {
        if (res.ok && res.data && res.data.play) {
          closeSignIn();
          remember(current);
          return;
        }
        button.disabled = false;
        button.textContent = 'Try again';
        error.textContent = 'We could not confirm that name. Check the spelling on the card, or ask one of the ushers to let you in.';
      }).catch(function () {
        button.disabled = false;
        button.textContent = 'Continue';
        error.textContent = 'No connection. Check your internet and try again';
      });
    });
    overlay.appendChild(form);
    document.body.appendChild(overlay);
    try { input.focus(); } catch (err) {}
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
    var fill = make('button', 'wg-fill');
    fill.type = 'button';
    form.appendChild(fill);
    finishName(nameInput, fill);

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
          if (res.data.play === false && !changing) showCard('signin');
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
    if (sizes) sizes.unobserve(banner);
    banner.remove();
    banner = null;
    measureBars();
  }

  // On the wall's guest page: a strip that takes the guest to the quiz while one is running.
  function updateBanner() {
    // 'play' and 'show' belong to the play-any-time quiz; the others to a live quiz.
    var state = access ? access.quiz : '';
    var live = ['lobby', 'ready', 'open', 'reveal', 'scores', 'play', 'show'].indexOf(state) >= 0;
    var kind = state === 'play' ? 'play' : state === 'show' ? 'show' : 'live';
    if (!live) bannerClosed = false;
    if (banner && bannerKind !== kind) hideBanner();
    if (!wallGuest || !live || overlay || bannerClosed || writing || !document.body) {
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
    if (sizes) sizes.observe(banner);
    measureBars();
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
      if (!nav) return;
      if (sizes) sizes.unobserve(nav);
      nav.remove();
      nav = null;
      measureBars();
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
      if (sizes) sizes.observe(nav);
      measureBars();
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
    card: function () { showCard(); },   // the quiz page: which invitation this guest came with
    icons: ICONS,
    // The wall's guest page tells when a note has been started, and when it has been sent or emptied.
    writing: function (on) {
      if (on === writing) return;
      writing = on;
      if (access) updateBanner();
    },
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
