#!/usr/bin/env node
// Quick sanity check (also runs on GitHub for every push):
//  - every JS file parses, every module in index.html exists
//  - app version (00-version.js) == package.json version (== release tag, if one is given)
//  node tools/check.js [vX.Y.Z]
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), appDir = path.join(root, 'app');
let bad = 0;
const fail = (m) => { console.error('✗ ' + m); bad++; };
const files = [...fs.readdirSync(path.join(appDir, 'module')).map((f) => path.join(appDir, 'module', f)), ...['main.js', 'updater.js', 'preload.js'].map((f) => path.join(root, 'desktop', f)),
  ...fs.readdirSync(path.join(root, 'tools')).filter((f) => f.endsWith('.js')).map((f) => path.join(root, 'tools', f))];
for (const f of files) { if (!f.endsWith('.js')) continue; try { new vm.Script(fs.readFileSync(f, 'utf8').replace(/^#!.*\n/, ''), { filename: f }); } catch (e) { fail(`${path.relative(root, f)}: ${e.message}`); } }
const html = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8');
for (const m of html.matchAll(/<script src="(module\/[^"]+)"/g)) if (!fs.existsSync(path.join(appDir, m[1]))) fail('index.html references missing ' + m[1]);
const appV = /APP_VERSION\s*=\s*'([\d.]+)'/.exec(fs.readFileSync(path.join(appDir, 'module', '00-version.js'), 'utf8'))[1];
const pkgV = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
if (appV !== pkgV) fail(`version mismatch: app ${appV} vs package.json ${pkgV}  (use: npm run bump -- X.Y.Z)`);
const tag = process.argv[2]; if (tag && tag.replace(/^v/, '') !== appV) fail(`tag ${tag} does not match app version ${appV}`);
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log(`✓ ${files.length} files OK, version ${appV}`);
