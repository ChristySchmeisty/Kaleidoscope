#!/usr/bin/env node
// Sets a new version everywhere:  npm run bump -- 26.1.0   [--shell]  (--shell = the .exe changed, users need the full ZIP)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const v = (process.argv[2] || '').replace(/^v/, '');
if (!/^\d+\.\d+\.\d+$/.test(v)) { console.error('usage: npm run bump -- X.Y.Z [--shell]'); process.exit(1); }
const pkgPath = path.join(root, 'package.json'), pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.version = v;
if (process.argv.includes('--shell')) pkg.kaleidoscope.minShell = v;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
const vp = path.join(root, 'app', 'module', '00-version.js');
fs.writeFileSync(vp, fs.readFileSync(vp, 'utf8').replace(/APP_VERSION = '[\d.]+'/, `APP_VERSION = '${v}'`));
const lockPath = path.join(root, 'package-lock.json');
if (fs.existsSync(lockPath)) { const l = JSON.parse(fs.readFileSync(lockPath, 'utf8')); l.version = v; if (l.packages && l.packages['']) l.packages[''].version = v; fs.writeFileSync(lockPath, JSON.stringify(l, null, 2) + '\n'); }
const cl = path.join(root, 'CHANGELOG.md');
const c = fs.readFileSync(cl, 'utf8');
if (!c.includes(`## v${v}`)) fs.writeFileSync(cl, c.replace(/^(# Changelog\n+)/, `$1## v${v} – ${new Date().toISOString().slice(0, 10)}\n\n- …\n\n`));
console.log(`version ${v}${process.argv.includes('--shell') ? ' (new shell)' : ''} – now: edit CHANGELOG.md, commit, then: git tag v${v} && git push --follow-tags`);
