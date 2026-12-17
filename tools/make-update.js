#!/usr/bin/env node
// Packs the visualizer files into app-update.json – the asset the desktop app downloads for auto-updates.
//   node tools/make-update.js [dist/app-update.json]
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), appDir = path.join(root, 'app');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = /APP_VERSION\s*=\s*'([\d.]+)'/.exec(fs.readFileSync(path.join(appDir, 'module', '00-version.js'), 'utf8'))[1];
const files = { 'index.html': fs.readFileSync(path.join(appDir, 'index.html'), 'utf8') };
for (const f of fs.readdirSync(path.join(appDir, 'module')).sort()) if (f.endsWith('.js')) files['module/' + f] = fs.readFileSync(path.join(appDir, 'module', f), 'utf8');
// every module referenced by index.html must exist
for (const m of files['index.html'].matchAll(/<script src="(module\/[^"]+)"/g)) if (!files[m[1]]) throw new Error('index.html references a missing file: ' + m[1]);
const out = { version, minShell: (pkg.kaleidoscope || {}).minShell || pkg.version, built: new Date().toISOString(), files };
const dst = process.argv[2] || path.join(root, 'dist', 'app-update.json');
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.writeFileSync(dst, JSON.stringify(out));
// release notes: the CHANGELOG section of this version + how to install/update
const cl = fs.existsSync(path.join(root, 'CHANGELOG.md')) ? fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') : '';
const sec = ((cl.split(/^## /m).find((x) => x.startsWith('v' + version + ' ') || x.startsWith('v' + version + '\n')) || '').split('\n').slice(1).join('\n')).trim();
fs.writeFileSync(path.join(path.dirname(dst), 'release-notes.md'), `${sec || 'Maintenance release.'}\n\n---\n` +
  `**Already installed?** Nothing to do – the app updates itself on the next start` + (out.minShell === version ? ` – *except this time:* this release needs the new **Kaleidoscope.exe**, so download the ZIP below and extract it over your old folder (your \`data\` folder stays).` : '.') +
  `\n\n**New install:** download \`Kaleidoscope-${version}-win-x64.zip\`, extract it into a folder and start \`Kaleidoscope.exe\`.\n`);
console.log(`app-update.json v${version} (needs shell ≥ ${out.minShell}), ${Object.keys(files).length} files -> ${dst}`);
