'use strict';
// Guest sign-in and the quiz for the event wall. Loaded by server.js.
// Data lives beside each project's notes: projects/<id>/guests.json and quiz.json.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const READY_MS = 4000;        // "get ready" countdown before a question opens
const MAX_GUESTS = 5000;
const MAX_QUESTIONS = 50;
const SAVE_DELAY_MS = 200;
const SIGN_UPS_PER_DEVICE = 20;          // per 10 minutes, per network address
const SIGN_UP_WINDOW_MS = 10 * 60 * 1000;

const GRACE_MS = 1500;                   // a slow network may deliver an answer this long after the timer
const VOTER_NAMES = 12;                  // names shown beside each answer on the big screen
const DEFAULT_TITLE = 'The Quiz';
const LIVE_STATES = ['idle', 'lobby', 'question', 'scores', 'ended'];
const OPEN_STATES = ['idle', 'play', 'closed', 'show'];
// Automatic play: how long each part of the results show stays on the screen.
const SHOW_MS = { intro: 9000, votes: 8000, answer: 13000, highlights: 14000 };

const SAMPLE_QUESTIONS = [
  { id: 'sample-1', text: 'Where did the couple first meet?', options: ['At university', "At a friend's wedding", 'At work', 'At church'], correct: 1, seconds: 20 },
  { id: 'sample-2', text: 'Who said "I love you" first?', options: ['She did', 'He did', 'Both at the same time', 'They are still deciding'], correct: 1, seconds: 20 },
  { id: 'sample-3', text: 'How long have they been together?', options: ['10 years', '15 years', '20 years', '25 years'], correct: 2, seconds: 20 }
];

module.exports = function createQuiz(deps) {
  const { readJson, writeJson, projectDir, stateFile, loadRegistry, activeProject, cleanText, isBlockedText, baseUrl, readBody } = deps;

  const stores = new Map();    // project id -> guests + quiz, kept in memory and saved to disk
  const signUps = new Map();   // network address -> recent sign-up times
  let active = { id: null, name: '', at: 0 };
  let eventCache = { id: null, at: 0, value: null };

  function fail(status, message) {
    const err = new Error(message);
    err.statusCode = status;
    return err;
  }

  function send(res, req, status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ...value, baseUrl: baseUrl(req) }));
  }

  function activeId() {
    const now = Date.now();
    if (!active.id || now - active.at > 1000) {
      const project = activeProject(loadRegistry());
      active = { id: project.id, name: project.name, at: now };
    }
    return active.id;
  }

  function eventInfo(id) {
    const now = Date.now();
    if (eventCache.id !== id || now - eventCache.at > 3000) {
      const data = readJson(stateFile(id), null);
      const cfg = (data && data.cfg) || {};
      eventCache = {
        id,
        at: now,
        value: { names: cleanText(cfg.names, 80) || active.name || 'Our celebration', date: cleanText(cfg.date, 80) }
      };
    }
    return eventCache.value;
  }

  // ---------- quiz content ----------
  function idleSession() {
    return { status: 'idle', index: -1, opensAt: 0, closesAt: 0 };
  }

  function defaultQuiz() {
    return {
      settings: { registration: true, winners: 3, title: DEFAULT_TITLE, mode: 'open', names: true, theme: 'blue', chart: 'auto' },
      sample: true,
      questions: SAMPLE_QUESTIONS.map(q => ({ ...q, options: q.options.slice() })),
      session: idleSession(),
      answers: {},
      rev: 1
    };
  }

  // mode: "open" (guests play any time, results shown later) or "live" (everyone together).
  function cleanSettings(raw, base) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const winners = Number(src.winners);
    return {
      registration: typeof src.registration === 'boolean' ? src.registration : base.registration,
      winners: src.winners != null && src.winners !== '' && Number.isFinite(winners) ? Math.max(1, Math.min(10, Math.round(winners))) : base.winners,
      title: cleanText(src.title, 60) || base.title,
      mode: src.mode === 'open' || src.mode === 'live' ? src.mode : base.mode,
      names: typeof src.names === 'boolean' ? src.names : base.names,
      theme: src.theme === 'blue' || src.theme === 'classic' ? src.theme : base.theme,
      // how the results show draws each question: one chart for all, or a different one each time
      chart: ['auto', 'bars', 'donut', 'pie', 'dots'].includes(src.chart) ? src.chart : base.chart || 'auto'
    };
  }

  // Blank answers are dropped; "correct" follows the answer the host ticked (-1 if that one is blank).
  function cleanQuestions(raw) {
    if (!Array.isArray(raw)) throw fail(400, 'The questions are missing');
    const seen = new Set();
    return raw.slice(0, MAX_QUESTIONS).map(item => {
      const src = item && typeof item === 'object' ? item : {};
      let id = cleanText(src.id, 40).replace(/[^a-z0-9_-]/gi, '');
      if (!id || seen.has(id)) id = 'q-' + crypto.randomBytes(4).toString('hex');
      seen.add(id);
      const ticked = Number(src.correct);
      const options = [];
      let correct = -1;
      (Array.isArray(src.options) ? src.options : []).slice(0, 4).forEach((value, i) => {
        const text = cleanText(value, 80);
        if (!text) return;
        if (i === ticked) correct = options.length;
        options.push(text);
      });
      const seconds = Number(src.seconds);
      return {
        id,
        text: cleanText(src.text, 200),
        options,
        correct,
        seconds: Number.isFinite(seconds) ? Math.max(5, Math.min(120, Math.round(seconds))) : 20
      };
    });
  }

  function questionProblem(q) {
    if (!q.text) return 'needs a question';
    if (q.options.length < 2) return 'needs at least two answers';
    if (q.correct < 0) return 'needs the correct answer ticked';
    return '';
  }

  function normalizeQuiz(raw) {
    const base = defaultQuiz();
    if (!raw || typeof raw !== 'object') return base;
    const saved = raw.settings && typeof raw.settings === 'object' ? { ...raw.settings } : {};
    const older = typeof saved.mode !== 'string';   // saved before the quiz had two ways to play
    if (older && saved.title === 'Wedding Quiz') delete saved.title;
    const quiz = {
      settings: cleanSettings(saved, base.settings),
      sample: raw.sample === true,
      questions: raw.sample === true || !Array.isArray(raw.questions) ? base.questions : cleanQuestions(raw.questions),
      session: base.session,
      answers: {},
      rev: Number.isFinite(Number(raw.rev)) ? Number(raw.rev) : 1
    };
    const sess = raw.session && typeof raw.session === 'object' ? raw.session : {};
    if (older && ['lobby', 'question', 'scores', 'ended'].includes(sess.status)) quiz.settings.mode = 'live';
    const allowed = quiz.settings.mode === 'open' ? OPEN_STATES : LIVE_STATES;
    if (allowed.includes(sess.status)) {
      const index = Number(sess.index);
      quiz.session = {
        status: sess.status,
        index: Number.isInteger(index) && index >= -1 && index < quiz.questions.length ? index : -1,
        opensAt: Number(sess.opensAt) || 0,
        closesAt: Number(sess.closesAt) || 0
      };
      if (quiz.session.status === 'question' && quiz.session.index < 0) quiz.session = base.session;
      if (quiz.session.status === 'show') {
        const show = sess.show && typeof sess.show === 'object' ? sess.show : {};
        const step = Number(show.step);
        quiz.session.show = {
          step: Number.isInteger(step) ? Math.max(0, Math.min(quiz.questions.length * 2 + 2, step)) : 0,
          at: Number(show.at) || Date.now(),
          auto: show.auto === true
        };
      }
    }
    if (raw.answers && typeof raw.answers === 'object') {
      for (const q of quiz.questions) {
        const bucket = raw.answers[q.id];
        if (!bucket || typeof bucket !== 'object') continue;
        const kept = {};
        for (const guestId of Object.keys(bucket)) {
          const a = bucket[guestId];
          if (!a || typeof a !== 'object') continue;
          const at = Math.max(0, Number(a.at) || 0);
          if (Number.isInteger(a.c) && a.c >= 0) {
            kept[guestId] = { at, c: a.c, ms: Math.max(0, Number(a.ms) || 0), ok: a.ok === true, pts: Math.max(0, Number(a.pts) || 0) };
          } else if (at) {
            kept[guestId] = { at };   // opened the question, no answer (yet)
          }
        }
        quiz.answers[q.id] = kept;
      }
    }
    return quiz;
  }

  // ---------- storage ----------
  function store(id) {
    let s = stores.get(id);
    if (!s) {
      const dir = projectDir(id);
      const saved = readJson(path.join(dir, 'guests.json'), null);
      const guests = saved && Array.isArray(saved.guests)
        ? saved.guests.filter(g => g && typeof g.id === 'string' && typeof g.token === 'string' && typeof g.name === 'string')
        : [];
      s = { id, guests, quiz: normalizeQuiz(readJson(path.join(dir, 'quiz.json'), null)), byToken: new Map(), byId: new Map(), timers: {}, memo: null };
      for (const guest of guests) {
        s.byToken.set(guest.token, guest);
        s.byId.set(guest.id, guest);
      }
      stores.set(id, s);
    }
    return s;
  }

  function write(s, kind) {
    try {
      const dir = projectDir(s.id);
      if (!fs.existsSync(dir)) return; // the project was deleted
      if (kind === 'guests') writeJson(path.join(dir, 'guests.json'), { guests: s.guests });
      else writeJson(path.join(dir, 'quiz.json'), s.quiz);
    } catch (err) {
      console.error(`Could not save ${kind} for ${s.id}: ${err.message}`);
    }
  }

  function persist(s, kind) {
    if (s.timers[kind]) return;
    s.timers[kind] = setTimeout(() => {
      s.timers[kind] = null;
      write(s, kind);
    }, SAVE_DELAY_MS);
  }

  function flush() {
    for (const s of stores.values()) {
      for (const kind of ['guests', 'quiz']) {
        if (!s.timers[kind]) continue;
        clearTimeout(s.timers[kind]);
        s.timers[kind] = null;
        write(s, kind);
      }
    }
  }

  // Called around project create/select/delete so nothing stale stays in memory.
  function reset() {
    flush();
    stores.clear();
    active = { id: null, name: '', at: 0 };
    eventCache = { id: null, at: 0, value: null };
  }

  function touch(s) {
    s.quiz.rev = (s.quiz.rev || 0) + 1;
    s.memo = null;
    persist(s, 'quiz');
  }

  // ---------- guests ----------
  function guestByToken(s, token) {
    return typeof token === 'string' && token ? s.byToken.get(token) || null : null;
  }

  function uniqueName(s, name, ownId) {
    const taken = new Set(s.guests.filter(g => g.id !== ownId).map(g => g.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let n = 2; n < 1000; n += 1) {
      const candidate = `${name.slice(0, 34)} (${n})`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
    return name;
  }

  function allowSignUp(ip) {
    const now = Date.now();
    const recent = (signUps.get(ip) || []).filter(at => now - at < SIGN_UP_WINDOW_MS);
    if (recent.length >= SIGN_UPS_PER_DEVICE) throw fail(429, 'Too many sign-ins from this device. Please wait a few minutes');
    recent.push(now);
    signUps.set(ip, recent);
  }

  function register(s, body, ip, hostRequest) {
    const name = cleanText(body.name, 40).replace(/\s+/g, ' ');
    if (name.length < 2 || !/\p{L}/u.test(name)) throw fail(400, 'Please enter your name');
    if (isBlockedText(name)) throw fail(400, 'Please enter your real name');
    const phone = String(body.phone || '').replace(/[^0-9+ ()-]/g, '').trim().slice(0, 24);
    let guest = guestByToken(s, body.token);
    if (guest) {
      guest.name = uniqueName(s, name, guest.id);
      if (phone) guest.phone = phone;
    } else {
      if (s.guests.length >= MAX_GUESTS) throw fail(429, 'The guest list is full. Please ask the host');
      if (!hostRequest) allowSignUp(ip);
      guest = {
        id: 'g-' + crypto.randomBytes(5).toString('hex'),
        token: crypto.randomBytes(24).toString('hex'),
        name: uniqueName(s, name, null),
        phone,
        at: Date.now()
      };
      s.guests.push(guest);
      s.byToken.set(guest.token, guest);
      s.byId.set(guest.id, guest);
    }
    persist(s, 'guests');
    touch(s);
    return guest;
  }

  function removeGuest(s, id) {
    const guest = s.byId.get(String(id || ''));
    if (!guest) throw fail(404, 'Guest not found');
    s.guests = s.guests.filter(g => g !== guest);
    s.byId.delete(guest.id);
    s.byToken.delete(guest.token);
    persist(s, 'guests');
  }

  // Used by server.js before a guest note is accepted.
  function guestForNote(body, hostRequest) {
    if (hostRequest) return null;
    const s = store(activeId());
    const guest = guestByToken(s, body && body.guestToken);
    if (!guest && s.quiz.settings.registration) throw fail(401, 'Please sign in with your name first');
    return guest;
  }

  // ---------- running the quiz ----------
  // Two ways to play. "live": everyone answers each question together and the host moves
  // on. "open": guests play on their own phones whenever they like, each question with
  // its own timer per guest, and the answers are shown afterwards as a results show.
  function phaseOf(sess, now) {
    if (sess.status !== 'question') return sess.status;
    if (now < sess.opensAt) return 'ready';
    if (now < sess.closesAt) return 'open';
    return 'reveal';
  }

  function openQuestion(s, index) {
    const q = s.quiz.questions[index];
    const now = Date.now();
    delete s.quiz.answers[q.id];
    s.quiz.session = { status: 'question', index, opensAt: now + READY_MS, closesAt: now + READY_MS + q.seconds * 1000 };
  }

  function requireReady(quiz) {
    if (!quiz.questions.length) throw fail(400, 'Add at least one question first');
    const bad = quiz.questions.findIndex(q => questionProblem(q));
    if (bad >= 0) throw fail(400, `Question ${bad + 1} ${questionProblem(quiz.questions[bad])}`);
  }

  // The results show: an opening, then each question twice (how the room answered, then
  // the correct answer), then the highlights and the winners.
  function showStep(quiz, step) {
    const n = quiz.questions.length;
    if (step <= 0) return { kind: 'intro', index: -1 };
    if (step <= n * 2) return { kind: step % 2 ? 'votes' : 'answer', index: Math.floor((step - 1) / 2) };
    return { kind: step === n * 2 + 1 ? 'highlights' : 'final', index: -1 };
  }

  // Where the show is right now. With automatic play on, it moves on by the server's clock.
  function showNow(quiz, now) {
    const saved = quiz.session.show || { step: 0, at: now, auto: false };
    const last = quiz.questions.length * 2 + 2;
    let step = Math.max(0, Math.min(last, saved.step));
    let since = saved.at;
    if (saved.auto) {
      while (step < last) {
        const length = SHOW_MS[showStep(quiz, step).kind];
        if (now < since + length) break;
        since += length;
        step += 1;
      }
    }
    const info = showStep(quiz, step);
    const auto = saved.auto === true;
    return { step, last, since, auto, nextAt: auto && step < last ? since + SHOW_MS[info.kind] : 0, kind: info.kind, index: info.index };
  }

  function hostAction(s, body) {
    const quiz = s.quiz;
    const sess = quiz.session;
    const now = Date.now();
    const phase = phaseOf(sess, now);
    const action = body && body.action;
    const open = quiz.settings.mode === 'open';
    const liveOnly = () => {
      if (open) throw fail(409, 'This quiz is set up for guests to play any time. Change how it is played in the settings');
    };
    const openOnly = () => {
      if (!open) throw fail(409, 'This quiz is set up to be played live. Change how it is played in the settings');
    };

    if (action === 'save') {
      if (body.settings) {
        const next = cleanSettings(body.settings, quiz.settings);
        if (next.mode !== quiz.settings.mode && sess.status !== 'idle') throw fail(409, 'Reset the quiz before changing how it is played');
        quiz.settings = next;
      }
      if (body.questions) {
        if (sess.status !== 'idle' && sess.status !== 'lobby') throw fail(409, 'Reset the quiz before changing the questions');
        quiz.questions = cleanQuestions(body.questions);
        quiz.sample = false;
        quiz.answers = {};
      }
    } else if (action === 'lobby') {
      liveOnly();
      if (sess.status !== 'idle') throw fail(409, 'The quiz is already running');
      quiz.session = { ...idleSession(), status: 'lobby' };
    } else if (action === 'start' || action === 'next') {
      liveOnly();
      let index = 0;
      if (action === 'start') {
        if (sess.status !== 'idle' && sess.status !== 'lobby') throw fail(409, 'The quiz is already running. Reset it to start again');
      } else {
        if (phase !== 'reveal' && phase !== 'scores') throw fail(409, 'Wait for this question to finish first');
        index = sess.index + 1;
      }
      requireReady(quiz);
      if (index >= quiz.questions.length) throw fail(409, 'That was the last question');
      if (action === 'start') quiz.answers = {};
      openQuestion(s, index);
    } else if (action === 'reveal') {
      liveOnly();
      if (phase !== 'open' && phase !== 'ready') throw fail(409, 'There is no open question to close');
      sess.closesAt = now;
      if (sess.opensAt > now) sess.opensAt = now;
    } else if (action === 'scores') {
      liveOnly();
      if (phase !== 'reveal') throw fail(409, 'Show the answer first');
      quiz.session = { ...sess, status: 'scores' };
    } else if (action === 'end') {
      liveOnly();
      if (sess.status === 'idle' || sess.status === 'lobby') throw fail(409, 'The quiz has not started yet');
      quiz.session = { ...sess, status: 'ended' };
    } else if (action === 'open') {
      openOnly();
      if (sess.status === 'play') throw fail(409, 'The quiz is already open');
      if (sess.status === 'show') throw fail(409, 'Leave the results show first');
      requireReady(quiz);
      if (sess.status === 'idle') quiz.answers = {};
      quiz.session = { ...idleSession(), status: 'play' };
    } else if (action === 'close') {
      openOnly();
      if (sess.status !== 'play') throw fail(409, 'The quiz is not open');
      quiz.session = { ...idleSession(), status: 'closed' };
    } else if (action === 'show') {
      openOnly();
      if (sess.status === 'show') throw fail(409, 'The results show is already running');
      if (sess.status !== 'play' && sess.status !== 'closed') throw fail(409, 'Open the quiz to guests first');
      quiz.session = { ...idleSession(), status: 'show', show: { step: 0, at: now, auto: false } };
    } else if (action === 'show-next' || action === 'show-back' || action === 'show-auto' || action === 'show-exit') {
      if (sess.status !== 'show') throw fail(409, 'The results show is not running');
      if (action === 'show-exit') {
        quiz.session = { ...idleSession(), status: 'closed' };
      } else {
        const at = showNow(quiz, now);
        let step = at.step;
        // "from" is the step the host was looking at, so a double press moves one step only.
        const seen = Number.isInteger(body.from) ? body.from : at.step;
        if (seen === at.step) {
          if (action === 'show-next') step = Math.min(at.last, step + 1);
          if (action === 'show-back') step = Math.max(0, step - 1);
        }
        sess.show = { step, at: step === at.step && action !== 'show-auto' ? at.since : now, auto: action === 'show-auto' ? !at.auto : at.auto };
      }
    } else if (action === 'reset') {
      quiz.answers = {};
      quiz.session = idleSession();
    } else if (action === 'remove-guest') {
      removeGuest(s, body.id);
    } else {
      throw fail(400, 'Unknown quiz action');
    }
    touch(s);
  }

  // Where one guest is in a play-any-time quiz. Questions come in order, one at a time.
  // marks: one letter per question (a answered, m missed, c running now, - not opened).
  function progress(s, guest, now) {
    const quiz = s.quiz;
    const out = { done: 0, answered: 0, current: -1, next: -1, last: null, marks: '' };
    quiz.questions.forEach((q, i) => {
      const a = (quiz.answers[q.id] || {})[guest.id];
      if (!a) {
        if (out.next < 0) out.next = i;
        out.marks += '-';
      } else if (typeof a.c === 'number') {
        out.done += 1;
        out.answered += 1;
        out.last = { index: i, answered: true };
        out.marks += 'a';
      } else if (now < a.at + q.seconds * 1000) {
        out.current = i;
        out.marks += 'c';
      } else {
        out.done += 1;
        out.last = { index: i, answered: false };
        out.marks += 'm';
      }
    });
    if (out.current >= 0) out.next = -1;
    out.finished = out.current < 0 && out.next < 0;
    return out;
  }

  // A guest opens their next question: its timer starts now, for this guest only.
  function play(s, guest) {
    const quiz = s.quiz;
    const status = quiz.session.status;
    if (quiz.settings.mode !== 'open' || status === 'idle') throw fail(409, 'The quiz has not opened yet');
    if (status !== 'play') throw fail(409, 'The quiz has closed');
    const now = Date.now();
    const at = progress(s, guest, now);
    if (at.current >= 0 || at.next < 0) return;   // a question is already running, or all are done
    const q = quiz.questions[at.next];
    (quiz.answers[q.id] || (quiz.answers[q.id] = {}))[guest.id] = { at: now };
    touch(s);
  }

  function answer(s, guest, body) {
    const now = Date.now();
    const quiz = s.quiz;
    const sess = quiz.session;
    const choice = body ? body.choice : null;
    let q = null;
    let startedAt = 0;
    if (quiz.settings.mode === 'open') {
      if (sess.status !== 'play') throw fail(409, sess.status === 'idle' ? 'The quiz has not opened yet' : 'The quiz has closed');
      q = quiz.questions.find(item => item.id === (body && body.questionId)) || null;
      const mine = q && (quiz.answers[q.id] || {})[guest.id];
      if (!mine) throw fail(409, 'That question is not open on this phone');
      if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) throw fail(400, 'Pick one of the answers');
      if (typeof mine.c === 'number') return;   // the first answer counts
      if (now > mine.at + q.seconds * 1000 + GRACE_MS) throw fail(409, 'Time ran out for this question');
      startedAt = mine.at;
    } else {
      q = sess.status === 'question' ? quiz.questions[sess.index] : null;
      if (!q || !body || body.questionId !== q.id) throw fail(409, 'That question has closed');
      if (now < sess.opensAt) throw fail(409, 'The question has not opened yet');
      // No late answers: from this moment the correct answer is on show.
      if (now >= sess.closesAt) throw fail(409, 'Time is up for this question');
      if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) throw fail(400, 'Pick one of the answers');
      if ((quiz.answers[q.id] || {})[guest.id]) return;   // the first answer counts
      startedAt = sess.opensAt;
    }
    const limit = q.seconds * 1000;
    const ms = Math.max(0, Math.min(limit, now - startedAt));
    const ok = choice === q.correct;
    // A correct answer scores 500 to 1000: the faster, the more.
    (quiz.answers[q.id] || (quiz.answers[q.id] = {}))[guest.id] = { at: startedAt, c: choice, ms, ok, pts: ok ? 500 + Math.round(500 * (1 - ms / limit)) : 0 };
    touch(s);
  }

  // ---------- results ----------
  // An entry without a choice means the guest opened the question and has not answered.
  function stats(s) {
    if (s.memo && s.memo.rev === s.quiz.rev) return s.memo;
    const totals = new Map();
    for (const q of s.quiz.questions) {
      const bucket = s.quiz.answers[q.id];
      if (!bucket) continue;
      for (const guestId of Object.keys(bucket)) {
        const a = bucket[guestId];
        if (typeof a.c !== 'number' || !s.byId.has(guestId)) continue;
        const t = totals.get(guestId) || { points: 0, correct: 0, ms: 0 };
        t.points += a.pts;
        if (a.ok) {
          t.correct += 1;
          t.ms += a.ms;
        }
        totals.set(guestId, t);
      }
    }
    const board = [...totals.entries()]
      .map(([id, t]) => ({ id, name: s.byId.get(id).name, phone: s.byId.get(id).phone || '', ...t }))
      .sort((a, b) => b.points - a.points || a.ms - b.ms || a.name.localeCompare(b.name));
    const rank = new Map();
    board.forEach((row, i) => rank.set(row.id, i + 1));
    s.memo = { rev: s.quiz.rev, board, rank, perQuestion: new Map() };
    return s.memo;
  }

  function questionStats(s, q) {
    const memo = stats(s);
    let result = memo.perQuestion.get(q.id);
    if (!result) {
      const bucket = s.quiz.answers[q.id] || {};
      const counts = q.options.map(() => 0);
      const voters = q.options.map(() => []);
      const correct = [];
      let answered = 0;
      let missed = 0;
      for (const guestId of Object.keys(bucket)) {
        const guest = s.byId.get(guestId);
        if (!guest) continue;
        const a = bucket[guestId];
        if (typeof a.c !== 'number') {
          missed += 1;
          continue;
        }
        answered += 1;
        if (counts[a.c] !== undefined) {
          counts[a.c] += 1;
          voters[a.c].push({ name: guest.name, ms: a.ms });
        }
        if (a.ok) correct.push({ id: guestId, name: guest.name, phone: guest.phone || '', ms: a.ms });
      }
      correct.sort((a, b) => a.ms - b.ms);
      const place = new Map();
      correct.forEach((row, i) => place.set(row.id, i + 1));
      // Names beside each answer, the quickest first.
      result = { counts, answered, missed, correct, place, voters: voters.map(list => list.sort((a, b) => a.ms - b.ms).map(v => v.name)) };
      memo.perQuestion.set(q.id, result);
    }
    return result;
  }

  // How many guests have started and finished a play-any-time quiz.
  function participation(s, now) {
    const quiz = s.quiz;
    const list = quiz.questions;
    let playing = 0;
    let finished = 0;
    let answers = 0;
    if (list.length) {
      const first = quiz.answers[list[0].id] || {};
      for (const id of Object.keys(first)) if (s.byId.has(id)) playing += 1;
      const lastQ = list[list.length - 1];
      const last = quiz.answers[lastQ.id] || {};
      for (const id of Object.keys(last)) {
        if (!s.byId.has(id)) continue;
        if (typeof last[id].c === 'number' || now >= last[id].at + lastQ.seconds * 1000) finished += 1;
      }
    }
    for (const q of list) answers += questionStats(s, q).answered;
    return { playing, finished, answers };
  }

  function highlights(s) {
    const quiz = s.quiz;
    const memo = stats(s);
    let fastest = null;
    const perQuestion = quiz.questions.map((q, index) => {
      const st = questionStats(s, q);
      const top = st.correct[0];
      if (top && (!fastest || top.ms < fastest.ms)) fastest = { name: top.name, ms: top.ms, index };
      return { answered: st.answered, correct: st.correct.length, pct: st.answered ? Math.round(st.correct.length / st.answered * 100) : 0 };
    });
    let toughest = null;
    perQuestion.forEach((row, index) => {
      if (row.answered && (!toughest || row.pct < toughest.pct)) toughest = { index, pct: row.pct };
    });
    return {
      perQuestion,
      fastest,
      toughest,
      perfect: quiz.questions.length ? memo.board.filter(row => row.correct === quiz.questions.length).length : 0,
      best: memo.board.reduce((most, row) => Math.max(most, row.correct), 0)
    };
  }

  function boardRows(memo, isHost, limit) {
    return memo.board.slice(0, limit).map(row => (isHost
      ? { name: row.name, points: row.points, correct: row.correct, phone: row.phone }
      : { name: row.name, points: row.points, correct: row.correct }));
  }

  // What each kind of window is allowed to see. Guests and the big screen never get a
  // correct answer, the counts or the scores before that part has been shown.
  function viewLive(s, role, guest, out) {
    const quiz = s.quiz;
    const sess = quiz.session;
    const status = out.status;
    const isHost = role === 'host';
    const q = sess.status === 'question' ? quiz.questions[sess.index] : null;
    const revealed = status === 'reveal' || status === 'scores' || status === 'ended';
    const memo = stats(s);
    let qs = null;
    if (q) {
      qs = questionStats(s, q);
      out.opensAt = sess.opensAt;
      out.closesAt = sess.closesAt;
      out.question = { id: q.id, text: q.text, options: q.options, seconds: q.seconds };
      out.answered = qs.answered;
      if (status === 'reveal' || isHost) {
        out.correct = q.correct;
        out.counts = qs.counts;
        out.correctCount = qs.correct.length;
        out.winners = qs.correct.slice(0, isHost ? 30 : quiz.settings.winners)
          .map(row => (isHost ? { name: row.name, ms: row.ms, phone: row.phone } : { name: row.name, ms: row.ms }));
      }
    }
    if (revealed || isHost) out.leaderboard = boardRows(memo, isHost, isHost ? 200 : 10);
    if (role !== 'guest') return;
    out.me = null;
    if (!guest) return;
    const me = { id: guest.id, name: guest.name };
    if (revealed) {
      const row = memo.board[(memo.rank.get(guest.id) || 0) - 1];
      me.rank = memo.rank.get(guest.id) || null;
      me.of = memo.board.length;
      me.points = row ? row.points : 0;
    }
    if (q) {
      const a = (quiz.answers[q.id] || {})[guest.id];
      me.choice = a && typeof a.c === 'number' ? a.c : null;
      if (me.choice != null) me.ms = a.ms;
      if (me.choice != null && status === 'reveal') {
        me.ok = a.ok;
        me.pts = a.pts;
        me.place = qs.place.get(guest.id) || null;
      }
    }
    out.me = me;
  }

  function viewOpen(s, role, guest, out, now) {
    const quiz = s.quiz;
    const isHost = role === 'host';
    const memo = stats(s);
    const part = participation(s, now);
    out.index = -1;
    out.isLast = false;
    out.playing = part.playing;
    out.finished = part.finished;
    out.answers = part.answers;
    const step = out.status === 'show' ? showNow(quiz, now) : null;
    if (step) out.show = { step: step.step, last: step.last, kind: step.kind, index: step.index, auto: step.auto, since: step.since, nextAt: step.nextAt };
    const q = step && step.index >= 0 ? quiz.questions[step.index] : null;
    const answerShown = !!q && step.kind === 'answer';
    const final = !!step && step.kind === 'final';
    if (q) {
      const qs = questionStats(s, q);
      out.index = step.index;
      out.question = { id: q.id, text: q.text, options: q.options, seconds: q.seconds };
      if (role !== 'guest') {
        out.answered = qs.answered;
        out.counts = qs.counts;
        if (quiz.settings.names) out.voters = qs.voters.map(list => ({ names: list.slice(0, VOTER_NAMES), more: Math.max(0, list.length - VOTER_NAMES) }));
      }
      if (answerShown) {
        out.correct = q.correct;
        if (role !== 'guest') {
          out.correctCount = qs.correct.length;
          out.winners = qs.correct.slice(0, 3).map(row => ({ name: row.name, ms: row.ms }));
        }
      }
    }
    if (step && step.kind === 'highlights' && role !== 'guest') out.highlights = highlights(s);
    if (final || isHost) out.leaderboard = boardRows(memo, isHost, isHost ? 200 : 10);
    if (isHost) {
      // The MC's sheet: who chose what, for every question.
      out.breakdown = quiz.questions.map(item => {
        const st = questionStats(s, item);
        return {
          answered: st.answered,
          missed: st.missed,
          counts: st.counts,
          voters: st.voters.map(list => list.slice(0, 300)),
          fastest: st.correct.slice(0, 5).map(row => ({ name: row.name, ms: row.ms, phone: row.phone }))
        };
      });
    }
    if (role !== 'guest') return;
    out.me = null;
    if (!guest) return;
    const at = progress(s, guest, now);
    const me = { id: guest.id, name: guest.name, done: at.done, answered: at.answered, finished: at.finished, last: at.last, marks: at.marks };
    if (out.status === 'play' && at.current >= 0) {
      const mine = quiz.questions[at.current];
      const started = quiz.answers[mine.id][guest.id].at;
      out.index = at.current;
      out.question = { id: mine.id, text: mine.text, options: mine.options, seconds: mine.seconds };
      out.opensAt = started;
      out.closesAt = started + mine.seconds * 1000;
    }
    if (q) {
      // Results show: this guest's own answer to the question on the screen.
      const a = (quiz.answers[q.id] || {})[guest.id];
      me.choice = a && typeof a.c === 'number' ? a.c : null;
      if (answerShown && me.choice != null) {
        me.ok = a.ok;
        me.pts = a.pts;
        me.ms = a.ms;
      }
    }
    if (final) {
      const row = memo.board[(memo.rank.get(guest.id) || 0) - 1];
      me.rank = memo.rank.get(guest.id) || null;
      me.of = memo.board.length;
      me.points = row ? row.points : 0;
      me.correct = row ? row.correct : 0;
    }
    out.me = me;
  }

  function view(s, role, guest) {
    const now = Date.now();
    const quiz = s.quiz;
    const sess = quiz.session;
    const out = {
      ok: true,
      now,
      rev: quiz.rev,
      status: phaseOf(sess, now),
      mode: quiz.settings.mode,
      theme: quiz.settings.theme,
      chart: quiz.settings.chart || 'auto',
      title: quiz.settings.title,
      event: eventInfo(s.id),
      total: quiz.questions.length,
      index: sess.index,
      isLast: sess.index >= quiz.questions.length - 1,
      players: s.guests.length,
      prizes: quiz.settings.winners
    };
    if (quiz.settings.mode === 'open') viewOpen(s, role, guest, out, now);
    else viewLive(s, role, guest, out);
    if (role !== 'guest' && (out.status === 'idle' || out.status === 'lobby')) out.names = s.guests.slice(-36).map(g => g.name);
    if (role === 'host') {
      out.settings = quiz.settings;
      out.sample = quiz.sample === true;
      out.questions = quiz.questions;
      out.problems = quiz.questions.map(questionProblem);
      out.guestList = s.guests.map(g => ({ id: g.id, name: g.name, phone: g.phone || '', at: g.at }));
    }
    return out;
  }

  // ---------- routes ----------
  function clientAddress(req) {
    let address = String((req.socket && req.socket.remoteAddress) || '');
    if (address.startsWith('::ffff:')) address = address.slice(7);
    return address;
  }

  async function handle(req, res, url, hostRequest) {
    const route = url.pathname;
    if (route === '/quiz.html' && req.method === 'GET' && !hostRequest && url.searchParams.get('view') === 'host') {
      res.writeHead(302, { Location: '/quiz.html', 'Cache-Control': 'no-store' });
      res.end();
      return true;
    }
    if (req.method !== 'POST') return false;

    if (route === '/api/guest-access') {
      const body = await readBody(req);
      const s = store(activeId());
      const guest = guestByToken(s, body.token);
      send(res, req, 200, {
        ok: true,
        now: Date.now(),
        registration: s.quiz.settings.registration,
        quiz: phaseOf(s.quiz.session, Date.now()),
        event: eventInfo(s.id),
        guest: guest ? { id: guest.id, name: guest.name } : null
      });
      return true;
    }

    if (route === '/api/guest-register') {
      const body = await readBody(req);
      const s = store(activeId());
      const guest = register(s, body, clientAddress(req), hostRequest);
      send(res, req, 200, { ok: true, guest: { id: guest.id, name: guest.name }, token: guest.token });
      return true;
    }

    if (route === '/api/quiz/state') {
      const body = await readBody(req);
      const role = body.role === 'host' ? 'host' : body.role === 'screen' ? 'screen' : 'guest';
      if (role === 'host' && !hostRequest) throw fail(403, 'Quiz controls are available only on the host computer');
      const s = store(activeId());
      send(res, req, 200, view(s, role, role === 'guest' ? guestByToken(s, body.token) : null));
      return true;
    }

    // play: open my next question (play-any-time quiz). answer: my answer to a question.
    if (route === '/api/quiz/play' || route === '/api/quiz/answer') {
      const body = await readBody(req);
      const s = store(activeId());
      const guest = guestByToken(s, body.token);
      if (!guest) throw fail(401, 'Please sign in with your name first');
      if (route === '/api/quiz/play') play(s, guest);
      else answer(s, guest, body);
      send(res, req, 200, view(s, 'guest', guest));
      return true;
    }

    if (route === '/api/quiz/host') {
      if (!hostRequest) throw fail(403, 'Quiz controls are available only on the host computer');
      const body = await readBody(req);
      const s = store(activeId());
      hostAction(s, body);
      send(res, req, 200, view(s, 'host', null));
      return true;
    }

    return false;
  }

  process.on('exit', flush);

  return { handle, guestForNote, flush, reset };
};
