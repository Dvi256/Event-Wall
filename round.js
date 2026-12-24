// Event Wall: the page for the two round side screens. See round.html for what can be set in its address.
(function () {
  'use strict';

  const Q = new URLSearchParams(location.search);
  const PIN = /^[0-9A-Za-z]{4,12}$/.test(Q.get('e') || '') ? Q.get('e') : '';
  const limit = (value, low, high, usual) => (value === null || value === '' || !isFinite(value) ? usual : Math.max(low, Math.min(high, Number(value))));
  const $ = id => document.getElementById(id);
  const stage = $('stage'), cards = $('cards'), pearlBox = $('pearls');
  const SAFE = 384 * limit(Q.get('safe'), 80, 100, 90) / 100;   // the radius the wooden ring leaves free
  const RING = SAFE - 13;       // where the pearls sit
  const R = SAFE - 32;          // the circle for words
  const PEARLS = 25;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const plural = (n, one, many) => (n === 1 ? one : many);
  const num = value => Number(value || 0).toLocaleString('en-US');
  const half = y => Math.sqrt(Math.max(0, R * R - y * y));      // half the width of the circle at a height

  document.documentElement.style.setProperty('--p', limit(Q.get('plate'), 0, 100, 62) / 100);
  const scale = () => stage.style.setProperty('--k', Math.min(innerWidth, innerHeight) / 768);
  addEventListener('resize', scale);
  scale();

  // ---------- the pearls ----------
  const pearls = [];
  for (let i = 0; i < PEARLS; i++) {
    const el = document.createElement('b'), a = (i / PEARLS) * 2 * Math.PI - Math.PI / 2;
    el.style.left = (RING * Math.cos(a)).toFixed(1) + 'px';
    el.style.top = (RING * Math.sin(a)).toFixed(1) + 'px';
    el.style.setProperty('--i', i);
    pearls.push(pearlBox.appendChild(el));
  }
  let clock = null;             // { from, to, down }: the pearls count this stretch of time
  function pearlsAre(mode) { pearlBox.className = mode || ''; }
  function light(share) {
    const n = Math.round(Math.max(0, Math.min(1, share)) * PEARLS);
    pearls.forEach((el, i) => el.classList.toggle('lit', i < n));
  }
  setInterval(() => {
    if (!clock) return;
    const t = Date.now(), share = (t - clock.from) / Math.max(1, clock.to - clock.from);
    if (clock.down) {
      light(Math.ceil(Math.max(0, 1 - share) * PEARLS) / PEARLS);
      pearlBox.classList.toggle('hurry', clock.to - t < 5000 && clock.to > t);
    } else light(share);
  }, 60);
  function idle() { clock = null; pearlsAre('idle'); light(0); }
  function full(gold) { clock = null; pearlsAre(gold ? 'gold' : ''); light(1); }
  function ripple(n) {
    for (let i = 0; i < (n || 1); i++) {
      const el = document.createElement('i');
      el.style.animationDelay = i * .28 + 's';
      el.addEventListener('animationend', () => el.remove());
      $('ripples').appendChild(el);
    }
    lastDrop = performance.now();
  }
  let lastDrop = -1e9;

  // ---------- one card at a time ----------
  let shown = '', card = null, fade = 600;
  function show(key, html, ready) {
    if (key === shown) return card;
    shown = key;
    const old = card, next = document.createElement('div');
    stage.style.setProperty('--fade', Math.max(120, Math.min(1500, fade)) + 'ms');
    next.className = 'card';
    next.innerHTML = html;
    cards.appendChild(next);
    card = next;
    if (ready) ready(next);
    void next.offsetWidth;
    next.classList.add('in');
    stage.classList.toggle('on', !!html);
    if (old) {
      old.classList.remove('in');
      old.classList.add('out');
      setTimeout(() => old.remove(), Math.max(120, Math.min(1500, fade)) + 60);
    }
    return next;
  }
  const box = (top, bottom, inner, cls) => `<div class="box ${cls || ''}" style="top:${384 + top}px;height:${bottom - top}px;width:${(2 * half(Math.max(Math.abs(top), Math.abs(bottom)))).toFixed(0)}px">${inner}</div>`;

  // The same for a single line, which only has to fit at its own height.
  const line = (top, bottom, inner, cls) => `<div class="box ${cls || ''}" style="top:${384 + top}px;height:${bottom - top}px;width:${(2 * half(Math.max(Math.abs(top + 12), Math.abs(bottom - 12))) - 8).toFixed(0)}px">${inner}</div>`;

  // Words set as large as they go between two heights, with lines that follow the edge of the circle.
  const words = (text, cls) => `<div class="round" data-long="${cls || ''}"><i></i><i></i><div class="sp"></div><p class="${cls || ''}">${String(text).split(/([ \n\t]+)/).map((w, i) => (/^[ \n\t]*$/.test(w) ? ' ' : `<span style="animation-delay:${Math.min(1.6, i * .035).toFixed(2)}s">${esc(w)}</span>`)).join('')}</p></div>`;
  function fit(el, top, bottom, most) {
    const wrap = el.querySelector('.round'), p = wrap.querySelector('p'), sp = wrap.querySelector('.sp');
    wrap.style.cssText = `width:${2 * R}px;height:${2 * R}px;margin:${-R}px`;
    const place = size => {
      p.style.fontSize = size + 'px';
      let h = 0;
      for (let i = 0; i < 4; i++) {
        sp.style.height = R + top + Math.max(0, (bottom - top - h) / 2) + 'px';
        const now = p.offsetHeight;
        if (now === h) break;
        h = now;
      }
      return h <= bottom - top && p.scrollWidth <= 2 * R;
    };
    let low = 15, high = most || 96;
    for (let i = 0; i < 9; i++) { const size = (low + high) / 2; if (place(size)) low = size; else high = size; }
    place(low);
  }
  // One line made as large as its box allows.
  function fitLine(el, most, least) {
    let size = most;
    el.style.fontSize = size + 'px';
    const room = el.parentElement.clientWidth;
    while (size > (least || 18) && (el.scrollWidth > room || el.offsetWidth > room)) el.style.fontSize = (size -= 2) + 'px';
  }

  // ---------- what the server says ----------
  let key = '', state = null, stamp = '', program = null, settings = '', quiz = null, quizAt = 0, offset = 0, bestTrip = Infinity;
  const ME = ('r' + Math.random().toString(36).slice(2)).slice(0, 12);
  const withPin = url => (PIN ? url + (url.includes('?') ? '&' : '?') + 'e=' + PIN : url);
  async function ask(path, body) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), pace(3000, 7000));
    try {
      const res = await window.wallFetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal } : { cache: 'no-store', signal: stop.signal });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json(), active = (data.project && data.project.key) || '';
      if (active && key && active !== key) location.reload();     // another event was chosen
      if (active) key = active;
      return data;
    } finally { clearTimeout(timer); }
  }
  async function loadState() {
    const data = await ask('./api/state' + (stamp ? '?since=' + encodeURIComponent(stamp) : ''));
    if (data.unchanged) return;
    stamp = data.stamp || '';
    state = data;
    notesCame();
  }
  async function loadQuiz() {
    const t0 = Date.now(), data = await ask('./api/quiz/state', { role: 'screen' }), t1 = Date.now();
    if (typeof data.now === 'number') { if (t1 - t0 <= bestTrip) { bestTrip = t1 - t0; offset = data.now - (t0 + t1) / 2; } else bestTrip += 3; }
    quiz = data;
    quizAt = t1;
  }
  const pace = (here, online) => (window.WALL_ONLINE_ACTIVE ? online : here);      // the online wall is asked less often
  const every = (ms, job) => { const go = () => Promise.resolve().then(job).catch(() => {}).then(() => setTimeout(go, typeof ms === 'function' ? ms() : ms)); go(); };
  every(pace(200, 700), async () => {
    const a = await ask('./api/program?as=look&me=' + ME), p = a.program;
    if (p && p.live) { if (!program || p.live !== program.live) fade = program ? Number(p.fade) || 0 : 0; program = p; }
    if (settings && a.settings !== settings) loadState().catch(() => {});
    settings = a.settings;
    paint();
  });
  every(pace(1500, 4000), loadState);
  every(() => (onAir() === 'quiz' ? pace(350, 900) : pace(3000, 8000)), loadQuiz);
  const onAir = () => (program ? program.live : '');
  const cfg = () => (state && state.cfg) || {};
  const siteBase = () => ((state && state.baseUrl) || (quiz && quiz.baseUrl) || location.origin) + location.pathname.replace(/[^/]*$/, '');
  const guestUrl = () => window.guestQrUrl(withPin(siteBase() + 'quiz.html?view=home'));
  const quizUrl = () => window.guestQrUrl(withPin(siteBase() + 'quiz.html'));
  const picture = value => { const src = String(window.wallMedia(value) || ''); return /^data:image\/|^https?:\/\/|^\/[^/\\]/i.test(src) ? src : ''; };

  // ---------- cards ----------
  const qrCard = (kicker, url, line) => box(-R + 34, -186, `<div class="big" style="font-size:43px">${esc(kicker)}</div>`, 'rise') +
    box(-172, 216, `<div class="qr" style="width:376px;height:376px">${window.scanCodeSvg(url)}</div>`, 'rise') +
    box(226, R - 24, `<div class="sub" style="font-size:27px">${esc(line)}</div>`, 'rise');
  function names(k, kicker, big, line) {
    show(k, box(-206, -128, `<div class="kicker">${esc(kicker)}</div>`, 'rise') + words(big.replace(/ & /g, '\u00a0&\u00a0')) + box(136, 226, `<div class="sub">${esc(line)}</div>`, 'rise'), el => fit(el, kicker ? -124 : -190, line ? 132 : 190, 104));
  }

  // Welcome: their icon draws itself, then the names, then the code to scan.
  let turnAt = 0, turn = 0;
  function sequence(name, parts) {
    const now = Date.now();
    if (!shown.startsWith(name + ':')) { turn = 0; turnAt = now; ripple(3); }
    else if (now - turnAt > parts[turn % parts.length][0]) { turn += 1; turnAt = now; }
    const part = parts[turn % parts.length];
    part[1](name + ':' + turn % parts.length + ':');
  }
  const logo = (window.EVENT_BRAND || {}).logoAnimated || (window.EVENT_BRAND || {}).logo;
  function welcome() {
    const c = cfg(), url = guestUrl();
    idle0();
    sequence('welcome', [
      ...(logo ? [[6500, k => show(k, box(-228, 228, `<img alt="" src="${esc(logo)}#${turn}" style="width:430px;height:430px;object-fit:contain">`))]] : []),
      [7000, k => names(k + c.names + c.date, 'Welcome', c.names || '', c.date || '')],
      [13000, k => show(k + url, qrCard('Leave us a note', url, 'Scan with your camera'))]
    ]);
  }
  let idling = '';
  function idle0() { if (idling !== onAir()) { idling = onAir(); idle(); } }

  // ---------- the messages ----------
  const times = new Map();      // when each note was last shown
  let queue = [], note = null, noteUntil = 0, sinceCode = 0, firstLoad = true;
  const notes = () => ((state && state.messages) || []).filter(m => m && m.status === 'live');
  function notesCame() {
    const live = notes();
    if (!firstLoad) live.forEach(m => { if (!times.has(m.id) && !queue.includes(m.id)) queue.push(m.id); });
    firstLoad = false;
    queue = queue.filter(id => live.some(m => m.id === id));
    if (note && !live.some(m => m.id === note)) noteUntil = 0;      // taken off the wall
  }
  const strokesOf = m => (Array.isArray(m.strokes) ? m.strokes : []).map(s => (((s && s.pts) || []).map(p => [Number(p[0]), Number(p[1])]).filter(p => isFinite(p[0]) && isFinite(p[1])))).filter(p => p.length);
  // The handwriting is written again, stroke by stroke, in light.
  function inkSvg(strokes, w, h) {
    const all = strokes.flat(), x0 = Math.min(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), x1 = Math.max(...all.map(p => p[0])), y1 = Math.max(...all.map(p => p[1]));
    const k = Math.min(w / Math.max(1, x1 - x0), h / Math.max(1, y1 - y0), 3.2), thick = Math.max(3.4, Math.min(7, 5.4 * k * 1.4)) / k;
    const len = strokes.map(s => s.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 6), 0)), total = len.reduce((a, b) => a + b, 0);
    let t = .35;
    const paths = strokes.map((s, i) => {
      const step = Math.max(1, Math.floor(s.length / 260)), p = s.filter((_, j) => j % step === 0 || j === s.length - 1);
      let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
      if (p.length < 3) d += `L${(p[p.length - 1][0] + .01).toFixed(2)} ${p[p.length - 1][1].toFixed(1)}`;
      else { for (let j = 1; j < p.length - 1; j++) d += `Q${p[j][0].toFixed(1)} ${p[j][1].toFixed(1)} ${((p[j][0] + p[j + 1][0]) / 2).toFixed(1)} ${((p[j][1] + p[j + 1][1]) / 2).toFixed(1)}`; d += `L${p[p.length - 1][0].toFixed(1)} ${p[p.length - 1][1].toFixed(1)}`; }
      const dur = Math.max(.04, 3.2 * len[i] / total), at = t;
      t += dur;
      return `<path pathLength="1" stroke-width="${thick.toFixed(2)}" d="${d}" style="animation-duration:${dur.toFixed(2)}s;animation-delay:${at.toFixed(2)}s"/>`;
    }).join('');
    return `<svg viewBox="${x0 - thick} ${y0 - thick} ${x1 - x0 + 2 * thick} ${y1 - y0 + 2 * thick}" preserveAspectRatio="xMidYMid meet">${paths}</svg>`;
  }
  function noteCard(m) {
    const text = String(m.text || '').trim(), face = picture(m.selfie), strokes = strokesOf(m), ink = !strokes.length && picture(m.inkImg), name = String(m.name || '').trim();
    const drawn = strokes.length || ink, long = text.length > 110, d = !face ? 0 : drawn ? 150 : text.length > 130 ? 168 : text.length > 50 ? 206 : 250;
    const top = face ? -R + 14 + d + 10 : -R + (text.length < 60 ? 70 : 40), foot = name ? R - 116 : R - 40;
    let html = face ? `<div class="box" style="top:${384 - R + 14}px;height:${d}px;width:${d}px"><div class="face" style="--d:${d - 12}px"><img alt="" src="${esc(face)}"></div></div>` : '';
    if (drawn) {
      const inTop = Math.max(top, -224), inFoot = Math.min(foot, 214), w = 2 * half(Math.max(Math.abs(inTop), Math.abs(inFoot))) - 8;
      html += `<div class="ink" style="top:${384 + inTop}px;height:${inFoot - inTop}px;width:${w.toFixed(0)}px">${strokes.length ? inkSvg(strokes, w, inFoot - inTop) : `<img class="paper" alt="" src="${esc(ink)}">`}</div>`;
    } else html += words(text, long ? 'long' : '');
    if (name) html += line(R - 108, R - 44, `<div class="name">${esc(name)}</div>`);
    show('note:' + m.id + ':' + (times.get(m.id) || 0), html, el => {
      if (!drawn) fit(el, top, foot, 92);
      const label = el.querySelector('.name');
      if (label) fitLine(label, 36, 21);
    });
  }
  function messages() {
    const c = cfg(), now = Date.now(), live = notes(), held = c.featuredNoteId && live.find(m => m.id === c.featuredNoteId);
    const code = () => { const url = guestUrl(); idling = ''; if (!shown.startsWith('code:')) idle(); show('code:' + url, qrCard('Leave us a note', url, String(c.welcome || '').length < 44 && c.welcome ? c.welcome : 'Scan with your camera')); };
    if (c.showQr && c.qrRhythm !== 'cycle') { note = null; noteUntil = 0; return code(); }
    if (held) {
      if (note !== held.id || !shown.startsWith('note:' + held.id)) { note = held.id; times.set(held.id, now); noteCard(held); full(); ripple(2); }
      noteUntil = 0;
      return;
    }
    if (!live.length) { note = null; return code(); }
    if (now < noteUntil && (shown.startsWith('note:') || shown.startsWith('code:'))) return;
    if (!queue.length && sinceCode >= (c.showQr ? 2 : 6)) { sinceCode = 0; note = null; noteUntil = now + 9000; clock = { from: now, to: noteUntil }; pearlsAre(''); const url = guestUrl(); show('code:' + url, qrCard('Leave us a note', url, 'Scan with your camera')); return; }
    const fresh = queue.shift(), next = live.find(m => m.id === fresh) || live.slice().sort((a, b) => (times.get(a.id) || 0) - (times.get(b.id) || 0))[0];
    const stay = Math.max((Number(c.seconds) || 5) * 1000, strokesOf(next).length || next.inkImg ? 8500 : Math.min(15000, 3400 + String(next.text || '').split(/\s+/).length * 330));
    note = next.id;
    times.set(next.id, now);
    sinceCode += 1;
    noteUntil = now + stay;
    noteCard(next);
    pearlsAre('');
    clock = { from: now + 300, to: noteUntil };
    if (fresh) ripple(3);
  }

  // ---------- the questions for the couple ----------
  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  let litBefore = '';
  function couple() {
    const c = cfg().couple || {}, list = (Array.isArray(c.questions) ? c.questions : []).map(q => String(q == null ? '' : q).trim()).filter(Boolean).slice(0, 12), n = list.length;
    const step = Math.min(n, Math.max(0, Math.round(Number(program.step)) || 0)), matched = (Array.isArray(program.lit) ? program.lit : []).filter(i => i >= 1 && i <= n), lit = c.match === true ? matched : list.map((_, i) => i + 1).filter(i => i <= step), title = String(c.title || 'Questions for the couple');
    const span = Math.min(98, n * 14), at = i => (90 + span / 2 - (n > 1 ? i * span / (n - 1) : span / 2)) * Math.PI / 180, r = R - 54, size = n > 1 ? Math.min(54, span / (n - 1) * Math.PI / 180 * r * .86) : 54;
    const rings = `<div class="seven" style="--s:${size.toFixed(1)}px">${list.map((_, i) => `<i style="left:${(r * Math.cos(at(i))).toFixed(1)}px;top:${(r * Math.sin(at(i))).toFixed(1)}px"></i>`).join('')}</div>`;
    const el = step
      ? show(`couple:${step}:${list[step - 1]}`, box(-R + 36, -R + 78, `<div class="kicker">Question ${step} of ${n}</div>`, 'rise') + words(list[step - 1].replace(/\s*\n\s*/g, ' '), list[step - 1].length > 120 ? 'long' : '') + rings, c1 => { fit(c1, -R + 84, 146, 74); ripple(2); })
      : show('couple:0:' + title + n, words(title) + box(74, 134, `<div class="sub" style="font-size:27px">${esc((WORDS[n] || n) + plural(n, ' question for ', ' questions for ') + (cfg().names || 'the couple'))}</div>`, 'rise') + rings, c1 => { fit(c1, -190, 62, 118); ripple(3); });
    el.querySelectorAll('.seven i').forEach((ring, i) => { ring.classList.toggle('lit', lit.includes(i + 1)); ring.classList.toggle('now', i + 1 === step); });
    const now = c.match === true ? matched.join() : '';
    if (now !== litBefore && matched.length > (litBefore ? litBefore.split(',').length : 0)) ripple(3);
    litBefore = now;
    if (n && c.match === true && matched.length === n) { if (idling !== 'all') { idling = 'all'; full(true); } } else idle0();
  }

  // ---------- the guests' quiz ----------
  const serverNow = () => Date.now() + offset;
  function phase(s) {
    if (s.mode === 'open') return s.status;
    if (!s.question || s.status === 'reveal') return s.status;
    const t = serverNow();
    if (t >= s.closesAt) return 'closing';
    return s.status === 'open' || t >= s.opensAt ? 'open' : 'ready';
  }
  const label = s => `Question ${s.index + 1} of ${s.total}`;
  function questionCard(s, k) {
    const q = s.question, n = q.options.length, wide = Math.max(...q.options.map(o => o.length)) > 34, y0 = wide ? -78 : -34, room = wide ? 292 : 272, gap = wide ? 6 : 8, h = Math.min(wide ? 68 : 66, (room - gap * (n - 1)) / n);
    return show(k, box(-R + 26, -R + 62, `<div class="kicker" style="font-size:24px">${label(s)}</div>`) + words(q.text, q.text.length > 90 ? 'long' : '') +
      q.options.map((o, i) => { const y = y0 + i * (h + gap); return `<div class="opt" style="top:${384 + y}px;height:${h}px;width:${(2 * half(Math.max(Math.abs(y), y + h)) - 6).toFixed(0)}px;animation-delay:${(.35 + i * .12).toFixed(2)}s"><b>${'ABCDEF'[i]}</b><span>${esc(o)}</span><em></em></div>`; }).join('') +
      box(y0 + n * (h + gap) - 2, y0 + n * (h + gap) + 32, '<div class="sub answered" style="font-size:22px"></div>'), el => {
      fit(el, -R + 60, y0 - 10, 50);
      const spans = [...el.querySelectorAll('.opt span')];
      let size = 34;
      const over = () => spans.some(x => x.offsetHeight > h - 6 || x.scrollWidth > x.parentElement.clientWidth - 78);
      do { spans.forEach(x => (x.style.fontSize = size + 'px')); size -= 1; } while (size > 15 && over());
    });
  }
  const rows = (list, y0, h, value, delay) => list.map((w, i) => { const y = y0 + i * h; return `<div class="row${i ? '' : ' one'}" style="top:${384 + y}px;height:${h}px;width:${(2 * half(Math.max(Math.abs(y), Math.abs(y + h))) - 26).toFixed(0)}px;animation-delay:${((delay || .2) + i * .16).toFixed(2)}s"><b>${i + 1}</b><span>${esc(w.name)}</span><em>${value(w)}</em></div>`; }).join('');
  const secs = w => (w.ms / 1000).toFixed(2) + ' s', points = w => num(w.points);
  let revealKey = '', revealAt = 0;
  function quizScene() {
    const s = quiz;
    if (!s) return names('quiz:wait', '', cfg().names || '', '');
    const p = phase(s);
    if (p === 'idle' || p === 'lobby' || p === 'play') {
      const n = p === 'play' ? s.playing : s.players;
      idle0();
      const el = show('quiz:lobby:' + p + quizUrl(), qrCard(p === 'play' ? 'Play the quiz' : 'Join the quiz', quizUrl(), ' '), () => ripple(2));
      el.querySelector('.box:last-child .sub').textContent = n ? `${num(n)} ${plural(n, 'guest is', 'guests are')} in` : 'Scan with your camera';
      return;
    }
    idling = '';
    if (p === 'ready') {
      const left = Math.max(1, Math.ceil((s.opensAt - serverNow()) / 1000));
      clock = null; pearlsAre(''); light(1);
      return show(`quiz:ready:${s.index}:${left}`, box(-196, -146, `<div class="kicker">${label(s)}</div>`) + box(-150, 200, `<div class="count">${left}</div>`), () => ripple(1));
    }
    if ((p === 'open' || p === 'closing') && s.question) {
      const el = questionCard(s, `quiz:q:${s.index}:${s.question.id}`), end = s.closesAt - offset;
      clock = { from: end - (s.question.seconds || 20) * 1000, to: end, down: true };
      if (pearlBox.className === 'idle' || pearlBox.className === 'gold') pearlsAre('');
      el.querySelector('.answered').textContent = p === 'closing' ? "Time's up" : s.answered ? `${num(s.answered)} ${plural(s.answered, 'answer', 'answers')} in` : 'Answer on your phone';
      return;
    }
    const reveal = s.question && s.correct != null && (p === 'reveal' || (p === 'show' && !(s.leaderboard || []).length));
    if (reveal) {
      const k = `quiz:q:${s.index}:${s.question.id}`, winners = (s.winners || []).slice(0, 5);
      if (revealKey !== k) { revealKey = k; revealAt = Date.now(); full(); ripple(2); }
      if (winners.length === 1 && Date.now() - revealAt > 6500) {
        const w = winners[0], fast = `quiz:fast:${s.index}:${w.name}${w.ms}`;
        if (shown !== fast) { full(true); ripple(4); }
        return names(fast, 'Fastest correct answer', w.name, secs(w));
      }
      if (winners.length && Date.now() - revealAt > 6500) {
        return show(`quiz:fast:${s.index}:${winners.map(w => w.name + w.ms).join()}`, box(-R + 24, -R + 60, '<div class="kicker" style="font-size:24px">The answer</div>') + words(s.question.options[s.correct]) + box(-108, -66, '<div class="sub" style="font-size:26px">Fastest correct answers</div>') + rows(winners, -58, 58, secs, .4), el => { fit(el, -R + 60, -114, 46); ripple(3); });
      }
      const el = questionCard(s, k), total = (s.counts || []).reduce((a, b) => a + b, 0);
      [...el.querySelectorAll('.opt')].forEach((o, i) => { o.classList.toggle('yes', i === s.correct); o.classList.toggle('no', i !== s.correct); o.querySelector('em').textContent = total ? num((s.counts || [])[i]) : ''; });
      el.querySelector('.answered').textContent = `${num(s.correctCount)} of ${num(s.answered)} correct`;
      return;
    }
    revealKey = '';
    const board = s.leaderboard || [];
    if (p === 'scores') {
      if (!shown.startsWith('quiz:scores')) full();
      return show(`quiz:scores:${s.index}:${board.map(w => w.name + w.points).join()}`, box(-R + 44, -158, `<div class="kicker" style="font-size:24px">After question ${s.index + 1} of ${s.total}</div><div class="big" style="font-size:46px">Leaderboard</div>`, 'rise') + (board.length ? rows(board.slice(0, 5), -140, 66, points) : box(-60, 60, '<div class="sub">No points yet</div>')));
    }
    if (p === 'ended' || (p === 'show' && board.length)) {
      if (!board.length) { if (!shown.startsWith('quiz:end')) full(); return names('quiz:end', cfg().names || '', 'Thank you for playing', ''); }
      const top = board.slice(0, 3), k = 'quiz:end:' + top.map(w => w.name + w.points).join();
      if (shown !== k) full(true);
      return show(k, box(-R + 30, -R + 72, '<div class="kicker" style="color:var(--gold)">And the winners are</div>') +
        top.map((w, i) => { const y = [-196, 18, 128][i], h = [196, 100, 92][i], big = i ? 40 : 68; return `<div class="box rise" style="top:${384 + y}px;height:${h}px;width:${(2 * half(Math.max(Math.abs(y), Math.abs(y + h))) - 20).toFixed(0)}px"><div class="who" style="animation-delay:${[6.4, 3.4, .8][i]}s;font-weight:700;line-height:1.1;white-space:nowrap;font-size:${big}px;color:${['#fff', '#dfe7fb', '#dfe7fb'][i]}">${esc(w.name)}</div><div class="sub" style="animation-delay:${[6.8, 3.7, 1.1][i]}s;font-size:${i ? 24 : 30}px;color:${i ? 'var(--blue)' : 'var(--gold)'}">${['First', 'Second', 'Third'][i]}, ${points(w)} points</div></div>`; }).join(''),
        el => { el.querySelectorAll('.who').forEach((x, i) => fitLine(x, i ? 40 : 68, 22)); [800, 3400, 6400].forEach((ms, i) => setTimeout(() => { if (shown === k) ripple(i === 2 ? 4 : 1); }, ms)); });
    }
    if (!shown.startsWith('quiz:soon')) full();
    names('quiz:soon', 'The quiz is closed', 'Results coming up', s.playing ? `${num(s.playing)} ${plural(s.playing, 'guest', 'guests')} played` : '');
  }

  function thanks() {
    const c = cfg();
    if (idling !== 'thanks') { idling = 'thanks'; clock = null; pearlsAre('idle gold'); light(1); }
    sequence('thanks', [[9000, k => names(k + c.names, '', 'Thank you', 'for celebrating with us')], [7000, k => names(k + c.names + c.date, 'With love', c.names || '', c.date || '')]]);
  }
  function paint() {
    const live = onAir();
    if (!live || (!state && live !== 'black')) return;
    if (live !== 'wall') { note = null; noteUntil = 0; }
    if (live !== 'couple') litBefore = '';
    if (live !== 'quiz') revealKey = '';
    if (live === 'wall') messages();
    else if (live === 'welcome') welcome();
    else if (live === 'couple') couple();
    else if (live === 'quiz') quizScene();
    else if (live === 'thanks') thanks();
    else { show('black', ''); clock = null; idling = ''; }
    if (live === 'wall') idling = '';
  }

  // ---------- its own water, when asked for ----------
  if (Q.get('bg') === 'water') {
    const canvas = $('water'), gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true });
    if (gl) {
      canvas.width = canvas.height = 768;
      gl.viewport(0, 0, 768, 768);
      canvas.style.display = 'block';
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const pr = gl.createProgram();
      gl.attachShader(pr, make(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(pr, make(gl.FRAGMENT_SHADER, `precision highp float;uniform float t,d;
        float w(vec2 p){float a=0.;for(int i=0;i<5;i++){float f=float(i);p+=vec2(sin(p.y*1.3+t*.23+f*1.7),cos(p.x*1.1-t*.19+f*2.3))*.62;a+=1./(1.+34.*abs(sin(p.x+t*.11)+cos(p.y-t*.09)));}return a;}
        void main(){vec2 q=gl_FragCoord.xy/384.-1.;float r=length(q);float e=d*.62;float ring=exp(-pow((r-e)*9.,2.))*exp(-d*1.1);vec2 p=q+normalize(q+1e-4)*ring*.10*sin((r-e)*38.);
        float c=w(p*2.1);vec3 k=mix(vec3(.012,.05,.23),vec3(.003,.012,.07),smoothstep(.1,1.,r));k+=vec3(.10,.32,.92)*pow(c*.55,1.7)*.62*(1.-.45*r);k+=vec3(.6,.78,1.)*ring*.55;float a=smoothstep(1.,.992,r);gl_FragColor=vec4(k*a,a);}`));
      gl.linkProgram(pr);
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(gl.getAttribLocation(pr, 'p'));
      gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
      const ut = gl.getUniformLocation(pr, 't'), ud = gl.getUniformLocation(pr, 'd');
      const draw = now => { gl.uniform1f(ut, now / 1000 % 3600); gl.uniform1f(ud, Math.min(9, (now - lastDrop) / 1000)); gl.drawArrays(gl.TRIANGLES, 0, 3); requestAnimationFrame(draw); };
      requestAnimationFrame(draw);
    }
  }
})();
