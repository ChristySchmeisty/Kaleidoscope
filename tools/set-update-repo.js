#!/usr/bin/env node
// Used by the release workflow: bakes "owner/repo" into package.json so the built app knows where to look for updates.
const fs = require('fs'), path = require('path');
const p = path.join(__dirname, '..', 'package.json'), pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
pkg.kaleidoscope = { ...(pkg.kaleidoscope || {}), updateRepo: process.argv[2] || '' };
fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n');
console.log('update source:', pkg.kaleidoscope.updateRepo || '(none)');
