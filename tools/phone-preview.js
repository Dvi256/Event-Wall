'use strict';

// node tools/phone-preview.js
// Serve the control room and guest source files without the online adapter or
// real event data. Both views share one in-memory event until reset or exit.
const { randomUUID } = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const createQuiz = require('../quiz-server');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PHONE_PORT || 6811);
const project = { id: 'preview', name: 'Dvi Weds Uganda' };
const defaults = { names: project.name, date: '', moderation: true };
// Keep the preview's patch contract aligned with online/wall-online.js.
const SCAN_FIELDS = new Set([
  'showQr', 'qrItems', 'qrSourceCode', 'qrRhythm', 'qrBoardScale', 'qrBoardX', 'qrBoardY',
  'qrStyle', 'qrTitle', 'qrSubtitle', 'qrShowSeconds', 'qrRestSeconds', 'qrStartedAt',
  'lowerThirdPhoto', 'lowerThirdPhotoEnabled', 'waNumber', 'tgHandle'
]);
const state = {
  project,
  projects: [project],
  cfg: { ...defaults },
  messages: [],
  updatedAt: new Date().toISOString()
};
let receipt = { sent: 0, hasPhoto: false };

async function readBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 16 * 1024 * 1024) {
      throw Object.assign(new Error('Preview request too large'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new SyntaxError();
  // The preview never needs a real phone number.
  delete body.phone;
  return body;
}

// The quiz module keeps its own running state. Give it fresh fixtures on each
// reset and discard persistence requests, including its final flush on exit.
const quiz = createQuiz({
  loadRegistry: () => [project],
  activeProject: projects => projects[0],
  projectDir: () => __dirname,
  stateFile: () => 'state.json',
  readJson(file) {
    switch (path.basename(file)) {
      case 'state.json': return state;
      case 'guests.json': return { guests: [{ id: 'preview', name: 'Alex', token: 'preview', at: Date.now() }] };
      case 'quiz.json': return { sample: true, settings: { mode: 'open' }, session: { status: 'play' } };
    }
  },
  writeJson() {},
  cleanText: (value, limit) => String(value || '').trim().slice(0, limit),
  isBlockedText: () => false,
  baseUrl: () => 'http://127.0.0.1:' + server.address().port,
  readBody
});

const pages = new Map([
  ['/phone', 'tools/phone-preview.html'],
  ['/studio.html', 'studio.html'],
  ['/studio.js', 'studio.js'],
  ['/scan-board.js', 'scan-board.js'],
  ['/scan-code.js', 'scan-code.js'],
  ['/scan-settings.js', 'scan-settings.js'],
  ['/preview-selfie.png', 'tools/preview-selfie.png'],
  ['/', 'Wedding Message Wall.dc.html'],
  ['/quiz.html', 'quiz.html'],
  ['/quiz.js', 'quiz.js'],
  ['/brand.js', 'brand.js'],
  ['/guest-gate.js', 'guest-gate.js'],
  ['/support.js', 'support.js']
]);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

// Only swap the camera source in the preview response. The real canvas capture,
// gallery picker, image framing and send handlers still run in the guest page.
function previewCamera(html) {
  const start = html.indexOf('  setVideo = ');
  const end = html.indexOf('  closeCam = ', start);
  if (start < 0 || end < 0) throw new Error('Guest camera source has changed');
  const sample = `
  openCam = () => this.setState({ camOpen: true, camShot: null, camReady: false, camError: '' });
  setVideo = image => {
    this.videoEl = image;
    if (!image) return;
    image.onload = image.onerror = () => {
      if (image !== this.videoEl) return;
      this.setState({
        camReady: !!image.naturalWidth,
        camError: image.naturalWidth ? '' : 'Sample photo unavailable. Choose an image from this device.'
      });
    };
    image.src = '/preview-selfie.png';
  };

`;
  const source = (html.slice(0, start) + sample + html.slice(end))
    .replace('Open the front camera', 'Try the simulated camera')
    .replace('>Say cheese</div>', '>Simulated camera</div>')
    .replace('Starting camera...', 'Loading sample photo…')
    .replace(/<video ref="{{ setVideo }}"[^>]*><\/video>/,
      '<img ref="{{ setVideo }}" alt="Sample selfie" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)">')
    .replace('>Take photo</button>', `>Take photo</button>
            <button type="button" onClick="{{ pickFile }}" style="border:1px solid rgba(203,185,142,.4);background:transparent;color:#cbb98e;font:inherit;padding:12px 18px;border-radius:12px;cursor:pointer">Choose file</button>`)
    .replaceAll('v.videoWidth', 'v.naturalWidth')
    .replaceAll('v.videoHeight', 'v.naturalHeight')
    .replace('retakePhoto = () => this.setState({ camShot: null });', 'retakePhoto = () => this.openCam();')
    .replace(' capture="user"', '');
  if (source.includes('getUserMedia') || !source.includes('<img ref="{{ setVideo }}"')) {
    throw new Error('Could not prepare simulated camera');
  }
  return source;
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function addNote(raw, guest) {
  const image = value => typeof value === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(value) ? value : null;
  const text = String(raw.text || '').trim().slice(0, 240);
  const inkImg = raw.channel === 'pen' ? image(raw.inkImg) : null;
  if (!['pen', 'type', 'whatsapp', 'telegram'].includes(raw.channel) || !(raw.channel === 'pen' ? inkImg : text)) {
    throw Object.assign(new Error('Please write a message first'), { statusCode: 400 });
  }
  const selfie = image(raw.selfie);
  const message = {
    id: randomUUID(), ts: Date.now(), status: state.cfg.moderation===false ? 'live' : 'pending',
    name: String(raw.name || guest?.name || 'A guest').trim().slice(0, 40),
    channel: raw.channel, text: inkImg ? null : text, inkImg, selfie,
    selfieCrops: selfie ? raw.selfieCrops : null,
    tint: Math.min(5, Math.max(0, Math.round(raw.tint) || 0)),
    rot: Math.min(2, Math.max(-2, Number(raw.rot) || 0)),
    inkHex: /^#[0-9a-f]{6}$/i.test(raw.inkHex) ? raw.inkHex : '#1b2a4a',
    font: ["'Dancing Script', cursive", "'Cormorant Garamond', serif"].includes(raw.font) ? raw.font : "'Caveat', cursive",
    fontStyle: raw.fontStyle === 'italic' ? 'italic' : 'normal'
  };
  state.messages.push(message);
  state.updatedAt = new Date().toISOString();
  receipt = { sent: receipt.sent + 1, hasPhoto: !!selfie };
  return message;
}

function moderate({ action, id }) {
  if (!['approve', 'approve-all', 'delete'].includes(action)) {
    throw Object.assign(new Error('Unknown message action'), { statusCode: 400 });
  }
  const selected = state.messages.filter(m => action === 'approve-all' ? m.status === 'pending' : m.id === id);
  if (!selected.length && action !== 'approve-all') {
    throw Object.assign(new Error('Message not found'), { statusCode: 404 });
  }
  if (action === 'delete') state.messages = state.messages.filter(m => m.id !== id);
  else for (const message of selected) message.status = 'live';
  state.updatedAt = new Date().toISOString();
  return { ...state, action, affectedIds: selected.map(m => m.id) };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "connect-src 'self'");
  res.setHeader('Permissions-Policy', 'camera=()');
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const route = url.pathname;
    if (req.method === 'POST' && req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) {
      return json(res, 403, { error: 'Preview requests must come from the local page' });
    }
    // The local studio needs the quiz host view. Guest notes still require a
    // registered preview token when registration is enabled.
    const studioRoute = ['/quiz.html', '/api/quiz/state', '/api/quiz/host'].includes(route);
    if (await quiz.handle(req, res, url, studioRoute)) return;
    if (req.method === 'GET' && ['/api/state', '/api/projects'].includes(route)) return json(res, 200, state);
    if (req.method === 'POST' && route === '/api/scan-board') {
      const { projectId, patch } = await readBody(req);
      if (projectId !== state.project.id) return json(res, 409, { error: 'The event changed. Reopen the scan board settings.' });
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length ||
          Object.keys(patch).some(k => !SCAN_FIELDS.has(k))) {
        return json(res, 400, { error: 'Invalid scan board settings' });
      }
      if (patch.qrItems !== undefined) {
        if (!patch.qrItems || typeof patch.qrItems !== 'object' || Array.isArray(patch.qrItems) ||
            Object.entries(patch.qrItems).some(([k, v]) => !['guest','whatsapp','telegram'].includes(k) || typeof v !== 'boolean')) {
          return json(res, 400, { error: 'Invalid scan board channels' });
        }
        patch.qrItems = { ...state.cfg.qrItems, ...patch.qrItems };
      }
      state.cfg = { ...state.cfg, ...patch };
      state.updatedAt = new Date(Math.max(Date.now(), Date.parse(state.updatedAt) + 1)).toISOString();
      return json(res, 200, state);
    }
    if (req.method === 'POST' && route === '/api/state') {
      // Design changes belong to this test session. A delayed save from the
      // desktop must never overwrite more recent guest notes or approvals.
      const { cfg } = await readBody(req);
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return json(res, 400, { error: 'Missing settings' });
      state.cfg = { ...defaults, ...cfg };
      state.updatedAt = new Date().toISOString();
      return json(res, 200, state);
    }
    if (req.method === 'POST' && route === '/api/project') {
      return json(res, 400, { error: 'Only the sample event is available in the simulator.' });
    }
    if (req.method === 'GET' && route === '/api/preview/status') return json(res, 200, receipt);
    if (req.method === 'POST' && route === '/api/preview/reset') {
      quiz.reset();
      state.cfg = { ...defaults };
      state.messages = [];
      state.updatedAt = new Date().toISOString();
      receipt = { sent: 0, hasPhoto: false };
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && route === '/api/guest-message') {
      const body = await readBody(req);
      const guest = quiz.guestForNote(body, false);
      if (!body.message || typeof body.message !== 'object') return json(res, 400, { error: 'Missing message' });
      const submitted = addNote(body.message, guest);
      return json(res, 200, { ok: true, submitted, preview: receipt });
    }
    if (req.method === 'POST' && route === '/api/message-action') {
      return json(res, 200, moderate(await readBody(req)));
    }

    const file = /^\/logo\/[\w-]+\.svg$/.test(route) ? route.slice(1) : pages.get(route);
    if (!file || req.method !== 'GET') return json(res, 404, { error: 'Not found' });
    if (route === '/preview-selfie.png') {
      const image = await fs.readFile(path.join(root, file));
      res.writeHead(200, { 'Content-Type': 'image/png' });
      return res.end(image);
    }
    let source = await fs.readFile(path.join(root, file), 'utf8');
    if (route === '/studio.js') {
      source = source.replace('if (dwins.guest) return true;', "if (window.frameElement?.id === 'studio' || dwins.guest) return true;")
        .replace('Open the guest screen in a window of its own, for a tablet or a second display', 'Show the guest home screen in the simulated phone');
    }
    if (route === '/') {
      // Bypass the wall's offline cache so saving a design cannot persist
      // guest photos or revive them after a preview reset.
      const start = source.indexOf('  saveSoon(cfg, messages) {');
      const end = source.indexOf('  async bootServerSync()', start);
      if (start < 0 || end < 0) throw new Error('Wall persistence source has changed');
      source = source.slice(0,start) + '  saveSoon(cfg) { this.saveServerSoon(cfg, []); }\n\n' + source.slice(end);
      source = previewCamera(source)
        .replace('const raw = localStorage.getItem(this.KEY);', 'const raw = null;')
        .replace('Connected to the LED wall', 'Local preview mode')
        .replace('>Message sent</strong>', '>Preview complete</strong>')
        .replace('It is now in the Admin approval queue and will appear after approval.', 'Your note is waiting in the local Desktop Control queue. Nothing was sent to the live event.')
        .replace('It has been added to the LED display.', 'Added to the simulated wall only.')
        .replace('Sent to the host for a quick check — thank you!', 'Sent to Desktop Control in this preview only.')
        .replace('Delivered — waiting for host approval', 'Waiting for approval in this preview only.');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] + '; charset=utf-8' });
    res.end(source);
  } catch (error) {
    if (error.statusCode) return json(res, error.statusCode, { error: error.message });
    if (error instanceof SyntaxError) return json(res, 400, { error: 'Invalid JSON' });
    if (error.code === 'ENOENT') return json(res, 404, { error: 'Not found' });
    json(res, 500, { error: 'Preview unavailable' });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log('Guest phone preview at http://127.0.0.1:' + server.address().port + '/phone');
});
