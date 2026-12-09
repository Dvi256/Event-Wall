/* The quiz. One page (quiz.html), three windows:
   ?view=host   set the questions and run the quiz
   ?view=screen the LED / projector display
   (no view)    a guest's phone
   Two ways to play. "open": guests play on their phones any time, and the answers are
   shown later as a results show. "live": everyone answers each question together. */
(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const VIEW = params.get('view') === 'host' ? 'host' : params.get('view') === 'screen' ? 'screen' : 'guest';
  const HOME = VIEW === 'guest' && params.get('view') === 'home';   // the guests' home screen
  const PIN = String(params.get('e') || params.get('wall') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64);
  const LETTERS = ['A', 'B', 'C', 'D'];
  const CLS = ['a', 'b', 'c', 'd'];
  const TIMES = [10, 15, 20, 30, 45, 60];
  const SETTING_IDS = ['set-mode', 'set-title', 'set-win', 'set-names', 'set-reg', 'set-theme'];
  const RING = 2 * Math.PI * 48;   // length of the pie chart's ring, in drawing units
  const FINAL_WAIT_MS = 7000;      // phones wait while the big screen names the winners
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const app = document.getElementById('app');
  const root = document.documentElement;
  document.body.className = 'v-' + VIEW;
  document.title = VIEW === 'host' ? 'Quiz host' : VIEW === 'screen' ? 'Quiz screen' : HOME ? 'Welcome' : 'Quiz';

  let S = null;              // the latest quiz state from the server
  let offset = 0;            // server clock minus this device's clock
  let bestRtt = Infinity;
  let baseUrl = '';
  let shownKey = '';
  const partKeys = {};
  let pollTimer = 0;
  let polling = false;
  let pollAgain = false;
  let failures = 0;
  let lastPhase = '';
  let autoPolled = 0;        // results show: the automatic step this window already asked about
  let picked = null;         // guest: { qid, choice } while the answer is on its way
  let answerError = '';
  let busy = false;          // guest: opening the next question
  let playError = '';
  let draft = null;          // host: the questions being edited (four answer boxes each)
  let draftVersion = 0;
  let saveTimer = 0;
  let saveChain = Promise.resolve();
  let saveNote = '';
  let armed = '';            // host: the button that is waiting for a second press
  let armedTimer = 0;
  let actionError = '';

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  // The event's logo (brand.js), for the page headers.
  const BRAND = window.EVENT_BRAND || {};
  const logoImg = cls => BRAND.logo ? `<img class="${cls}" src="${esc(BRAND.logo)}" alt="">` : "";
  const secs = ms => (ms / 1000).toFixed(2) + ' s';
  const num = value => Number(value || 0).toLocaleString('en-US');
  const now = () => Date.now() + offset;
  const token = () => (window.WALL_GUEST && window.WALL_GUEST.token) || '';
  const plural = (n, one, many) => (n === 1 ? one : many);
  const qLabel = () => `Question ${S.index + 1} of ${S.total}`;
  const sizeOf = text => (text.length > 150 ? ' xl' : text.length > 90 ? ' lg' : '');
  const withWall = url => (PIN ? url + (url.includes('?') ? '&' : '?') + 'e=' + PIN : url);   // keeps a link on one event
  const guestUrl = () => withWall((baseUrl || window.location.origin) + window.location.pathname);
  const homeUrl = () => withWall((baseUrl || window.location.origin) + window.location.pathname + '?view=home');
  const ICONS = (window.WallGuest && window.WallGuest.icons) || {};
  const qrSrc = data => {
    const blue = root.dataset.theme !== 'classic';
    return 'https://api.qrserver.com/v1/create-qr-code/?size=640x640&qzone=2&color=' + (blue ? '141a45' : '2c261b') + '&bgcolor=' + (blue ? 'ffffff' : 'fdfaf1') + '&data=' + encodeURIComponent(data);
  };

  async function post(path, body) {
    const t0 = Date.now();
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const t1 = Date.now();
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok !== true) {
      const err = new Error(d.error || 'The quiz is not set up on this site yet.');
      err.status = r.status || 500;
      throw err;
    }
    if (typeof d.now === 'number') {
      // Keep the clock estimate from the quickest round trip, and let it refresh slowly.
      const rtt = t1 - t0;
      if (rtt <= bestRtt) {
        bestRtt = rtt;
        offset = d.now - (t0 + t1) / 2;
      } else {
        bestRtt += 3;
      }
    }
    if (d.baseUrl) baseUrl = d.baseUrl;
    return d;
  }

  // Which screen to show. Question timers are set by the server (for everyone in a live
  // quiz, for one guest in a play-any-time quiz); each window switches by its own clock.
  function phase() {
    if (!S) return 'loading';
    if (S.mode === 'open') {
      if (S.status === 'play' && S.question) return now() >= S.closesAt ? 'play-late' : 'play-q';
      if (S.status === 'show' && VIEW === 'guest' && S.show.kind === 'final' && now() < S.show.since + FINAL_WAIT_MS) return 'show-wait';
      return S.status;
    }
    if (!S.question || S.status === 'reveal') return S.status;
    const t = now();
    if (t >= S.closesAt) return 'closing';
    if (S.status === 'open' || t >= S.opensAt) return 'open';
    return 'ready';
  }

  function frame(key, html) {
    if (key === shownKey) return false;
    shownKey = key;
    app.innerHTML = html();
    return true;
  }

  function part(id, key, html) {
    const el = document.getElementById(id);
    if (!el || partKeys[id] === key) return;
    partKeys[id] = key;
    el.innerHTML = html();
  }

  function put(el, html) {
    if (el && el._html !== html) {
      el._html = html;
      el.innerHTML = html;
    }
  }

  const setHtml = (id, html) => put(document.getElementById(id), html);

  function card(kicker, big, lead) {
    return `<div class="card center"><div class="kicker">${esc(kicker)}</div><div class="big">${esc(big)}</div><p class="lead">${esc(lead)}</p></div>`;
  }

  function showMessage(title, text) {
    shownKey = 'message|' + title + '|' + text;
    app.innerHTML = `<div class="phone"><main class="ph-main">${card('Quiz', title, text)}</main></div>`;
  }

  function setOffline(text) {
    let pill = document.getElementById('offline');
    if (!text) {
      if (pill) pill.remove();
      return;
    }
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'offline';
      pill.className = 'offline';
      pill.setAttribute('role', 'status');
      document.body.appendChild(pill);
    }
    pill.textContent = text;
  }

  function setTheme(theme) {
    const value = theme === 'classic' ? 'classic' : 'blue';
    if (root.dataset.theme === value) return;
    root.dataset.theme = value;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = value === 'classic' ? '#0e0918' : '#0b1030';
    try { window.localStorage.setItem('quiz_theme', value); } catch (err) {}
  }

  // ---------- talking to the server ----------
  function apply(d) {
    S = d;
    setTheme(d.theme);
    if (picked && (!d.question || d.question.id !== picked.qid || (d.me && d.me.choice != null))) picked = null;
    if (!d.question) answerError = '';
    if (d.status !== 'play') playError = '';
    if (VIEW === 'guest' && d.me === null && window.WallGuest && !window.WallGuest.isOpen()) window.WallGuest.require();
    lastPhase = phase();
    render();
  }

  // Phones ask rarely in a play-any-time quiz: the guest's own taps bring fresh news anyway.
  // The online site is asked less often still, so hundreds of phones stay within the free plan.
  function pollDelay() {
    const p = phase();
    const open = !!S && S.mode === 'open';
    const online = !!S && S.online === true;
    const busyLive = p !== 'idle' && p !== 'ended' && p !== 'loading';
    if (VIEW === 'guest') {
      if (document.hidden) return online ? 30000 : 15000;
      if (HOME) return online ? 20000 : 10000;
      if (!open) return busyLive ? 1200 : 3000;
      if (p === 'play-late') return 1200;
      if (p === 'show' || p === 'show-wait') return online ? 5000 : 3500;
      if (online) return p === 'idle' ? 12000 : 20000;
      return p === 'idle' ? 5000 : 8000;
    }
    if (document.hidden) return online ? 8000 : 4000;
    if (!open) return busyLive ? 900 : 2000;
    if (online) return p === 'show' ? 1000 : p === 'idle' ? 3000 : 5000;
    return p === 'show' ? 1000 : p === 'idle' ? 2000 : 2500;
  }

  async function poll() {
    if (polling) {
      pollAgain = true;
      return;
    }
    polling = true;
    clearTimeout(pollTimer);
    let stop = false;
    try {
      apply(await post('/api/quiz/state', { role: VIEW, token: token() }));
      failures = 0;
      setOffline('');
    } catch (err) {
      failures += 1;
      if (err.status === 403) {
        stop = true;
        showMessage('Host only', err.message);
      } else if (!S) {
        showMessage('The quiz is not available', err.status ? err.message : 'No connection. Check your internet and try again.');
      } else if (failures >= 2) {
        setOffline('Connection lost. Trying again...');
      }
    }
    polling = false;
    if (stop) return;
    if (pollAgain) {
      pollAgain = false;
      poll();
      return;
    }
    pollTimer = setTimeout(poll, pollDelay());
  }

  // ---------- clocks ----------
  function tick(p) {
    if (!S || !S.question) return;
    const t = now();
    if (p === 'ready') {
      const el = document.getElementById('count');
      if (!el) return;
      const n = Math.max(1, Math.ceil((S.opensAt - t) / 1000));
      el.style.visibility = n > 3 ? 'hidden' : 'visible';
      if (el.textContent !== String(n)) {
        el.textContent = n;
        el.classList.remove('tick');
        void el.offsetWidth;
        el.classList.add('tick');
      }
    } else if (p === 'open' || p === 'closing' || p === 'play-q' || p === 'play-late') {
      const left = Math.max(0, S.closesAt - t);
      const total = Math.max(1, S.closesAt - S.opensAt);
      const clock = document.getElementById('clock');
      if (clock) {
        const n = String(Math.ceil(left / 1000));
        if (clock.textContent !== n) clock.textContent = n;
        clock.classList.toggle('low', left <= 5000);
      }
      const fill = document.getElementById('fill');
      if (fill) fill.style.transform = 'scaleX(' + Math.min(1, left / total).toFixed(4) + ')';
    }
  }

  function render() {
    if (!S) return;
    const p = phase();
    if (VIEW === 'screen') renderScreen(p);
    else if (VIEW === 'host') renderHost(p);
    else renderGuest(p);
    tick(p);
  }

  // ---------- big screen ----------
  function optionTiles(revealed) {
    const q = S.question;
    const most = revealed ? Math.max(1, Math.max.apply(null, S.counts)) : 1;
    return q.options.map((text, i) => {
      if (!revealed) return `<div class="opt ${CLS[i]}"><b>${LETTERS[i]}</b><span>${esc(text)}</span></div>`;
      const right = i === S.correct;
      return `<div class="opt ${CLS[i]} ${right ? 'correct' : 'dim'}"><b>${right ? '&#10003;' : LETTERS[i]}</b><span>${esc(text)}</span><em>${num(S.counts[i])}</em><i style="width:${Math.round(S.counts[i] / most * 100)}%"></i></div>`;
    }).join('');
  }

  function qrBox(url) {
    return `<div class="qr"><img alt="QR code to join the quiz" src="${esc(qrSrc(url))}"><div>${esc(url.replace(/^https?:\/\//, ''))}</div></div>`;
  }

  function tiles(items, cls) {
    return `<div class="tiles${cls ? ' ' + cls : ''}">${items.map(item => `<div class="tile"><b id="${item[0]}"></b><span>${item[1]}</span></div>`).join('')}</div>`;
  }

  // Counts up to a number. The number is written first, so it is right even if timers stall.
  function countUp(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = num(value);
    if (reduced || value < 2) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - started) / 1400);
      el.textContent = num(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t >= 1) clearInterval(timer);
    }, 40);
  }

  function renderScreen(p) {
    const who = S.event.names;
    const open = S.mode === 'open';
    const base = [who, S.title, root.dataset.theme].join('|');
    const head = `<header class="sc-head"><div class="sc-brand">${logoImg("sc-logo")}<span class="serif">${esc(who)}</span><small>${esc(S.title)}</small></div><span class="chip" id="players"></span></header>`;
    const page = body => `<div class="screen">${head}<main class="sc-main">${body}</main></div>`;
    let chip = `<strong>${num(S.players)}</strong> ${plural(S.players, 'guest', 'guests')} signed in`;
    if (p === 'idle' || p === 'lobby') {
      const url = guestUrl();
      frame(['lobby', p, url, open, base].join('|'), () => page(`<div class="lobby">
        <div>
          <div class="kicker">${p === 'lobby' ? 'Starting in a moment' : 'Coming up'}</div>
          <h1>Scan to join the quiz</h1>
          <ol class="steps">
            <li><b>1</b>Scan the code with your phone camera</li>
            <li><b>2</b>Sign in with your name</li>
            <li><b>3</b>${open ? 'Play on your phone when the quiz opens. Top scores win a prize' : 'Answer fast. The first correct answers win a prize'}</li>
          </ol>
          <div class="names" id="names"></div>
        </div>
        ${qrBox(url)}
      </div>`));
      setHtml('names', (S.names || []).slice().reverse().map(name => `<span>${esc(name)}</span>`).join(''));
    } else if (open) {
      chip = screenOpen(p, page, base) || chip;
    } else if (p === 'ready') {
      frame(['ready', S.index, base].join('|'), () => page(`<div class="ready"><div class="kicker">${qLabel()}</div><div class="num" id="count">3</div><p>Get ready...</p></div>`));
    } else if (p === 'open' || p === 'closing') {
      const q = S.question;
      frame(['open', S.index, q.id, base].join('|'), () => page(`<div class="q">
        <div class="q-top"><div class="kicker">${qLabel()}</div><div class="clock" id="clock"></div></div>
        <div class="bar"><i id="fill"></i></div>
        <h2 class="q-text${sizeOf(q.text)}">${esc(q.text)}</h2>
        <div class="opts">${optionTiles(false)}</div>
        <div class="q-foot" id="answered"></div>
      </div>`));
      setHtml('answered', p === 'closing' ? "Time's up!" : `${num(S.answered)} ${plural(S.answered, 'answer', 'answers')} in`);
    } else if (p === 'reveal') {
      const q = S.question;
      const winners = S.winners || [];
      frame(['reveal', S.index, S.answered, S.correctCount, winners.map(w => w.name).join(','), base].join('|'), () => page(`<div class="rv">
        <div>
          <div class="kicker">${qLabel()} &middot; the answer</div>
          <h2 class="q-text${sizeOf(q.text)}">${esc(q.text)}</h2>
          <div class="opts">${optionTiles(true)}</div>
          <div class="q-foot">${num(S.correctCount)} of ${num(S.answered)} ${plural(S.answered, 'answer', 'answers')} correct</div>
        </div>
        <aside class="side">
          <h3>Fastest correct answers</h3>
          <p>${winners.length ? `The first ${S.prizes === 1 ? 'one wins' : S.prizes + ' win'} a prize` : ''}</p>
          ${winners.length
            ? `<ol class="rank">${winners.map((w, i) => `<li class="prize" style="animation-delay:${(i * .25).toFixed(2)}s"><b>${i + 1}</b><span>${esc(w.name)}</span><em>${secs(w.ms)}</em></li>`).join('')}</ol>`
            : '<div class="empty">Nobody got this one right.</div>'}
        </aside>
      </div>`));
    } else if (p === 'scores') {
      const rows = (S.leaderboard || []).slice(0, 8);
      frame(['scores', S.index, rows.map(r => r.name + r.points).join(','), base].join('|'), () => page(`<div class="board">
        <div class="kicker">After question ${S.index + 1} of ${S.total}</div>
        <h2>Leaderboard</h2>
        ${rows.length
          ? `<ol class="rank">${rows.map((r, i) => `<li class="${i < 3 ? 'prize' : ''}" style="animation-delay:${(i * .12).toFixed(2)}s"><b>${i + 1}</b><span>${esc(r.name)}</span><em>${num(r.points)} pts</em></li>`).join('')}</ol>`
          : '<div class="empty">No points yet.</div>'}
      </div>`));
    } else if (p === 'ended') {
      const rows = S.leaderboard || [];
      const spot = (i, cls) => (rows[i] ? `<div class="${cls}"><b>${i + 1}</b><span>${esc(rows[i].name)}</span><em>${num(rows[i].points)} pts</em></div>` : '');
      const rest = rows.slice(3, 8).map((r, i) => `${i + 4}. ${esc(r.name)}`).join(' &nbsp;&middot;&nbsp; ');
      frame(['ended', rows.map(r => r.name + r.points).join(','), base].join('|'), () => page(`<div class="final">
        <div class="kicker">Final results</div>
        <h1>${rows.length ? 'Congratulations!' : 'Thank you for playing!'}</h1>
        <div class="podium">${spot(1, 'p2')}${spot(0, 'p1')}${spot(2, 'p3')}</div>
        ${rest ? `<p class="rest">${rest}</p>` : ''}
      </div>`));
    }
    setHtml('players', chip);
  }

  // The play-any-time quiz on the big screen: the code to scan while it is open, then the
  // results show. Returns the text for the chip in the corner.
  function screenOpen(p, page, base) {
    const played = `<strong>${num(S.playing)}</strong> ${plural(S.playing, 'guest', 'guests')} played`;
    if (p === 'play') {
      const url = guestUrl();
      frame(['play', url, S.total, base].join('|'), () => page(`<div class="lobby">
        <div>
          <div class="kicker">Open now &middot; play any time</div>
          <h1>Scan to play the quiz</h1>
          <ol class="steps">
            <li><b>1</b>Scan the code with your phone camera</li>
            <li><b>2</b>Sign in with your name</li>
            <li><b>3</b>Answer ${S.total} ${plural(S.total, 'question', 'questions')}. Fast correct answers score the most</li>
          </ol>
          ${tiles([['t-playing', 'playing'], ['t-finished', 'finished'], ['t-answers', 'answers in']])}
          <p class="note">The answers and the winners will be shown on this screen later.</p>
        </div>
        ${qrBox(url)}
      </div>`));
      setHtml('t-playing', num(S.playing));
      setHtml('t-finished', num(S.finished));
      setHtml('t-answers', num(S.answers));
      return '';
    }
    if (p === 'closed') {
      frame(['closed', base].join('|'), () => page(`<div class="mid">
        <div class="kicker">The quiz is closed</div>
        <h1>Results coming up</h1>
        ${tiles([['t-playing', 'guests played'], ['t-answers', 'answers']], 'big')}
        <p class="note">The answers and the winners will be shown on this screen.</p>
      </div>`));
      setHtml('t-playing', num(S.playing));
      setHtml('t-answers', num(S.answers));
      return played;
    }
    const kind = S.show.kind;
    if (kind === 'intro') {
      const built = frame(['show-intro', base].join('|'), () => page(`<div class="mid">
        <div class="kicker">${esc(S.title)}</div>
        <h1>The results are in</h1>
        ${tiles([['c-playing', 'guests played'], ['c-answers', 'answers'], ['c-total', plural(S.total, 'question', 'questions')]], 'big')}
        <p class="note">Let's see how the room answered.</p>
      </div>`));
      if (built) {
        countUp('c-playing', S.playing);
        countUp('c-answers', S.answers);
        countUp('c-total', S.total);
      }
    } else if (kind === 'votes' || kind === 'answer') {
      showQuestion(page, base);
    } else if (kind === 'highlights') {
      showHighlights(page, base);
    } else {
      showFinal(page, base);
    }
    return played;
  }

  // One question of the results show. The same picture serves both steps: first how the
  // room answered, then the correct answer is marked on it.
  function showQuestion(page, base) {
    const q = S.question;
    const built = frame(['show-q', S.index, q.id, base].join('|'), () => page(`<div class="rs" id="rs">
      <div class="kicker" id="rs-kicker"></div>
      <h2 class="q-text${sizeOf(q.text)}">${esc(q.text)}</h2>
      <div class="rs-body">
        <div class="donut">
          <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ring" cx="60" cy="60" r="48"/>${q.options.map((text, o) => `<circle class="arc ${CLS[o]}" data-arc="${o}" cx="60" cy="60" r="48" style="stroke-dasharray:0 ${RING.toFixed(2)}"/>`).join('')}</svg>
          ${q.options.map((text, o) => `<b data-tag="${o}" aria-hidden="true">${LETTERS[o]}</b>`).join('')}
          <div class="donut-mid"><b id="rs-mid"></b><span id="rs-mid-label"></span></div>
        </div>
        <div class="rows${q.options.length < 4 ? ' few' : ''}">${q.options.map((text, o) => `<div class="row ${CLS[o]}" data-row="${o}">
          <div class="row-top"><b>${LETTERS[o]}</b><span>${esc(text)}</span><strong>Correct</strong><em data-pct></em></div>
          <div class="track"><i data-bar></i></div>
          <div class="chips" data-chips></div>
        </div>`).join('')}</div>
      </div>
      <div class="rs-foot" id="rs-foot"></div>
    </div>`));
    if (built && !reduced) {
      paintQuestion(false);
      setTimeout(() => paintQuestion(true), 80);   // the bars and the ring grow from nothing
    } else {
      paintQuestion(true);
    }
  }

  function paintQuestion(marks) {
    const box = document.getElementById('rs');
    if (!box || !S || !S.show || !S.question || !S.counts) return;
    const revealed = S.show.kind === 'answer';
    const total = S.answered || 0;
    const gap = S.counts.filter(Boolean).length > 1 ? 1.6 : 0;
    const winners = S.winners || [];
    let start = 0;
    setHtml('rs-kicker', `${qLabel()} &middot; ${revealed ? 'the answer' : 'how the room answered'}`);
    setHtml('rs-mid', revealed ? (total ? Math.round((S.correctCount || 0) / total * 100) : 0) + '%' : num(total));
    setHtml('rs-mid-label', revealed ? 'got it right' : plural(total, 'answer', 'answers'));
    S.counts.forEach((count, o) => {
      const row = box.querySelector(`[data-row="${o}"]`);
      const arc = box.querySelector(`[data-arc="${o}"]`);
      const tag = box.querySelector(`[data-tag="${o}"]`);
      if (!row || !arc || !tag) return;
      const share = total ? count / total : 0;
      const right = revealed && o === S.correct;
      const names = S.voters && S.voters[o];
      row.classList.toggle('correct', right);
      row.classList.toggle('dim', revealed && !right);
      arc.classList.toggle('dim', revealed && !right);
      tag.classList.toggle('dim', revealed && !right);
      put(row.querySelector('[data-pct]'), `${Math.round(share * 100)}%<small>${num(count)}</small>`);
      const chips = row.querySelector('[data-chips]');
      const chipsHtml = names ? names.names.map(name => `<span>${esc(name)}</span>`).join('') + (names.more ? `<span class="more">+${num(names.more)} more</span>` : '') : '';
      if (chips._html !== chipsHtml) {
        put(chips, chipsHtml);
        fitChips(chips, names ? names.more : 0);
      }
      if (marks) {
        const middle = (start + share / 2) * 2 * Math.PI;
        row.querySelector('[data-bar]').style.width = (share * 100).toFixed(1) + '%';
        arc.style.strokeDasharray = `${Math.max(0, share * RING - gap).toFixed(2)} ${RING.toFixed(2)}`;
        arc.style.strokeDashoffset = (-start * RING).toFixed(2);
        tag.style.left = (50 + 40 * Math.sin(middle)).toFixed(2) + '%';
        tag.style.top = (50 - 40 * Math.cos(middle)).toFixed(2) + '%';
        tag.classList.toggle('on', share >= 0.07);
      }
      start += share;
    });
    setHtml('rs-foot', revealed
      ? (winners.length
        ? `<span>Fastest correct</span>${winners.map((w, i) => `<span class="fast"><b>${i + 1}</b>${esc(w.name)}<em>${secs(w.ms)}</em></span>`).join('')}`
        : '<span>Nobody got this one right.</span>')
      : `<span>${S.voters ? 'The quickest answers are named first. ' : ''}Which one is right?</span>`);
  }

  // Keeps the names to the lines there is room for, and says how many are not shown.
  function fitChips(el, more) {
    let hidden = more;
    let tag = el.querySelector('.more');
    while (el.scrollHeight > el.clientHeight + 1) {
      const last = tag ? tag.previousElementSibling : el.lastElementChild;
      if (!last) break;
      last.remove();
      hidden += 1;
      if (!tag) {
        tag = document.createElement('span');
        tag.className = 'more';
        el.appendChild(tag);
      }
      tag.textContent = `+${num(hidden)} more`;
    }
  }

  function showHighlights(page, base) {
    const h = S.highlights;
    if (!h) return;
    const tight = h.perQuestion.length > 12;
    const fact = (label, big, small) => `<div class="fact"><small>${esc(label)}</small><b>${esc(big)}</b><span>${esc(small)}</span></div>`;
    const built = frame(['show-hl', JSON.stringify(h), base].join('|'), () => page(`<div class="hl">
      <div class="kicker">Highlights</div>
      <h2>How the room did</h2>
      <div class="hl-body">
        <div>
          <div class="cols${tight ? ' tight' : ''}">${h.perQuestion.map((row, i) => `<div class="col"><div class="col-bar"><em>${row.pct}%</em><i data-h="${row.pct}"></i></div><b>${tight ? i + 1 : 'Q' + (i + 1)}</b></div>`).join('')}</div>
          <p class="note">Share of correct answers for each question</p>
        </div>
        <div class="facts">
          ${h.fastest ? fact('Fastest finger', h.fastest.name, `${secs(h.fastest.ms)} on question ${h.fastest.index + 1}`) : ''}
          ${h.toughest ? fact('Toughest question', `Question ${h.toughest.index + 1}`, `${h.toughest.pct}% got it right`) : ''}
          ${h.perfect
            ? fact('Full marks', `${num(h.perfect)} ${plural(h.perfect, 'guest', 'guests')}`, 'got every question right')
            : fact('Best score', `${h.best} of ${S.total} correct`, 'nobody got full marks')}
        </div>
      </div>
    </div>`));
    const grow = () => document.querySelectorAll('.col-bar i[data-h]').forEach(el => { el.style.height = el.dataset.h + '%'; });
    if (built && !reduced) setTimeout(grow, 80);
    else grow();
  }

  function showFinal(page, base) {
    const rows = S.leaderboard || [];
    const spot = (i, cls) => (rows[i] ? `<div class="${cls} wait" data-spot="${i}"><b>${i + 1}</b><span>${esc(rows[i].name)}</span><em>${num(rows[i].points)} pts</em></div>` : '');
    const rest = rows.slice(3, 10);
    const built = frame(['show-final', rows.map(r => r.name + r.points).join(','), S.prizes, base].join('|'), () => page(`<div class="final">
      <div class="kicker">Final results</div>
      <h1 id="final-title">${rows.length ? 'And the winners are...' : 'Thank you for playing!'}</h1>
      <div class="podium">${spot(1, 'p2')}${spot(0, 'p1')}${spot(2, 'p3')}</div>
      ${rest.length ? `<ol class="rank rest wait" id="final-rest">${rest.map((r, i) => `<li class="${i + 3 < S.prizes ? 'prize' : ''}"><b>${i + 4}</b><span>${esc(r.name)}</span><em>${num(r.points)} pts</em></li>`).join('')}</ol>` : ''}
    </div>`));
    if (built) revealPodium(Math.min(3, rows.length));
  }

  // Names the places one at a time, third place first, then the rest of the list.
  function revealPodium(count) {
    const order = [2, 1, 0].filter(i => i < count);
    const name = i => {
      const el = document.querySelector(`[data-spot="${i}"]`);
      if (el) el.classList.remove('wait');
    };
    const finish = () => {
      const rest = document.getElementById('final-rest');
      const title = document.getElementById('final-title');
      if (rest) rest.classList.remove('wait');
      if (title && count) title.textContent = 'Congratulations!';
      if (count) confetti();
    };
    if (reduced) {
      order.forEach(name);
      finish();
      return;
    }
    order.forEach((i, n) => setTimeout(() => name(i), 900 + n * 2000));
    setTimeout(finish, order.length ? 900 + (order.length - 1) * 2000 + 700 : 0);
  }

  function confetti() {
    if (reduced || document.querySelector('.confetti')) return;
    const box = document.createElement('div');
    const colours = ['var(--a)', 'var(--b)', 'var(--c)', 'var(--d)', 'var(--medal)', '#ffffff'];
    box.className = 'confetti';
    for (let i = 0; i < 90; i += 1) {
      const bit = document.createElement('i');
      bit.style.left = (Math.random() * 100).toFixed(1) + '%';
      bit.style.background = colours[i % colours.length];
      bit.style.animationDuration = (2.8 + Math.random() * 2.4).toFixed(2) + 's';
      bit.style.animationDelay = (Math.random() * 1.6).toFixed(2) + 's';
      bit.style.setProperty('--dx', (Math.random() * 30 - 15).toFixed(1) + 'vw');
      bit.style.setProperty('--rot', Math.round(Math.random() * 900 - 450) + 'deg');
      box.appendChild(bit);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 8000);
  }

  // ---------- guest phone ----------
  function questionHtml(q, chosen, off, note, warn) {
    return `<div class="q-top"><div class="kicker">${qLabel()}</div><div class="clock" id="clock"></div></div>
      <div class="bar"><i id="fill"></i></div>
      <h2 class="q-text${sizeOf(q.text)}">${esc(q.text)}</h2>
      <div class="opts">${q.options.map((text, i) => `<button type="button" class="opt ${CLS[i]}${chosen === i ? ' picked' : off ? ' dim' : ''}" data-choice="${i}"${off ? ' disabled' : ''}><b>${LETTERS[i]}</b><span>${esc(text)}</span></button>`).join('')}</div>
      <p class="lead center${warn ? ' warn' : ''}" role="status">${esc(note)}</p>`;
  }

  function guestLive(p, me, q, first) {
    if (p === 'idle') return { key: p, body: card(S.title, `Hi ${first}!`, 'The quiz has not started yet. Keep this page open and it will start here by itself.') };
    if (p === 'lobby') return { key: p, body: card("You're in", `Get ready, ${first}!`, 'Watch the big screen. The first question is coming.') };
    if (p === 'ready') return { key: 'ready|' + S.index, body: `<div class="card center"><div class="kicker">${qLabel()}</div><div class="num-sm" id="count">3</div><p class="lead">Get ready...</p></div>` };
    if (p === 'open' || p === 'closing') {
      const closed = p === 'closing';
      const chosen = me.choice != null ? me.choice : picked && picked.qid === q.id ? picked.choice : null;
      let note = 'Tap your answer. Your first tap counts.';
      let warn = false;
      if (me.choice != null) note = `Answer locked in after ${secs(me.ms)}. Wait for the result.`;
      else if (chosen != null) note = 'Sending your answer...';
      else if (closed) note = "Time's up!";
      else if (answerError) {
        note = answerError;
        warn = true;
      }
      return { key: ['open', S.index, q.id, chosen, closed, me.choice, note].join('|'), body: questionHtml(q, chosen, chosen != null || closed, note, warn) };
    }
    if (p === 'reveal') {
      const answerLine = `The correct answer was ${LETTERS[S.correct]}: ${q.options[S.correct]}`;
      let top;
      if (me.choice == null) {
        top = `<div class="result">Time's up</div><p class="lead">${esc(answerLine)}</p>`;
      } else if (me.ok) {
        top = `<div class="result good">Correct!</div><p class="lead">+${num(me.pts)} points in ${secs(me.ms)}</p>`;
        if (me.place && me.place <= S.prizes) top += `<div class="prizebox">You were number ${me.place} to answer correctly. You win a prize! Show this screen to the host.</div>`;
        else if (me.place) top += `<p class="lead">You were number ${me.place} to answer correctly.</p>`;
      } else {
        top = `<div class="result bad">Not this time</div><p class="lead">${esc(answerLine)}</p>`;
      }
      const standing = me.rank ? `<p class="lead" style="margin-top:14px">You are number ${me.rank} of ${me.of} with ${num(me.points)} points.</p>` : '';
      return { key: ['reveal', S.index, me.choice, me.ok, me.place, me.rank, me.of, me.points, S.prizes].join('|'), body: `<div class="card center"><div class="kicker">${qLabel()}</div>${top}${standing}</div>` };
    }
    if (p === 'scores') {
      return {
        key: ['scores', me.rank, me.of, me.points].join('|'),
        body: me.rank
          ? card('Leaderboard', `You are number ${me.rank} of ${me.of}`, `${num(me.points)} points so far.`)
          : card('Leaderboard', 'No points yet', 'The next question is your chance.')
      };
    }
    if (p === 'ended') {
      return {
        key: ['ended', me.rank, me.of, me.points].join('|'),
        body: me.rank
          ? card('Final result', `You finished number ${me.rank} of ${me.of}`, `${num(me.points)} points. Thank you for playing!`)
          : card('Final result', 'The quiz is over', 'Thank you for joining us!')
      };
    }
    return { key: p, body: '' };
  }

  // The play-any-time quiz on a phone: one question at a time, each with its own timer.
  // Nothing is marked right or wrong here until the results show reaches that question.
  function guestOpen(p, me, q, first) {
    const questions = `${S.total} ${plural(S.total, 'question', 'questions')}`;
    const dots = `<div class="dots" aria-hidden="true">${(me.marks || '').split('').map(m => `<i class="${m === 'a' ? 'done' : m === 'm' ? 'miss' : m === 'c' ? 'now' : ''}"></i>`).join('')}</div>`;
    const go = label => `<p class="go"><button type="button" class="btn primary wide" id="play"${busy ? ' disabled' : ''}>${esc(busy ? 'One moment...' : label)}</button></p>${playError ? `<p class="lead warn" role="alert" style="margin-top:10px">${esc(playError)}</p>` : ''}`;
    if (p === 'idle') return { key: p, body: card(S.title, `Hi ${first}!`, 'The quiz has not opened yet. Keep this page open and it will open here by itself.') };
    if (p === 'play-q' || p === 'play-late') {
      const late = p === 'play-late';
      const chosen = picked && picked.qid === q.id ? picked.choice : null;
      let note = 'Tap your answer. Your first tap counts.';
      let warn = false;
      if (chosen != null) note = 'Sending your answer...';
      else if (late) note = "Time's up!";
      else if (answerError) {
        note = answerError;
        warn = true;
      }
      return { key: ['play-q', S.index, q.id, chosen, late, note].join('|'), body: questionHtml(q, chosen, chosen != null || late, note, warn) };
    }
    if (p === 'play') {
      if (me.finished) {
        return { key: ['done', me.answered, S.total].join('|'), body: `<div class="card center"><div class="kicker">All done</div><div class="big">Thank you, ${esc(first)}!</div><p class="lead">You answered ${me.answered} of ${questions}. The answers and the winners will be shown on the big screen later, and your own result will appear here.</p>${dots}</div>` };
      }
      if (!me.done) {
        return { key: ['start', S.total, S.prizes, busy, playError].join('|'), body: `<div class="card center"><div class="kicker">${esc(S.title)}</div><div class="big">Ready, ${esc(first)}?</div><p class="lead">${questions}. Each one has a timer that starts when you open it. Fast correct answers score the most, and the top ${S.prizes === 1 ? 'score wins' : S.prizes + ' scores win'} a prize.</p>${go('Start the quiz')}</div>` };
      }
      const last = me.last || { index: me.done - 1, answered: true };
      return { key: ['between', me.done, last.index, last.answered, me.marks, busy, playError].join('|'), body: `<div class="card center"><div class="kicker">Question ${last.index + 1} of ${S.total}</div><div class="big">${last.answered ? 'Answer locked in' : 'Time ran out'}</div><p class="lead">${last.answered ? 'You will see the right answers at the results show.' : 'That one was not answered in time.'}</p>${dots}${go('Next question')}</div>` };
    }
    if (p === 'closed') {
      return { key: ['closed', me.answered].join('|'), body: card(S.title, 'The quiz is closed', me.answered ? `You answered ${me.answered} of ${questions}. Watch the big screen for the answers and the winners.` : 'Watch the big screen for the answers and the winners.') };
    }
    // the results show
    const kind = S.show.kind;
    if (p === 'show-wait' || kind === 'highlights') return { key: 'show-soon', body: card('Results show', 'The winners are next', 'Watch the big screen.') };
    if (kind === 'intro') return { key: 'show-intro', body: card('Results show', 'Watch the big screen', 'The answers are about to be shown.') };
    if (kind === 'final') {
      if (!me.rank) return { key: 'final-none', body: card('Final results', 'Thank you for joining us!', 'The winners are on the big screen.') };
      const win = me.rank <= S.prizes;
      return { key: ['final', me.rank, me.of, me.points, me.correct, win].join('|'), body: `<div class="card center"><div class="kicker">Final results</div><div class="big">You finished number ${me.rank} of ${me.of}</div><p class="lead">${num(me.points)} points, with ${me.correct} of ${questions} correct.</p>${win ? '<div class="prizebox">You are one of the winners! Come to the front and show this screen.</div>' : ''}</div>` };
    }
    const mine = me.choice != null ? `${LETTERS[me.choice]}: ${q.options[me.choice]}` : '';
    if (kind === 'votes') {
      return { key: ['votes', S.index, me.choice].join('|'), body: `<div class="card center"><div class="kicker">${qLabel()}</div><div class="big">${mine ? 'You said ' + LETTERS[me.choice] : 'You did not answer this one'}</div><p class="lead">${mine ? esc(q.options[me.choice]) + '. ' : ''}Is it right? Watch the big screen.</p></div>` };
    }
    const answerLine = `The correct answer was ${LETTERS[S.correct]}: ${q.options[S.correct]}`;
    let top;
    if (me.choice == null) top = `<div class="result">Not answered</div><p class="lead">${esc(answerLine)}</p>`;
    else if (me.ok) top = `<div class="result good">Correct!</div><p class="lead">+${num(me.pts)} points in ${secs(me.ms)}</p>`;
    else top = `<div class="result bad">Not this time</div><p class="lead">You said ${esc(mine)}. ${esc(answerLine)}</p>`;
    return { key: ['answer', S.index, me.choice, me.ok, me.pts].join('|'), body: `<div class="card center"><div class="kicker">${qLabel()}</div>${top}</div>` };
  }

  // The guests' home screen: two big buttons, and a line that says where the quiz is.
  function guestHome(me, first) {
    const open = S.mode === 'open';
    let tag = '';
    let line = 'Not open yet. It will be announced when it starts.';
    if (open && S.status === 'play') {
      tag = me.finished ? 'Done' : 'Open now';
      line = me.finished ? 'You have finished. The answers and the winners come at prize time.'
        : me.done || S.question ? `Carry on: you are on question ${Math.min(S.total, me.done + 1)} of ${S.total}.`
        : `${S.total} ${plural(S.total, 'question', 'questions')}. Top scores win a prize.`;
    } else if (open && S.status === 'closed') {
      line = 'Closed. The answers and the winners are coming up.';
    } else if (open && S.status === 'show') {
      tag = 'Results';
      line = 'The results are on the big screen now. See how you did.';
    } else if (!open && S.status === 'ended') {
      line = 'The quiz is over. See the final result.';
    } else if (!open && S.status !== 'idle') {
      tag = 'On now';
      line = 'The quiz is on. Join in!';
    }
    return {
      key: ['home', tag, line].join('|'),
      body: `<div class="card center"><div class="kicker">Welcome</div><div class="big">Hi ${esc(first)}!</div><p class="lead">What would you like to do?</p></div>
        <a class="hub" href="${esc(withWall('./?guest=1&channel=type&code=home'))}">${ICONS.notes || ''}<div><b>Messages</b><span>Leave a note and a selfie for the big screen.</span></div></a>
        <a class="hub" href="${esc(withWall('./quiz.html'))}">${ICONS.quiz || ''}<div><b>Quiz</b><span>${esc(line)}</span></div>${tag ? `<em>${esc(tag)}</em>` : ''}</a>`
    };
  }

  function renderGuest(p) {
    const me = S.me;
    let view;
    if (!me) {
      view = { key: 'signin', body: `<div class="card center"><div class="kicker">${esc(S.title)}</div><div class="big">Sign in to play</div><p class="lead">Enter your name so we know who answered.</p><p class="go"><button type="button" class="btn primary wide" id="signin">Sign in</button></p></div>` };
    } else {
      const first = me.name.split(' ')[0];
      view = HOME ? guestHome(me, first) : S.mode === 'open' ? guestOpen(p, me, S.question, first) : guestLive(p, me, S.question, first);
    }
    frame(['guest', view.key, me ? me.name : '', S.event.names].join('|'), () => `<div class="phone">
      <header class="ph-head"><span class="ph-brand">${logoImg("ph-logo")}<span class="serif">${esc(S.event.names)}</span></span>${me ? `<button type="button" class="me" id="me" title="Change your name">${esc(me.name)}</button>` : ''}</header>
      <main class="ph-main">${view.body}</main>
    </div>`);
    // The Home / Messages / Quiz menu steps aside while a question is on the phone.
    if (window.WallGuest && window.WallGuest.nav) window.WallGuest.nav(HOME || !['ready', 'open', 'closing', 'play-q', 'play-late'].includes(p), S.status);
  }

  async function choose(choice) {
    const p = phase();
    if (!S || !S.question || !S.me || picked || S.me.choice != null || (p !== 'open' && p !== 'play-q')) return;
    picked = { qid: S.question.id, choice };
    answerError = '';
    render();
    try {
      apply(await post('/api/quiz/answer', { token: token(), questionId: picked.qid, choice }));
    } catch (err) {
      picked = null;
      answerError = err.status ? err.message : 'Not sent. Check your connection and tap again.';
      if (err.status === 401 && window.WallGuest) window.WallGuest.require();
      render();
      if (err.status === 409) poll();
    }
  }

  // Opens this guest's next question. Its timer starts on the server at that moment.
  async function startNext() {
    if (busy || !S || !S.me) return;
    busy = true;
    playError = '';
    render();
    try {
      const d = await post('/api/quiz/play', { token: token() });
      busy = false;
      apply(d);
    } catch (err) {
      busy = false;
      playError = err.status ? err.message : 'No connection. Check your internet and try again.';
      if (err.status === 401 && window.WallGuest) window.WallGuest.require();
      render();
      if (err.status === 409) poll();
    }
  }

  // ---------- host ----------
  function toDraft(questions) {
    return questions.map(q => ({ id: q.id, text: q.text, seconds: q.seconds, correct: q.correct, options: [0, 1, 2, 3].map(i => q.options[i] || '') }));
  }

  function problem(q) {
    if (!q.text.trim()) return 'Needs a question';
    if (q.options.filter(text => text.trim()).length < 2) return 'Needs at least two answers';
    if (!(q.options[q.correct] || '').trim()) return 'Tick a correct answer that is filled in';
    return '';
  }

  function editorHtml(locked) {
    const cards = draft.map((q, i) => {
      const times = TIMES.includes(q.seconds) ? TIMES : TIMES.concat(q.seconds).sort((a, b) => a - b);
      const sure = armed === 'del:' + i;
      return `<div class="qe" data-q="${i}">
        <div class="qe-top">
          <span class="qe-num">${i + 1}</span>
          <input class="inp" data-f="text" maxlength="200" placeholder="Type the question" aria-label="Question ${i + 1}" value="${esc(q.text)}">
          <select class="inp" data-f="seconds" aria-label="Seconds to answer question ${i + 1}">${times.map(t => `<option value="${t}"${t === q.seconds ? ' selected' : ''}>${t} sec</option>`).join('')}</select>
          <button type="button" class="icon" data-edit="up" aria-label="Move question ${i + 1} up"${i === 0 ? ' disabled' : ''}>&uarr;</button>
          <button type="button" class="icon" data-edit="down" aria-label="Move question ${i + 1} down"${i === draft.length - 1 ? ' disabled' : ''}>&darr;</button>
          <button type="button" class="icon${sure ? ' sure' : ''}" data-edit="del" aria-label="Delete question ${i + 1}">${sure ? 'Delete?' : '&#10005;'}</button>
        </div>
        <div class="qe-opts">${q.options.map((text, o) => `<div class="qe-opt ${CLS[o]}${q.correct === o ? ' on' : ''}">
          <input type="radio" name="correct-${i}" data-f="correct" value="${o}"${q.correct === o ? ' checked' : ''} aria-label="Answer ${LETTERS[o]} is the correct one">
          <b>${LETTERS[o]}</b>
          <input class="inp" data-f="option" data-o="${o}" maxlength="80" placeholder="Answer ${LETTERS[o]}${o > 1 ? ' (optional)' : ''}" aria-label="Answer ${LETTERS[o]}" value="${esc(text)}">
        </div>`).join('')}</div>
        <div class="qe-foot"><span>Tick the circle beside the correct answer.</span><span class="warn" data-warn>${esc(problem(q))}</span></div>
      </div>`;
    }).join('');
    return `<fieldset${locked ? ' disabled' : ''}>${cards}<button type="button" class="btn" id="add-q"${draft.length >= 50 ? ' disabled' : ''}>+ Add a question</button></fieldset>`;
  }

  function blockedReason() {
    const bad = (S.problems || []).findIndex(Boolean);
    return !S.total ? 'Add a question first.' : bad >= 0 ? `Question ${bad + 1} ${S.problems[bad]}.` : '';
  }

  const actionButton = (name, label, cls, off) => `<button type="button" class="btn ${cls}" data-act="${name}"${off ? ' disabled' : ''}>${esc(label)}</button>`;
  const statBox = (id, label) => `<div class="stat"><b id="${id}"></b><span>${label}</span></div>`;

  function renderLive(p) {
    const blocked = blockedReason();
    const start = (label, cls) => actionButton('start', label, cls, blocked) + (blocked ? `<p class="hint warn">${esc(blocked)}</p>` : '');
    const onward = () => (S.isLast ? actionButton('end', 'Show the final results', 'primary wide') : actionButton('next', `Start question ${S.index + 2}`, 'primary wide'));
    let status = '';
    let hint = '';
    let buttons = '';
    let third = '';
    if (p === 'idle') {
      status = 'Not started';
      hint = 'Guests can already sign in. Open the lobby to tell them the quiz is about to start.';
      buttons = actionButton('lobby', 'Open the lobby', 'primary wide') + start('Skip the lobby and start question 1', '');
    } else if (p === 'lobby') {
      status = 'Lobby open';
      hint = 'Guests are joining. Start when the room is ready.';
      buttons = start('Start question 1', 'primary wide');
    } else if (p === 'ready') {
      status = `${qLabel()}: get ready`;
      third = statBox('count', 'Starts in');
    } else if (p === 'open' || p === 'closing') {
      status = `${qLabel()}: guests are answering`;
      third = statBox('clock', 'Seconds left');
      buttons = actionButton('reveal', 'Stop the clock and show the answer', 'primary wide');
    } else if (p === 'reveal') {
      status = `${qLabel()}: answer on screen`;
      third = statBox('st-correct', 'Correct');
      buttons = onward() + actionButton('scores', 'Show the leaderboard', '');
    } else if (p === 'scores') {
      status = 'Leaderboard on screen';
      buttons = onward();
    } else if (p === 'ended') {
      status = 'Finished. Final results on screen';
      hint = 'Reset the quiz to change the questions or play again.';
    }
    if (p !== 'idle') buttons += `<button type="button" class="btn danger" data-act="reset">${armed === 'reset' ? 'Press again to reset' : 'Reset the quiz'}</button>`;
    part('live', [p, S.index, S.total, S.isLast, blocked, armed === 'reset', actionError].join('|'), () => `<div class="p-head"><h2>Run the quiz</h2></div>
      <div class="status">${esc(status)}</div>
      ${hint ? `<p class="hint" style="margin-top:4px">${esc(hint)}</p>` : ''}
      <div class="stats">${statBox('st-players', 'Signed in')}${S.question ? statBox('st-answered', 'Answers in') : ''}${third}</div>
      <div class="acts">${buttons}</div>
      ${actionError ? `<p class="hint warn" role="alert" style="margin-top:8px">${esc(actionError)}</p>` : ''}`);
    setHtml('st-players', num(S.players));
    setHtml('st-answered', num(S.answered));
    setHtml('st-correct', num(S.correctCount));
  }

  // What each step of the results show puts on the big screen.
  function showLabel(step) {
    if (step <= 0) return 'the opening';
    if (step <= S.total * 2) {
      const n = Math.floor((step - 1) / 2) + 1;
      return step % 2 ? `question ${n}, how the room answered` : `question ${n}, the correct answer`;
    }
    return step === S.total * 2 + 1 ? 'the highlights' : 'the winners';
  }

  function renderLiveOpen(p) {
    const blocked = blockedReason();
    const show = S.show;
    let status = '';
    let hint = '';
    let buttons = '';
    if (p === 'idle') {
      status = 'Not open yet';
      hint = 'Open the quiz when guests start arriving. They play on their own phones whenever they like, and you show the results at prize time.';
      buttons = actionButton('open', 'Open the quiz to guests', 'primary wide', blocked) + (blocked ? `<p class="hint warn">${esc(blocked)}</p>` : '');
    } else if (p === 'play') {
      status = 'Open: guests are playing';
      hint = 'At prize time, start the results show. Starting it also stops new answers.';
      buttons = actionButton('show', 'Start the results show', 'primary wide') + actionButton('close', 'Close the quiz (no more answers)', '');
    } else if (p === 'closed') {
      status = 'Closed: no more answers';
      hint = 'The big screen says the results are coming up.';
      buttons = actionButton('show', 'Start the results show', 'primary wide') + actionButton('open', 'Open the quiz again', '');
    } else if (p === 'show') {
      status = `On screen: ${showLabel(show.step)}`;
      hint = `Step ${show.step + 1} of ${show.last + 1}. ${show.auto ? 'Playing by itself.' : 'The arrow keys work too, here and on the quiz screen.'}`;
      buttons = (show.step < show.last ? actionButton('show-next', `Next: ${showLabel(show.step + 1)}`, 'primary wide') : '<p class="hint">That was the last part of the show.</p>')
        + `<div class="pair">${actionButton('show-back', 'Back', '', show.step === 0)}${actionButton('show-auto', show.auto ? 'Stop playing by itself' : 'Play by itself', '')}</div>`
        + actionButton('show-exit', 'Leave the results show', '');
    }
    if (p !== 'idle') buttons += `<button type="button" class="btn danger" data-act="reset">${armed === 'reset' ? 'Press again: this deletes all answers' : 'Reset the quiz'}</button>`;
    part('live', JSON.stringify(['open', p, S.total, blocked, armed === 'reset', actionError, show ? [show.step, show.last, show.auto] : 0]), () => `<div class="p-head"><h2>Run the quiz</h2></div>
      <div class="status">${esc(status)}</div>
      ${hint ? `<p class="hint" style="margin-top:4px">${esc(hint)}</p>` : ''}
      <div class="stats">${statBox('st-players', 'Signed in')}${statBox('st-playing', 'Playing')}${statBox('st-finished', 'Finished')}</div>
      <div class="acts">${buttons}</div>
      ${actionError ? `<p class="hint warn" role="alert" style="margin-top:8px">${esc(actionError)}</p>` : ''}`);
    setHtml('st-players', num(S.players));
    setHtml('st-playing', num(S.playing));
    setHtml('st-finished', num(S.finished));
  }

  function renderResults(p) {
    const q = S.question;
    const winners = (S.winners || []).slice(0, 10);
    const board = (S.leaderboard || []).slice(0, 10);
    part('results', JSON.stringify([p === 'reveal', S.index, q && q.id, winners, board, S.counts, S.correct, S.prizes]), () => {
      let html = '<div class="p-head"><h2>Results</h2></div>';
      if (q) {
        html += `<h3 style="margin-top:0">${qLabel()}: fastest correct answers</h3>`;
        html += winners.length
          ? `<ol class="list">${winners.map((w, i) => `<li><b>${i + 1}</b><span>${esc(w.name)}</span>${i < S.prizes ? '<i class="tag">Prize</i>' : ''}<em>${esc(w.phone)}</em><em>${secs(w.ms)}</em></li>`).join('')}</ol>`
          : `<p class="hint">${p === 'reveal' ? 'Nobody answered correctly.' : 'No correct answers yet.'}</p>`;
        if (S.counts) html += `<p class="hint" style="margin-top:8px">${q.options.map((text, i) => `${LETTERS[i]}${i === S.correct ? ' (correct)' : ''}: ${S.counts[i]}`).join(' &nbsp;&middot;&nbsp; ')}</p>`;
      }
      html += `<h3${q ? '' : ' style="margin-top:0"'}>Leaderboard</h3>`;
      html += board.length
        ? `<ol class="list">${board.map((r, i) => `<li><b>${i + 1}</b><span>${esc(r.name)}</span><em>${r.correct} correct</em><em>${num(r.points)} pts</em></li>`).join('')}</ol>`
        : '<p class="hint">Scores appear here once guests start answering.</p>';
      return html;
    });
  }

  // Play-any-time quiz: the scores so far, and who chose what (for the MC to read out).
  function renderResultsOpen() {
    const board = (S.leaderboard || []).slice(0, 50);
    const sheet = S.breakdown || [];
    part('results', JSON.stringify(['open', board, sheet, S.prizes, S.questions]), () => {
      const openIds = Array.from(document.querySelectorAll('#results details[open]')).map(el => el.dataset.k);
      let html = '<div class="p-head"><h2>Results so far</h2><span class="hint">Only this window shows them</span></div>';
      html += '<h3 style="margin-top:0">Leaderboard</h3>';
      html += board.length
        ? `<ol class="list">${board.map((r, i) => `<li><b>${i + 1}</b><span>${esc(r.name)}</span>${i < S.prizes ? '<i class="tag">Prize</i>' : ''}<em>${esc(r.phone)}</em><em>${r.correct} correct</em><em>${num(r.points)} pts</em></li>`).join('')}</ol>`
        : '<p class="hint">Scores appear here once guests start answering.</p>';
      html += '<h3>Answers by question</h3><p class="hint" style="margin-bottom:6px">For the MC: who chose what. Press a question to open it.</p>';
      html += S.questions.map((q, i) => {
        const row = sheet[i] || { answered: 0, missed: 0, counts: [], voters: [], fastest: [] };
        const pct = row.answered ? Math.round((row.counts[q.correct] || 0) / row.answered * 100) : 0;
        return `<details class="bd" data-k="${esc(q.id)}"${openIds.includes(q.id) ? ' open' : ''}>
          <summary><b>${i + 1}</b><span>${esc(q.text)}</span><em>${num(row.answered)} answered &middot; ${pct}% right</em></summary>
          ${q.options.map((text, o) => `<div class="bd-opt"><div><b>${LETTERS[o]}</b>${esc(text)}${o === q.correct ? ' <strong>(correct)</strong>' : ''}<em>${num(row.counts[o] || 0)}</em></div><p>${(row.voters[o] || []).map(esc).join(', ') || 'Nobody'}</p></div>`).join('')}
          <p class="hint bd-foot">${row.fastest.length ? 'Fastest correct: ' + row.fastest.map(w => `${esc(w.name)} (${secs(w.ms)})`).join(', ') : 'No correct answers yet.'}${row.missed ? ` &middot; ${num(row.missed)} opened it without answering` : ''}</p>
        </details>`;
      }).join('');
      return html;
    });
  }

  function renderHost(p) {
    const open = S.mode === 'open';
    const built = frame('host', () => `<div class="host">
      <header class="h-head">
        <h1><span class="serif" id="h-names"></span>Quiz host</h1>
        <div class="h-tools">
          <a class="btn primary" href="./quiz.html?view=screen" target="quiz-screen">Open the quiz screen</a>
          <a class="btn" href="./quiz.html" target="quiz-guest">Try it as a guest</a>
          <a class="btn" href="./">Back to the wall</a>
        </div>
      </header>
      <div class="h-grid">
        <div class="h-col"><section class="panel">
          <div class="p-head"><h2>Questions</h2><span class="hint" id="save-note" role="status"></span></div>
          <p class="hint" id="q-hint" style="margin-bottom:10px"></p>
          <div id="editor"></div>
        </section></div>
        <div class="h-col">
          <section class="panel" id="live"></section>
          <section class="panel" id="results"></section>
          <section class="panel" id="settings"></section>
          <section class="panel" id="guests"></section>
        </div>
      </div>
    </div>`);
    if (built) Object.keys(partKeys).forEach(id => delete partKeys[id]);
    if (!draft) draft = toDraft(S.questions);
    const idle = S.status === 'idle';
    const locked = !idle && S.status !== 'lobby';
    setHtml('h-names', esc(S.event.names));
    setHtml('save-note', esc(saveNote));
    setHtml('q-hint', locked
      ? (S.status === 'ended' ? 'The quiz has finished. Reset it to change the questions or play again.' : 'The quiz is in use. Reset it to change the questions.')
      : S.sample ? 'These three are sample questions. Replace them with your own.' : 'Changes are saved as you type.');
    part('editor', ['editor', locked, draftVersion, armed.indexOf('del:') === 0 ? armed : ''].join('|'), () => editorHtml(locked));
    if (open) {
      renderLiveOpen(p);
      renderResultsOpen();
    } else {
      renderLive(p);
      renderResults(p);
    }

    const url = homeUrl();
    const set = S.settings;
    const pick = (value, current, label) => `<option value="${value}"${value === current ? ' selected' : ''}>${label}</option>`;
    part('settings', JSON.stringify([set, url, idle, S.online]), () => `<div class="p-head"><h2>Settings</h2></div>
      ${S.online ? '<p class="hint" style="margin-bottom:6px">Online, guests play any time and the results are shown at prize time.</p>' : `<label class="set stack">How the quiz is played
        <select class="inp" id="set-mode"${idle ? '' : ' disabled'}>${pick('open', set.mode, 'Guests play any time, results shown at prize time')}${pick('live', set.mode, 'Everyone plays together, question by question')}</select>
      </label>
      ${idle ? '' : '<p class="hint">Reset the quiz to change how it is played.</p>'}`}
      <label class="set stack">Name of the quiz<input class="inp" id="set-title" maxlength="60" value="${esc(set.title)}"></label>
      <label class="set">${open ? 'Prizes for the top scores' : 'Prizes per question'}<input class="inp" type="number" id="set-win" min="1" max="10" value="${set.winners}"></label>
      ${open ? `<label class="set"><input type="checkbox" id="set-names"${set.names ? ' checked' : ''}>Show guests' names beside their answers on the big screen</label>` : ''}
      <label class="set"><input type="checkbox" id="set-reg"${set.registration ? ' checked' : ''}>Guests must sign in before sending notes</label>
      <label class="set">Colours<select class="inp" id="set-theme">${pick('blue', set.theme, 'Blue')}${pick('classic', set.theme, 'Classic (orange)')}</select></label>
      <div class="linkbox"><input class="inp" id="guest-link" readonly aria-label="Home link for guests" value="${esc(url)}"><button type="button" class="btn" id="copy-link">Copy</button></div>
      <p class="hint">The guests' home link: one place for messages and the quiz. Use it for the arrival QR code. Guests sign in once, then send notes, add selfies and play.</p>`);

    const list = S.guestList || [];
    part('guests', JSON.stringify([list, armed.indexOf('rm:') === 0 ? armed : '']), () => `<div class="p-head"><h2>Guests</h2><span class="hint">${num(list.length)} signed in</span></div>${list.length
      ? `<ul class="list">${list.slice().reverse().map(g => `<li><span>${esc(g.name)}</span><em>${esc(g.phone)}</em><button type="button" class="icon${armed === 'rm:' + g.id ? ' sure' : ''}" data-remove="${esc(g.id)}" aria-label="Remove ${esc(g.name)}">${armed === 'rm:' + g.id ? 'Remove?' : '&#10005;'}</button></li>`).join('')}</ul>`
      : '<p class="hint">Nobody has signed in yet.</p>'}`);
  }

  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    const questions = JSON.parse(JSON.stringify(draft));
    saveChain = saveChain.then(async () => {
      try {
        const d = await post('/api/quiz/host', { action: 'save', questions });
        saveNote = 'Saved';
        apply(d);
      } catch (err) {
        saveNote = err.status ? err.message : 'Not saved. Check the connection.';
        render();
      }
    });
    return saveChain;
  }

  function queueSave() {
    saveNote = 'Saving...';
    setHtml('save-note', esc(saveNote));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDraft, 600);
  }

  async function act(action, extra) {
    actionError = '';
    try {
      if (saveTimer) await saveDraft();
      else await saveChain;
      apply(await post('/api/quiz/host', Object.assign({ action }, extra || {})));
    } catch (err) {
      actionError = err.status ? err.message : 'No connection to the wall server.';
      render();
    }
  }

  // Deleting and resetting need a second press within a few seconds.
  function confirmStep(key) {
    clearTimeout(armedTimer);
    if (armed === key) {
      armed = '';
      return true;
    }
    armed = key;
    armedTimer = setTimeout(() => {
      armed = '';
      render();
    }, 4000);
    render();
    return false;
  }

  function hostClick(event) {
    const button = event.target.closest('button');
    if (!button || button.disabled || !S || !draft) return;
    if (button.id === 'add-q') {
      draft.push({ id: 'q-' + Math.random().toString(36).slice(2, 10), text: '', seconds: 20, correct: 0, options: ['', '', '', ''] });
      draftVersion += 1;
      render();
      const inputs = document.querySelectorAll('#editor [data-f="text"]');
      if (inputs.length) inputs[inputs.length - 1].focus();
      queueSave();
    } else if (button.id === 'copy-link') {
      const input = document.getElementById('guest-link');
      const done = () => {
        button.textContent = 'Copied';
        setTimeout(() => { button.textContent = 'Copy'; }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(input.value).then(done, () => input.select());
      else input.select();
    } else if (button.dataset.edit) {
      const index = Number(button.closest('[data-q]').dataset.q);
      const kind = button.dataset.edit;
      if (kind === 'del') {
        if (!confirmStep('del:' + index)) return;
        draft.splice(index, 1);
      } else if (kind === 'up' && index > 0) {
        draft.splice(index - 1, 0, draft.splice(index, 1)[0]);
      } else if (kind === 'down' && index < draft.length - 1) {
        draft.splice(index + 1, 0, draft.splice(index, 1)[0]);
      } else {
        return;
      }
      armed = '';
      draftVersion += 1;
      render();
      queueSave();
    } else if (button.dataset.remove) {
      if (confirmStep('rm:' + button.dataset.remove)) act('remove-guest', { id: button.dataset.remove });
    } else if (button.dataset.act) {
      const name = button.dataset.act;
      if (name === 'reset' && !confirmStep('reset')) return;
      act(name, S.show ? { from: S.show.step } : null);
    }
  }

  function hostInput(event) {
    const target = event.target;
    if (!S || !draft) return;
    if (SETTING_IDS.includes(target.id)) {
      if (event.type !== 'change') return;
      const field = id => document.getElementById(id);
      const settings = {
        title: field('set-title').value,
        winners: Number(field('set-win').value) || S.settings.winners,
        registration: field('set-reg').checked,
        theme: field('set-theme').value
      };
      if (field('set-names')) settings.names = field('set-names').checked;
      if (field('set-mode')) settings.mode = field('set-mode').value;
      post('/api/quiz/host', { action: 'save', settings }).then(d => {
        actionError = '';
        apply(d);
        const title = field('set-title');
        if (title && document.activeElement !== title) title.value = S.settings.title;
      }, err => {
        actionError = err.status ? err.message : 'No connection to the wall server.';
        delete partKeys.settings;   // put the boxes back to what is saved
        render();
      });
      return;
    }
    const cardEl = target.closest('[data-q]');
    const fieldName = target.dataset.f;
    const q = cardEl && draft[Number(cardEl.dataset.q)];
    if (!q || !fieldName) return;
    if (fieldName === 'text') q.text = target.value;
    else if (fieldName === 'option') q.options[Number(target.dataset.o)] = target.value;
    else if (fieldName === 'seconds') q.seconds = Number(target.value);
    else if (fieldName === 'correct') {
      if (!target.checked) return;
      q.correct = Number(target.value);
      cardEl.querySelectorAll('.qe-opt').forEach((el, o) => el.classList.toggle('on', o === q.correct));
    }
    const warn = cardEl.querySelector('[data-warn]');
    if (warn) warn.textContent = problem(q);
    queueSave();
  }

  // ---------- start ----------
  app.addEventListener('click', event => {
    if (VIEW === 'host') {
      hostClick(event);
    } else if (VIEW === 'guest') {
      const option = event.target.closest('[data-choice]');
      if (option) choose(Number(option.dataset.choice));
      else if (event.target.closest('#play')) startNext();
      else if (event.target.closest('#me')) window.WallGuest && window.WallGuest.change();
      else if (event.target.closest('#signin')) window.WallGuest && window.WallGuest.require();
    }
  });
  app.addEventListener('input', event => { if (VIEW === 'host') hostInput(event); });
  app.addEventListener('change', event => { if (VIEW === 'host') hostInput(event); });
  window.addEventListener('wall-guest', () => poll());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    if (VIEW !== 'screen') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {   // the names beside each answer are fitted to the screen size
      document.querySelectorAll('[data-chips]').forEach(el => { el._html = null; });
      render();
    }, 150);
  });
  document.addEventListener('keydown', event => {
    if (VIEW === 'guest' || !S) return;
    if (VIEW === 'screen' && !document.fullscreenElement && root.requestFullscreen && (event.key === 'f' || event.key === 'F' || event.key === 'Enter')) {
      root.requestFullscreen().catch(() => {});
      return;
    }
    // Results show: the arrow keys (or a slide clicker) move it on, on the host computer.
    const typing = /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY|A)$/.test((event.target && event.target.tagName) || '');
    if (S.status !== 'show' || typing || event.ctrlKey || event.metaKey || event.altKey) return;
    const action = ['ArrowRight', 'PageDown', ' '].includes(event.key) ? 'show-next' : ['ArrowLeft', 'PageUp'].includes(event.key) ? 'show-back' : '';
    if (!action) return;
    event.preventDefault();
    if (VIEW === 'host') act(action, { from: S.show.step });
    else post('/api/quiz/host', { action, from: S.show.step }).then(() => poll(), () => {});
  });

  setInterval(() => {
    if (!S) return;
    const p = phase();
    if (p !== lastPhase) {
      lastPhase = p;
      render();
      if (p === 'closing' || p === 'play-late') poll(); // fetch the news the moment time is up
    } else {
      tick(p);
    }
    // Results show playing by itself: ask the server the moment the next step is due.
    if (S.show && S.show.nextAt && now() >= S.show.nextAt && autoPolled !== S.show.nextAt) {
      autoPolled = S.show.nextAt;
      poll();
    }
  }, 100);

  poll();
})();
