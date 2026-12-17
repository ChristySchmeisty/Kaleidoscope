// Kaleidoscope – auto-update of the visualizer files (app/index.html + app/module/*.js) from GitHub releases.
//
// Every release on GitHub carries an asset "app-update.json" (built by .github/workflows/release.yml):
//   { "version": "26.1.0", "minShell": "26.0.0", "files": { "index.html": "...", "module/00-version.js": "...", ... } }
// On start the desktop app asks GitHub for the latest release. If it is newer than the local app files, the files
// are replaced (the old ones are kept in data/app-backup). The .exe itself only needs a new download when a release
// says so (minShell higher than the running shell) – the app then shows a hint.
//
// Settings live in data/update.json:  { "auto": true, "repo": "owner/name", "token": "" }
//   repo:  baked in by the release workflow (package.json -> kaleidoscope.updateRepo); can be overridden here
//   token: only needed for a PRIVATE repository (fine-grained token with read access to "Contents")
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const API = process.env.KALEIDOSCOPE_UPDATE_API || 'https://api.github.com';   // overridable for tests

function readJson(p, fallback) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fallback; } }
function pkg() { return readJson(path.join(__dirname, '..', 'package.json'), {}); }

function settings(o) {
  const s = readJson(path.join(o.dataDir, 'update.json'), {});
  const baked = (pkg().kaleidoscope || {}).updateRepo || '';
  return { auto: s.auto !== false, repo: s.repo || baked, token: s.token || '' };
}
function setAuto(o, on) {
  const p = path.join(o.dataDir, 'update.json'), s = readJson(p, {});
  s.auto = on; fs.mkdirSync(o.dataDir, { recursive: true }); fs.writeFileSync(p, JSON.stringify(s, null, 2));
  return info(o);
}
function localVersion(appDir) {
  try { const m = /APP_VERSION\s*=\s*'([\d.]+)'/.exec(fs.readFileSync(path.join(appDir, 'module', '00-version.js'), 'utf8')); return m ? m[1] : '0.0.0'; }
  catch (e) { return '0.0.0'; }
}
function cmp(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}
function info(o) {
  const s = settings(o);
  return { version: localVersion(o.appDir), shell: o.shellVersion, auto: s.auto, repo: s.repo, privateRepo: !!s.token, packaged: o.packaged };
}

function get(url, { token, accept, timeoutMs, depth = 0 }) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('http://') ? http : https;
    const headers = { 'User-Agent': 'Kaleidoscope-Updater', Accept: accept || 'application/vnd.github+json' };
    if (token && /api\.github\.com|127\.0\.0\.1|localhost/.test(url)) headers.Authorization = 'Bearer ' + token;
    const req = lib.get(url, { headers }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && depth < 5) {
        res.resume(); return resolve(get(new URL(res.headers.location, url).toString(), { accept, timeoutMs, depth: depth + 1 }));   // no token to the CDN
      }
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        if (res.statusCode >= 400) return reject(new Error(`HTTP ${res.statusCode}${res.statusCode === 404 ? ' (no release yet, or private repo without token)' : ''}`));
        resolve(body);
      });
    });
    req.setTimeout(timeoutMs || 8000, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function safeRel(rel) {
  const n = path.posix.normalize(String(rel).replace(/\\/g, '/'));
  if (n.startsWith('../') || n.startsWith('/') || n.includes('/../') || !/^(index\.html|module\/[\w.-]+\.js|[\w.-]+\.(json|css|txt|png))$/.test(n)) throw new Error('unsafe path in update: ' + rel);
  return n;
}

function applyFiles(o, upd) {
  const files = upd.files || {};
  const rels = Object.keys(files).map(safeRel);
  if (!rels.includes('index.html') || !rels.some((r) => r === 'module/00-version.js')) throw new Error('update is incomplete');
  // backup of the current files (one generation)
  const backup = path.join(o.dataDir, 'app-backup');
  try { fs.rmSync(backup, { recursive: true, force: true }); if (fs.existsSync(o.appDir)) fs.cpSync(o.appDir, backup, { recursive: true }); } catch (e) {}
  // write every file next to its target first, then swap (a crash in between never leaves half-written files)
  fs.mkdirSync(path.join(o.appDir, 'module'), { recursive: true });
  const written = [];
  for (const rel of rels) {
    const dst = path.join(o.appDir, ...rel.split('/')), tmp = dst + '.new';
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(tmp, files[rel], 'utf8'); written.push([tmp, dst]);
  }
  for (const [tmp, dst] of written) fs.renameSync(tmp, dst);
  // modules that no longer exist in the release are removed (they would not be loaded anyway)
  const keep = new Set(rels.filter((r) => r.startsWith('module/')).map((r) => r.slice(7)));
  for (const f of fs.readdirSync(path.join(o.appDir, 'module'))) if (f.endsWith('.js') && !keep.has(f)) { try { fs.unlinkSync(path.join(o.appDir, 'module', f)); } catch (e) {} }
}

async function checkAndApply(o, { timeoutMs = 8000, auto = false } = {}) {
  const s = settings(o), local = localVersion(o.appDir);
  if (auto && !s.auto) return { status: 'disabled', version: local };
  if (!s.repo) return { status: 'no-repo', version: local, message: 'No update source configured.' };
  const rel = JSON.parse((await get(`${API}/repos/${s.repo}/releases/latest`, { token: s.token, timeoutMs })).toString('utf8'));
  const latest = String(rel.tag_name || '').replace(/^v/, '');
  if (!latest || cmp(latest, local) <= 0) return { status: 'current', version: local, latest, message: `Up to date (v${local}).` };
  const asset = (rel.assets || []).find((a) => a.name === 'app-update.json');
  if (!asset) return { status: 'no-asset', version: local, latest, message: `v${latest} has no app-update.json.` };
  const url = s.token ? asset.url : asset.browser_download_url;
  const upd = JSON.parse((await get(url, { token: s.token, accept: 'application/octet-stream', timeoutMs: Math.max(timeoutMs, 15000) })).toString('utf8'));
  if (cmp(upd.minShell || '0.0.0', o.shellVersion) > 0) {
    return { status: 'shell-outdated', version: local, latest, url: rel.html_url,
      message: `Version ${latest} needs a new Kaleidoscope.exe – please download the full ZIP from GitHub (Releases).` };
  }
  applyFiles(o, upd);
  return { status: 'updated', version: upd.version || latest, previous: local, message: `Updated to v${upd.version || latest} 🎉` };
}

module.exports = { checkAndApply, info, setAuto, localVersion, cmp, applyFiles };
