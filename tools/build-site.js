// Builds the public GitHub Pages copy of the wall, the quiz and the control room into ./site
//
//   node tools/build-site.js
//
// Reads site-config.json ({ "supabaseUrl": "...", "supabaseKey": "..." }).
// Only the page files go into ./site: never guest notes, guest lists, photos or logs.
// Optional: WALL_SITE_CONFIG=<file> and WALL_SITE_OUT=<folder> for testing.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const configFile = path.resolve(process.env.WALL_SITE_CONFIG || path.join(root, 'site-config.json'));
const outDir = path.resolve(process.env.WALL_SITE_OUT || path.join(root, 'site'));

function fail(message) {
  console.error('Build stopped: ' + message);
  process.exit(1);
}

let config;
try {
  config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
} catch (err) {
  fail(`could not read ${configFile} (${err.message})`);
}

const supabaseUrl = String(config.supabaseUrl || '').trim().replace(/\/+$/, '');
const supabaseKey = String(config.supabaseKey || '').trim();
if (/PASTE/i.test(supabaseUrl + supabaseKey)) fail('fill in site-config.json with your Supabase Project URL and publishable key first');
if (!/^https?:\/\/[^\s/]+$/.test(supabaseUrl)) fail('supabaseUrl should look like https://abcd1234.supabase.co');
if (!supabaseKey) fail('supabaseKey is empty: paste the anon / publishable key');

// The pages are public, so a secret key must never end up in them.
if (/^sb_secret_/.test(supabaseKey)) fail('that is a SECRET key. Use the publishable (or anon) key instead.');
if (/^eyJ/.test(supabaseKey)) {
  try {
    const payload = JSON.parse(Buffer.from(supabaseKey.split('.')[1], 'base64url').toString('utf8'));
    if (payload.role && payload.role !== 'anon') fail(`that key has role "${payload.role}". Use the anon key instead.`);
  } catch (err) {
    fail('the key does not look like a Supabase key');
  }
}

// The online scripts go in front of the guest sign-in script: they have to be
// listening before any page script asks the server its first question.
function goOnline(file, before = 'guest-gate.js') {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const at = html.indexOf('<script src="./' + before + '"');
  if (at < 0) fail(`could not find the ${before} script tag in ${file}`);
  return html.slice(0, at) + '<script src="./wall-config.js"></script>\n<script src="./wall-online.js"></script>\n' + html.slice(at);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), goOnline('Wedding Message Wall.dc.html'));
fs.writeFileSync(path.join(outDir, 'quiz.html'), goOnline('quiz.html'));
fs.writeFileSync(path.join(outDir, 'studio.html'), goOnline('studio.html', 'studio.js'));
fs.copyFileSync(path.join(root, 'online', 'wall-online.js'), path.join(outDir, 'wall-online.js'));
for (const name of ['support.js', 'guest-gate.js', 'quiz.js', 'studio.js', 'brand.js', 'scan-board.js', 'scan-settings.js', 'scan-code.js']) fs.copyFileSync(path.join(root, name), path.join(outDir, name));
// The event's logo files (named in brand.js). Vector files only: they are small.
if (fs.existsSync(path.join(root, 'logo'))) {
  fs.mkdirSync(path.join(outDir, 'logo'), { recursive: true });
  for (const name of fs.readdirSync(path.join(root, 'logo'))) {
    if (name.toLowerCase().endsWith('.svg')) fs.copyFileSync(path.join(root, 'logo', name), path.join(outDir, 'logo', name));
  }
}
fs.writeFileSync(path.join(outDir, 'wall-config.js'),
  '// Public settings for the online wall. The key is the public anon / publishable key.\n' +
  'window.WALL_ONLINE = ' + JSON.stringify({ supabaseUrl, supabaseKey }, null, 2) + ';\n');
fs.writeFileSync(path.join(outDir, '.nojekyll'), '');

const files = fs.readdirSync(outDir).filter(name => !name.startsWith('.git'));
console.log(`Site built in ${outDir}`);
for (const name of files) {
  const size = fs.statSync(path.join(outDir, name)).size;
  console.log(`  ${name.padEnd(16)} ${(size / 1024).toFixed(1)} KB`);
}
console.log(`Supabase: ${supabaseUrl}`);
