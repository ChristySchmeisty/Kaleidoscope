#!/usr/bin/env node
// Builds one self-contained HTML file from app/index.html + app/module/*.js (handy for testing in a browser
// or as an emergency version).   node tools/build-single.js [output.html]
const fs = require('fs'), path = require('path');
const appDir = path.join(__dirname, '..', 'app');
const html = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8');
const out = html.replace(/  <script src="(module\/[^"]+)"><\/script>/g, (m, rel) =>
  '  <script>\n' + fs.readFileSync(path.join(appDir, rel), 'utf8').replace(/<\/script>/gi, '<\\/script>') + '\n  </script>');
const dst = process.argv[2] || path.join(__dirname, '..', 'dist', 'kaleidoscope-single.html');
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.writeFileSync(dst, out);
console.log('built', dst, out.length, 'chars');
