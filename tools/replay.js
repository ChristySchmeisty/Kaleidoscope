#!/usr/bin/env node
// Kaleidoskop – Auswertung einer Kalibrier-Aufnahme
// Rechnet die Analyse mit genau dem Code aus kaleidoskop.html offline nach und vergleicht sie mit deinen Markern.
//
//   node replay.js                               -> wertet die NEUESTE Aufnahme aus (sucht in Dokumente\Kaleidoskop-Aufnahmen)
//   node replay.js alle                          -> alle Aufnahmen nacheinander
//   node replay.js kaleido-aufnahme-....json     -> eine bestimmte Datei (Name reicht, Ordner wird gesucht)
//   Optionen: --csv verlauf.csv   --html anderer\kaleidoskop.html
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const htmlPath = opt('--html') || path.join(__dirname, '..', 'app', 'index.html');

// Aufnahme-Ordner finden (Dokumente kann bei OneDrive umgeleitet sein)
const home = os.homedir();
const dirs0 = [process.cwd(), __dirname,
  path.join(home, 'Documents', 'Kaleidoskop-Aufnahmen'), path.join(home, 'Dokumente', 'Kaleidoskop-Aufnahmen'),
  path.join(home, 'OneDrive', 'Documents', 'Kaleidoskop-Aufnahmen'), path.join(home, 'OneDrive', 'Dokumente', 'Kaleidoskop-Aufnahmen')];
const dirs = [...new Set(dirs0)];
const listRecs = () => {
  const out = [];
  for (const d of dirs) { try { for (const f of fs.readdirSync(d)) if (/^kaleido-aufnahme.*\.json$/i.test(f)) out.push(path.join(d, f)); } catch (e) {} }
  return [...new Set(out)].sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs);
};
const named = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
let files;
if (!named) files = listRecs().slice(-1);
else if (named.toLowerCase() === 'alle') files = listRecs();
else if (fs.existsSync(named)) files = [named];
else files = dirs.map(d => path.join(d, named)).filter(f => fs.existsSync(f)).slice(0, 1);
if (!files.length) {
  console.log(named ? `Datei "${named}" nicht gefunden.` : 'Keine Aufnahme gefunden.');
  console.log('Gesucht in:\n  ' + dirs.join('\n  '));
  console.log('Aufnahmen entstehen in der App mit Taste R (nochmal R = speichern).');
  process.exit(1);
}

// --- Analyse-Code aus der HTML-Datei laden ---
// Seit v23 steckt der Code in einzelnen Modulen (Ordner „module“ neben der HTML) – die werden mit eingelesen.
const modDir = path.join(path.dirname(htmlPath), 'module');
const html = fs.readFileSync(htmlPath, 'utf8') + (fs.existsSync(modDir)
  ? '\n' + fs.readdirSync(modDir).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(modDir, f), 'utf8')).join('\n') : '');
const section = (name) => {
  const m = html.match(new RegExp(`// ==== ${name} START[\\s\\S]*?// ==== ${name} END`));
  if (!m) throw new Error(`Abschnitt ${name} nicht in ${htmlPath} gefunden`);
  return m[0];
};
const { Brain, Look, Recorder } = new Function(
  section('DSP-CORE') + '\n' + section('LOOK') + '\n' + section('RECORDER') + '\nreturn { Brain, Look, Recorder };')();

for (const recPath of files) analyse(recPath);

function analyse(recPath) {
// --- Aufnahme laden ---
const R = JSON.parse(fs.readFileSync(recPath, 'utf8'));
if (R.format !== 'kaleido-rec') throw new Error('Keine Kaleidoskop-Aufnahme');
const feats = Recorder.dec(R.features.b64);
const chroma = R.chroma.count ? Recorder.dec(R.chroma.b64) : new Float32Array(0);
const N = R.features.count, sr = R.sampleRate, hop = R.hop, hs = hop / sr, rate = sr / hop;
const FS = R.features.stride || 13, CS = R.chroma.stride || 13;      // v13-Aufnahmen: 15 Werte inkl. Melodie

const fmt = (sec) => { const m = Math.floor(sec / 60), s = sec - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
const median = (a) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
const pct = (a, p) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };

// --- Nachrechnen ---
const br = new Brain(sr, hop), look = new Look();
const spotify = R.tracks && R.tracks.length > 0;
br.autoReset = !spotify;
const ev = { drop: [], lift: [], section: [], break: [], beat: [], kick: [], clap: [] };
const xf = (R.settings && R.settings.crossfade) || 0;
let lastMeter = 4;
br.cb.drop = (s) => { ev.drop.push([br.n, s]); look.onDrop(); };
br.cb.lift = (s) => { ev.lift.push([br.n, s]); look.onLift(); };
br.cb.retune = () => look.newSong();
br.cb.section = () => { ev.section.push([br.n]); look.onSection(); };
br.cb.breakStart = () => { ev.break.push([br.n]); look.onBreak(); };
br.cb.phrase = () => look.onMusicPhrase ? look.onMusicPhrase() : look.onPhrase();
br.cb.beat = (step, m) => { ev.beat.push([br.n, step]); if (m !== lastMeter) { lastMeter = m; look.onMeter(); } };
br.cb.silence = () => { if (br.autoReset) look.newSong(); };

// Titelwechsel (erster Eintrag = Titel beim Start der Aufnahme)
const changes = new Map();
(R.tracks || []).slice(1).forEach(t => changes.set(t[0], t));
const segments = [];
let seg = { start: 0, name: R.tracks && R.tracks[0] ? `${R.tracks[0][2]} – ${R.tracks[0][3]}` : '(ohne Spotify-Titel)', samples: [] };
// Ohne Spotify: neuer Abschnitt nach Stille-Reset
let lastSilentState = false;

const samples = [];
let ci = 0;
for (let i = 0; i < N; i++) {
  const f = feats.subarray(i * FS, i * FS + FS);
  const tMs = i * hs * 1000;
  if (changes.has(i)) {
    seg.end = i; seg.endState = snapshot(); segments.push(seg);
    const t = changes.get(i);
    seg = { start: i, name: `${t[2]} – ${t[3]}`, samples: [] };
    if (br.songChange) br.songChange(xf); else { br.softReset(); look.newSong(); }
  }
  const nBefore = br.n;
  br.update(f, tMs);
  if (br.lastEv[0] === br.n) ev.kick.push(br.n);
  if (br.lastEv[2] === br.n) ev.clap.push(br.n);
  while (ci * CS < chroma.length && chroma[ci * CS] <= i) {
    if (chroma[ci * CS] === i) {
      br.pushChroma(chroma.subarray(ci * CS + 1, ci * CS + 13));
      if (CS >= 15 && br.pushMelody) br.pushMelody(chroma.subarray(ci * CS + 13, ci * CS + 15));
    }
    ci++;
  }
  look.update(hs, br.sample(tMs), br, 0);
  if (!spotify && br.silent && !lastSilentState && i - seg.start > 10 * rate) {
    seg.end = i; seg.endState = snapshot(); segments.push(seg);
    seg = { start: i, name: `Abschnitt ${segments.length + 1} (nach Stille)`, samples: [] };
  }
  lastSilentState = br.silent;
  if (i % Math.round(rate / 2) === 0) {
    const s = { i, t: i * hs, bpm: br.bpm, conf: br.tempoConf, state: br.state, tension: br.tension, warp: look.warp, meter: br.meter, look: look.name, silent: br.silent,
                mel: br.melConf > 0.3 && br.melNote > 0 ? ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][br.melNote % 12] + (Math.floor(br.melNote / 12) - 1) : '–',
                world: look.world !== undefined ? ['Tunnel', 'Fraktal', 'Raum'][look.world] : '' };
    samples.push(s); seg.samples.push(s);
  }
}
seg.end = N; seg.endState = snapshot(); segments.push(seg);

function snapshot() {
  return { bpm: br.bpm, key: br.keyKnown ? `${['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][br.key.root]} ${br.key.mode}` : '--', meter: br.meter, look: look.name };
}

// Brain zählt ab 1 – Hop-Index der Aufnahme = n - 1
const tOf = (n) => (n - 1) * hs;
const inSeg = (n, s) => n - 1 >= s.start && n - 1 < s.end;

// --- Bericht ---
const out = [];
const P = (...a) => out.push(a.join(' '));
P(`\n=== Kaleidoskop-Aufnahme: ${path.basename(recPath)} ===`);
P(`Dauer ${fmt(N * hs)} • ${sr} Hz • App ${R.app || '?'} • aufgenommen ${R.startedAt || '?'} • Spotify ${spotify ? 'ja' : 'nein'}`);
if (R.settings) P(`Einstellungen: Reaktion ${R.settings.react}, Tempo ${R.settings.speed}, Preset ${R.settings.preset}`);

P(`\n--- Titel ---`);
for (const s of segments) {
  const dur = (s.end - s.start) * hs;
  if (dur < 3) continue;
  const tail = s.samples.filter(x => x.i > s.start + 0.3 * (s.end - s.start) && x.bpm > 0 && !x.silent);
  const bpms = tail.map(x => x.bpm);
  const conf = tail.length ? tail.reduce((a, x) => a + x.conf, 0) / tail.length : 0;
  const warpHi = s.samples.filter(x => x.warp > 0.6).length / Math.max(1, s.samples.length);
  const firstLock = s.samples.find(x => x.bpm > 0 && x.conf > 0.5);
  const kicks = ev.kick.filter(n => inSeg(n, s)).length, claps = ev.clap.filter(n => inSeg(n, s)).length;
  const drops = ev.drop.filter(([n]) => inSeg(n, s)), secs = ev.section.filter(([n]) => inSeg(n, s)), brks = ev.break.filter(([n]) => inSeg(n, s));
  P(`\n▶ ${s.name}   [${fmt(s.start * hs)} – ${fmt(s.end * hs)}]`);
  P(`  Tempo     ${bpms.length ? median(bpms).toFixed(1) + ' BPM' : 'kein Beat erkannt'}${bpms.length ? `  (Streuung ${pct(bpms, 0.1).toFixed(1)}–${pct(bpms, 0.9).toFixed(1)}, Lock Ø ${Math.round(conf * 100)} %, eingerastet nach ${firstLock ? (firstLock.t - s.start * hs).toFixed(1) + ' s' : '–'})` : ''}`);
  P(`  Takt      ${s.endState.meter === 6 ? '6/8' : s.endState.meter + '/4'} • Tonart ${s.endState.key} • Charakter ${s.endState.look}`);
  P(`  Treffer   Kick ${(kicks / dur * 60).toFixed(0)}/min • Clap ${(claps / dur * 60).toFixed(0)}/min • starke Verzerrung ${Math.round(warpHi * 100)} % der Zeit`);
  P(`  Drops     ${drops.length ? drops.map(([n, v]) => `${fmt(tOf(n))} (${v.toFixed(2)})`).join(', ') : '–'}`);
  const lifts = ev.lift.filter(([n]) => inSeg(n, s));
  P(`  Lifts     ${lifts.length ? lifts.map(([n, v]) => `${fmt(tOf(n))} (${v.toFixed(2)})`).join(', ') : '–'}   (Abschnitt wird voller -> kleiner Impact)`);
  P(`  Wechsel   ${secs.length ? secs.map(([n]) => fmt(tOf(n))).join(', ') : '–'}   • Breakdowns ${brks.length ? brks.map(([n]) => fmt(tOf(n))).join(', ') : '–'}`);
}

P(`\n--- Deine Marker ---`);
const markers = R.markers || [];
if (!markers.length) P('  keine (während der Aufnahme: M = hier fehlte eine Reaktion, X = falsche Reaktion)');
let hit = 0, miss = 0, fpOk = 0;
for (const [h, kind] of markers) {
  const t = h * hs;
  const near = (list, a, b) => list.map(([n, v]) => ({ t: tOf(n), v })).filter(x => x.t >= t + a && x.t <= t + b).sort((x, y) => Math.abs(x.t - t) - Math.abs(y.t - t))[0];
  if (kind === 'miss') {
    const d = near(ev.drop.concat(ev.lift), -2.5, 0.6), s = near(ev.section, -2.5, 0.6);
    if (d) { hit++; P(`  ${fmt(t)}  M  ✔ Drop/Lift erkannt bei ${fmt(d.t)} (${(d.t - t >= 0 ? '+' : '')}${(d.t - t).toFixed(2)} s)`); }
    else if (s) { miss++; P(`  ${fmt(t)}  M  ~ nur Abschnittswechsel bei ${fmt(s.t)} – Drop-Schwelle zu streng?`); }
    else { miss++; P(`  ${fmt(t)}  M  ✘ VERPASST – keine starke Reaktion in den 2,5 s davor`); }
  } else {
    const d = near(ev.drop, -2.5, 0.5), s = near(ev.section, -2.5, 0.5);
    if (d) { fpOk++; P(`  ${fmt(t)}  X  falscher Drop bei ${fmt(d.t)} (Stärke ${d.v.toFixed(2)})`); }
    else if (s) { fpOk++; P(`  ${fmt(t)}  X  falscher Abschnittswechsel bei ${fmt(s.t)}`); }
    else P(`  ${fmt(t)}  X  kein Drop/Wechsel in der Nähe – vermutlich zu starke Kick/Clap-Pulse`);
  }
}
if (markers.length) P(`  Zusammenfassung: ${hit} getroffen, ${miss} verpasst, ${fpOk} Fehlauslöser bestätigt`);

P(`\n--- Verlauf (alle 5 s) ---`);
P('  Zeit    BPM     Lock  Zustand       Spannung  Warp  Takt  Melodie  Welt');
for (const s of samples) {
  if (Math.round(s.t * 2) % 10 !== 0) continue;
  P(`  ${fmt(s.t).padEnd(7)} ${s.bpm ? s.bpm.toFixed(1).padStart(6) : '    --'}  ${String(Math.round(s.conf * 100)).padStart(3)} %  ${s.state.padEnd(13)} ${s.tension.toFixed(2).padStart(6)}   ${s.warp.toFixed(2)}  ${(s.meter === 6 ? '6/8' : s.meter + '/4').padEnd(4)}  ${s.mel.padEnd(7)}  ${s.world}`);
}

const liveDrops = (R.events || []).filter(e => e[1] === 'drop').length;
P(`\n--- Konsistenz ---`);
P(`  Drops live ${liveDrops} • Drops nachgerechnet ${ev.drop.length}${liveDrops !== ev.drop.length ? '  (Abweichung: andere Code-Version, Tap oder manuelle Songwechsel während der Aufnahme)' : '  ✔'}`);
console.log(out.join('\n'));

const csv = opt('--csv');
if (csv && files.length === 1) {
  const rows = ['zeit_s;bpm;lock;zustand;spannung;warp;takt;charakter'];
  for (const s of samples) rows.push([s.t.toFixed(1), s.bpm.toFixed(2), s.conf.toFixed(2), s.state, s.tension.toFixed(3), s.warp.toFixed(3), s.meter, s.look].join(';'));
  fs.writeFileSync(csv, rows.join('\n'));
  console.log(`\nVerlauf gespeichert: ${csv}`);
}
}
