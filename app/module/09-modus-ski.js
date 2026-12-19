// Kaleidoscope – Modus „Skipiste“: Pixel-Art bei Nacht – Berg-Panorama mit Flutlicht-Piste, leicht perspektivisch von vorn.
// Jede erkannte Note schickt einen Skifahrer los: Farbe = Ton (C rot … H pink), hell/klein = hoch, dunkel/groß = tief.
// Jeder fährt seine eigene Linie und zieht eine farbige Spur – über den Song entsteht ein Bild aus allen Noten.
// „Regenbogen“: jeder Ton hat seine Bahn quer über die Piste, „frei“: alle fahren wild durcheinander.
// Drop = Feuerwerk über der Hütte in den Cover-Farben und alle hüpfen. Songwechsel = die Pistenraupe walzt alles glatt.
// Notenerkennung: eigenes Halbton-Spektrum (D2…C7) aus drei Analysern am Audio-Eingang der App (siehe detect()).
// Gezeichnet wird mit Canvas 2D in kleiner Auflösung, dann ohne Glättung ins Bild der App hochskaliert.
// Tasten im Modus: B = Feuerwerk, G = Pistenraupe, V = Routen wechseln, Leertaste = anhalten
// ==== SKI START
const SKI = window.SKI = (() => {
'use strict';
const SKI_ROWS = [270, 360, 450];
const NOTE_NAMES_DE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
const noteName = (pc) => (pc === 11 && typeof I18N !== 'undefined' && I18N.lang !== 'de') ? 'B' : NOTE_NAMES_DE[pc];
const SKI_BLIT = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D u_src; uniform vec2 u_srcRes, u_dstRes; uniform float u_fade;
void main(){ ivec2 p = ivec2(floor(gl_FragCoord.xy * u_srcRes / u_dstRes)); p.y = int(u_srcRes.y) - 1 - p.y;
  o = vec4(texelFetch(u_src, p, 0).rgb * u_fade, 1.0); }`;

function hsl(h, s, l) {                                   // -> [r,g,b] 0..255
  s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
function noteColor(pc, oct) { return hsl(pc * 30, 88, Math.max(32, Math.min(76, 40 + (oct - 3) * 9))); }
const css = (c, a) => a === undefined ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// ---------------- Geometrie: Piste als Band von oben (v=0) nach unten (v=1) ----------------
function geo() {
  G.top = 0.205 * H; G.bot = 1.04 * H;
  G.y = (v) => G.top + (G.bot - G.top) * Math.pow(v, 1.35);
  G.v = (y) => Math.pow(Math.max(0, (y - G.top) / (G.bot - G.top)), 1 / 1.35);
  G.xc = (v) => W * (0.5 + 0.15 * Math.sin(v * 6.3 + 0.5) * (0.25 + 0.75 * v));
  G.hw = (v) => W * (0.008 + 0.115 * Math.pow(v, 1.55));
  G.sc = (v) => 0.25 + 2.1 * Math.pow(v, 1.4);                  // Größe eines Fahrers in Pixeln (perspektivisch)
  G.kick = 0.6;                                                  // Schanze
  G.lodge = [0.8 * W, 0.86 * H];
  G.lift = [[0.17 * W, 0.98 * H], [0.43 * W, 0.235 * H]];
}

// ---------------- Palette (Nacht, Schnee, Flutlicht, Wald, Holz) und Rauschen ----------------
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAL = ['#05070f', '#0a0f1f', '#101830', '#172344', '#1f3058', '#2a416f', '#3a5689', '#4f6ea3', '#6c8bbd', '#93acd4', '#bccce6', '#e4ecf8', '#fbfdff',
  '#2b2a3a', '#3d3b52', '#0c1712', '#12261c', '#1a3628', '#264a37', '#ffe9b8', '#ffd27a', '#ffb347', '#c98a3a', '#3a2414', '#5e3a1e', '#8a5a2e', '#ffcf6a', '#d8dcc8'].map(hex);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
function nearest(r, g, b) { let bi = 0, bd = 1e9; for (let i = 0; i < PAL.length; i++) { const p = PAL[i], dr = r - p[0], dg = g - p[1], db = b - p[2], d = dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.8; if (d < bd) { bd = d; bi = i; } } return PAL[bi]; }
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function vnoise(x, seed) { const i = Math.floor(x), f = x - i, h = (n) => { const s = Math.sin((n + seed * 131.7) * 127.1) * 43758.5; return s - Math.floor(s); }; const u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; }

function vn2(x, y, seed) {                                       // 2D-Wertrauschen
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const h = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return q - Math.floor(q); };
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
function fbm2(x, y, seed, oct) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vn2(x * f, y * f, seed + i); n += a; a *= 0.5; f *= 2.03; } return s / n; }
function ridged(x, seed, oct) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(vnoise(x * f, seed + i) * 2 - 1)); n += a; a *= 0.5; f *= 2.0; } return s / n; }

// ---------------- Hintergrund (Himmel, Grate, Berg, Piste, Licht, Wald, Lift, Hütte) ----------------
function* paintGen() {                                         // malt in Häppchen (Generator), damit das Umschalten nicht ruckelt
  const pb = document.createElement('canvas'); pb.width = W; pb.height = H; bgPart = pb;
  const b = pb.getContext('2d'), img = b.createImageData(W, H), d = img.data;
  const R = rnd(7);
  lamps = [];
  for (let v = 0.1; v < 1.0; v += 0.075 + v * 0.06) for (const s of [-1, 1]) if (R() < 0.85) lamps.push({ v, s, u: s * 1.22 });
  // Silhouetten: Hauptberg (zwei Gipfel) und drei Reihen ferner Berge
  const MY = new Float32Array(W + 8), RY = [0, 1, 2].map(() => new Float32Array(W + 8));
  for (let x = 0; x < W + 8; x++) {
    const xn = x / W, dx = xn - 0.5;
    const base = 0.115 + Math.abs(dx) * 0.9 * (1 + 0.25 * Math.sin(dx * 9)) - 0.035 * Math.exp(-((xn - 0.68) ** 2) * 220) + 0.03 * Math.exp(-dx * dx * 300) * 0;
    MY[x] = H * (base + 0.05 * (ridged(xn * 7 + 3, 21, 4) - 0.5) * Math.min(1, Math.abs(dx) * 5 + 0.3));
    for (let k = 0; k < 3; k++) RY[k][x] = H * (0.37 - k * 0.045 - (0.08 + k * 0.025) * ridged(xn * (2.0 + k * 1.1) + k * 5.3, 31 + k * 7, 4));
  }
  const slopeAt = (arr, x) => (arr[Math.min(W + 7, x + 3)] - arr[Math.max(0, x - 3)]) / 6;
  const moon = [0.83 * W, 0.12 * H, 0.045 * H];
  for (let y = 0; y < H; y++) { if (y && y % 12 === 0) { b.putImageData(img, 0, 0, 0, y - 12, W, 12); yield; } for (let x = 0; x < W; x++) {
    const yn = y / H, xn = x / W;
    // Himmel
    let c = [8 + 20 * yn, 12 + 34 * yn, 30 + 58 * yn];
    const st = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1);
    if (st > 0.9965 && yn < 0.5) c = [220, 230, 255];
    const md = Math.hypot(x - moon[0], y - moon[1]);
    if (md < moon[2]) { c = [235, 240, 248]; if (Math.hypot(x - moon[0] + moon[2] * 0.3, y - moon[1] + moon[2] * 0.2) < moon[2] * 0.25) c = [200, 208, 222]; }
    else c = c.map((v, i) => v + 55 * Math.exp(-(md - moon[2]) / (H * 0.08)) * [0.7, 0.8, 1][i]);
    // ferne Berge: Schneeflanken, mondseitig hell, Felsrippen, Dunst nach hinten
    for (let k = 2; k >= 0; k--) {
      const ry = RY[k][x];
      if (y > ry) {
        const haze = k / 2, sl = slopeAt(RY[k], x), depth = (y - ry) / H;
        const fx = xn * (10 + k * 5), fy = yn * (16 + k * 6), g0 = fbm2(fx, fy, 40 + k, 3), gx = fbm2(fx + 0.08, fy, 40 + k, 3);
        const lit = Math.max(0, Math.min(1, 0.55 + (g0 - gx) * 6 - sl * 0.7));
        const rock = g0 > 0.64 && depth > 0.012 ? 1 : 0;
        let s2 = [70 + 90 * lit, 88 + 92 * lit, 130 + 85 * lit];
        if (rock) s2 = s2.map(z => z * 0.72);
        s2 = s2.map(z => z * (1 - depth * 1.6));
        c = s2.map((z, i) => z * (1 - haze * 0.45) + [70, 88, 128][i] * haze * 0.45);
      }
    }
    // Hauptberg: Relief aus Rauschen, Licht vom Mond (rechts oben), Felsen, Wald-Schatten
    const my = MY[x];
    if (y > my) {
      const tx = xn * 9, ty = yn * 9, e = 0.06;
      const h0 = fbm2(tx, ty, 5, 4), hx = fbm2(tx + e, ty, 5, 4), hy = fbm2(tx, ty + e, 5, 4);
      const nx = (h0 - hx) * 9, ny = (h0 - hy) * 9;
      const silSl = slopeAt(MY, x);
      let lit = 0.62 + nx * 1.1 - ny * 0.4 - silSl * 1.2 * Math.exp(-(y - my) / (H * 0.05)) + (xn - 0.5) * 0.25;   // Grat-Neigung wirkt nur nahe der Kante
      lit = Math.max(0.12, Math.min(1.15, lit));
      const depth = (y - my) / H;
      c = [92 + 110 * lit, 108 + 112 * lit, 150 + 95 * lit].map(z => z * (1 - depth * 0.55));
      if (h0 > 0.62 && depth < 0.35) c = c.map(z => z * 0.45);               // Felsbänder oben
      if (y - my < 1.5) c = silSl > 0 ? c.map(z => z * 0.7) : c.map(z => Math.min(255, z * 1.18));   // Grat: mondseitig hell gesäumt
      const forest = fbm2(xn * 6 + 9, yn * 6, 77, 3);
      if (forest > 0.5 && yn > 0.32) c = c.map((z, i) => z * 0.62 + [10, 22, 18][i] * 0.38);   // Waldboden dunkler
      // Piste
      const v = G.v(y), u = (x - G.xc(v)) / G.hw(v);
      if (y > G.top - 2 && Math.abs(u) < 1) {
        c = [150, 172, 210];
        if ((Math.floor(y * (1.2 - v * 0.6)) % 2) === 0) c = c.map(z => z - 9);   // gewalzte Rillen
        if (Math.abs(u) > 0.9) c = c.map(z => z - 22);                             // Pistenrand
        let L = 0;
        for (const l of lamps) { const lx = G.xc(l.v) + l.u * G.hw(l.v) * 0.75, ly = G.y(l.v) + 2, r = G.hw(l.v) * 0.9 + 3; const q = Math.hypot((x - lx) / r, (y - ly) / (r * 0.55)); L += Math.max(0, 1 - q) ** 1.5; }
        L = Math.min(1.2, L);
        c = [c[0] + 110 * L, c[1] + 85 * L, c[2] + 35 * L];
      }
    }
    if (y > H * 0.93) c = c.map((z, i) => z * 0.9 + [20, 25, 35][i] * 0.1);
    const bd = BAYER[(y & 3) * 4 + (x & 3)] * 18;
    const p = nearest(c[0] + bd, c[1] + bd, c[2] + bd);
    const o = (y * W + x) * 4; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = 255;
  } }
  b.putImageData(img, 0, 0);
  yield;
  // Wald: Tannen in Gruppen (Rauschen), weiter unten größer
  trees = [];
  for (let i = 0; i < 2600 && trees.length < 1500; i++) {
    const y = H * (0.2 + 0.82 * Math.pow(R(), 0.75)), v = G.v(y);
    const x = R() * W, u = (x - G.xc(v)) / G.hw(v);
    if (y < MY[Math.max(0, Math.min(W, Math.round(x)))] + 3 || Math.abs(u) < 1.3 + 0.35 * R()) continue;
    if (Math.hypot(x - G.lodge[0], (y - G.lodge[1]) * 1.6) < W * 0.075) continue;
    const dens = fbm2(x / W * 6 + 9, y / H * 6, 77, 3);
    if (dens < 0.46 + 0.1 * (1 - y / H) && Math.abs(u) > 2.2) continue;            // Lichtungen
    if (v < 0.12 && R() < 0.8) continue;
    trees.push({ x, y, s: Math.max(2, G.sc(v) * (2.4 + R() * 1.6)) });
  }
  trees.sort((a, b2) => a.y - b2.y);
  for (const t of trees) drawPine(b, t.x, t.y, t.s);
  // Lift: Stützen und Seil
  const [l0, l1] = G.lift;
  for (let k = 0; k <= 8; k++) { const f = k / 8, x = l0[0] + (l1[0] - l0[0]) * f, y = l0[1] + (l1[1] - l0[1]) * f, h = 3 + 16 * (1 - f); b.fillStyle = '#05070f'; b.fillRect(Math.round(x), Math.round(y - h), Math.max(1, Math.round(2 * (1 - f) + 0.6)), Math.round(h)); b.fillRect(Math.round(x) - 2, Math.round(y - h), 5, 1); }
  for (let k = 0; k < 500; k++) { const f = k / 500, x = l0[0] + (l1[0] - l0[0]) * f, y = l0[1] + (l1[1] - l0[1]) * f - 3 - 16 * (1 - f); b.fillStyle = '#4f6ea3'; b.fillRect(Math.round(x), Math.round(y), 1, 1); }
  for (const l of lamps) {
    const x = Math.round(G.xc(l.v) + l.u * G.hw(l.v)), y = Math.round(G.y(l.v)), h = Math.round(4 + G.sc(l.v) * 7);
    b.fillStyle = '#0a0f1f'; b.fillRect(x, y - h, Math.max(1, Math.round(G.sc(l.v) * 0.4)), h);
    b.fillStyle = '#ffe9b8'; b.fillRect(x - 1, y - h - 1, Math.max(2, Math.round(G.sc(l.v) * 0.9)), Math.max(1, Math.round(G.sc(l.v) * 0.5)));
  }
  drawLodge(b);
  bg = pb; bgPart = null;
}
function drawPine(b, x, y, s) {
  x = Math.round(x); y = Math.round(y);
  const h = Math.round(s * 2.2), dark = '#0c1712', mid = '#12261c', snow = '#bccce6';
  for (let i = 0; i < h; i++) {
    const w = Math.max(1, Math.round((i / h) * s * 0.9 * (1 - 0.25 * ((i % Math.max(2, Math.round(h / 3))) / h))));
    b.fillStyle = i % 3 === 0 && i > 1 ? mid : dark;
    b.fillRect(x - w, y - h + i, w * 2 + 1, 1);
    if (i % Math.max(2, Math.round(h / 4)) === 1) { b.fillStyle = snow; b.fillRect(x - w + 1, y - h + i, Math.max(1, w), 1); }   // Schnee auf den Ästen
  }
  b.fillStyle = '#3a2414'; b.fillRect(x, y, 1, Math.max(1, Math.round(s * 0.3)));
}
function drawLodge(b) {
  const [lx, ly] = G.lodge, s = H / 360;
  const w = Math.round(46 * s), h = Math.round(20 * s), x = Math.round(lx - w / 2), y = Math.round(ly - h);
  b.fillStyle = '#3a2414'; b.fillRect(x, y, w, h);
  b.fillStyle = '#5e3a1e'; for (let i = 0; i < h; i += 3) b.fillRect(x, y + i, w, 1);
  b.fillStyle = '#e4ecf8';                                       // verschneites Dach
  for (let i = 0; i < Math.round(14 * s); i++) b.fillRect(x - Math.round(4 * s) + i, y - i, w + Math.round(8 * s) - i * 2, 1);
  b.fillStyle = '#ffcf6a';
  for (let k = 0; k < 4; k++) b.fillRect(x + Math.round((6 + k * 10) * s), y + Math.round(6 * s), Math.round(5 * s), Math.round(5 * s));
  b.fillStyle = '#2b2a3a'; b.fillRect(x + w - Math.round(10 * s), y - Math.round(16 * s), Math.round(4 * s), Math.round(8 * s));   // Schornstein
}

// ---------------- Fahrer ----------------
function spawn(pc, oct, vel) {
  noteRate += 1 / 4;                                                                  // klingt in frame() mit 4 s ab
  const maxS = PERF.level === 'light' ? 90 : 140;
  if (skiers.filter(s => !s.done).length >= maxS) {                            // volle Piste: den untersten ausblenden statt die Note zu verlieren
    let low = null; for (const s of skiers) if (!s.done && (!low || s.v > low.v)) low = s;
    if (low) low.done = 0.01;
  }
  if (skiers.length > maxS + 40) return null;
  const col = noteColor(pc, oct);
  const sk = {
    pc, oct, col, dark: col.map(c => Math.round(c * 0.62)), lite: col.map(c => Math.min(255, Math.round(c * 1.35 + 40))),
    v: 0, u: (Math.random() - 0.5) * 0.5, u0: (Math.random() - 0.5) * 0.9,
    route: S.set.route,
    // Regenbogen: jeder Ton hat seine Spur quer über die Piste (C links … H rechts), alle schwingen in ruhigen, fast parallelen Bögen
    lane: -0.72 + 1.44 * pc / 11 + (Math.random() - 0.5) * 0.1, k: (oct <= 3 ? 2.3 : 3.1) + Math.random() * 0.6, ph0: 0.8 + (Math.random() - 0.5) * 1.0,
    RA: 0.14 + (oct <= 3 ? 0.07 : 0) + Math.random() * 0.05,
    A: 0.15 + Math.random() * 0.45 + (oct <= 3 ? 0.15 : 0), f: 0.18 + Math.random() * 0.35 - (oct <= 3 ? 0.06 : 0), ph: Math.random() * 6.28,
    dur: (15 - 6 * Math.min(1, vel)) * (oct <= 3 ? 1.25 : 1) * (0.9 + Math.random() * 0.25) * (1 - 0.45 * Math.min(1, noteRate / 10)), t: 0,
    size: Math.max(0.7, 1.35 - (oct - 3) * 0.13), px: null, py: null, jump: 0, hop: 0, label: 1.2, done: 0,
  };
  skiers.push(sk);
  lastNote = { pc, oct };
  return sk;
}
function retune(s, m) {                                                               // Oktave eines gerade gestarteten Fahrers korrigieren
  if (!s) return; if (s.sk) s = s.sk; const oct = Math.floor(m / 12) - 1;
  if (s.col === undefined) { s.oct = oct; return; }                                   // noch in der Warteschlange
  s.oct = oct; s.col = noteColor(s.pc, oct); s.dark = s.col.map(c => Math.round(c * 0.62)); s.lite = s.col.map(c => Math.min(255, Math.round(c * 1.35 + 40)));
  s.size = Math.max(0.7, 1.35 - (oct - 3) * 0.13); lastNote = { pc: s.pc, oct };
}

function line(c, x0, y0, x1, y1, w, col) {                  // Pixel-Linie (keine Glättung)
  c.fillStyle = col;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n - w / 2), y = Math.round(y0 + (y1 - y0) * i / n); c.fillRect(x, y, w, 1); }
}
// 3x5-Pixelschrift für Notennamen (H im Deutschen, B im Englischen)
const FONT = { B: '110101110101110', A: '010101111101101', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', '#': '101111101111101' };
function text(c, s, x, y, col) { c.fillStyle = col; let cx = Math.round(x); for (const ch of s) { const g = FONT[ch]; if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') c.fillRect(cx + i % 3, Math.round(y) + Math.floor(i / 3), 1, 1); cx += 4; } }

function drawKicker(b) {                                        // Schanze: Rampe auf der rechten Pistenhälfte, liegt über den Spuren
  const v0 = G.kick, y0 = G.y(v0), y1 = G.y(v0 + 0.022);
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
    const v = G.v(y), f = (y - y0) / Math.max(1, y1 - y0), xa = G.xc(v) + G.hw(v) * 0.05, xb = G.xc(v) + G.hw(v) * 0.55;
    b.fillStyle = f > 0.8 ? '#2a416f' : (f < 0.25 ? '#fbfdff' : '#e4ecf8'); b.fillRect(Math.round(xa), y, Math.round(xb - xa), 1);
    b.fillStyle = '#ffb347'; if (f < 0.25) { b.fillRect(Math.round(xa), y, 1, 1); b.fillRect(Math.round(xb) - 1, y, 1, 1); }
  }
}
function drawSkier(s, x, y, sc, dir) {
  const sz = sc * s.size * 1.45;
  if (sz < 1.2) { ctx.fillStyle = css(s.col); ctx.fillRect(Math.round(x), Math.round(y - 1), 1, 1); ctx.fillStyle = '#fbfdff'; ctx.fillRect(Math.round(x), Math.round(y - 2), 1, 1); return; }
  const bw = Math.max(1, Math.round(sz * 0.7)), bh = Math.max(2, Math.round(sz * 1.2)), X = Math.round(x), Y = Math.round(y);
  ctx.fillStyle = 'rgba(5,7,15,0.3)'; ctx.fillRect(X - bw, Y + 1, bw * 2 + 1, 1);                      // Schatten
  if (sz > 2.6) { ctx.fillStyle = '#1a2238'; ctx.fillRect(X - Math.round(sz * 0.7), Y, Math.round(sz * 1.4) + 1, 1); }   // Ski
  ctx.fillStyle = css(s.col); ctx.fillRect(X - Math.floor(bw / 2) + (dir > 0 ? 1 : 0), Y - bh, bw, bh);   // Jacke in Notenfarbe
  ctx.fillStyle = css(s.dark); ctx.fillRect(X - Math.floor(bw / 2) + (dir > 0 ? 1 : 0), Y - Math.max(1, Math.round(bh * 0.35)), bw, Math.max(1, Math.round(bh * 0.35)));   // Hose
  if (sz > 2.4) { ctx.fillStyle = css(s.lite); ctx.fillRect(X - Math.floor(bw / 2) + (dir > 0 ? 1 : 0) + (dir > 0 ? bw - 1 : 0), Y - bh, 1, Math.max(1, Math.round(bh * 0.6))); }   // Mondlicht-Kante an der Jacke
  const hs = Math.max(1, Math.round(sz * 0.45));
  ctx.fillStyle = '#fbfdff'; ctx.fillRect(X - Math.floor(hs / 2) + (dir > 0 ? 1 : 0), Y - bh - hs, hs, hs);                // Helm
  if (sz > 2.2) { ctx.fillStyle = 'rgba(255,233,184,0.55)'; ctx.fillRect(X - 1, Y + 2, 3, Math.max(1, Math.round(sz * 0.6))); }   // Stirnlampe leuchtet auf den Schnee
  if (sz > 3) { ctx.fillStyle = '#2b2a3a'; ctx.fillRect(X - bw - 1, Y - Math.round(bh * 0.6), 1, Math.round(bh * 0.7)); ctx.fillRect(X + bw, Y - Math.round(bh * 0.6), 1, Math.round(bh * 0.7)); }   // Stöcke
}


// ---------------- Zustand ----------------
let W = 640, H = 360, aspect = 16 / 9;
const G = {};
let cv = null, ctx = null, tex = null, prog = null, U = {};
let bg = null, bgPart = null, painter = null, lamps = [], trees = [];
let trail = null, tctx = null;
const skiers = [], flakes = [], sparks = [], rockets = [], Q = [];
let groomer = null, chairs = 0, noteRate = 0, fadeT = 0, flash = 0, lastNote = null, simT = 0;

function newTrail() { trail = document.createElement('canvas'); trail.width = W; trail.height = H; tctx = trail.getContext('2d'); }
function resize(rows, asp) {
  H = rows; aspect = asp; W = Math.max(64, Math.round(H * asp)); cv.width = W; cv.height = H;
  ctx.imageSmoothingEnabled = false; geo();
  painter = paintGen();                                                  // neuer Hintergrund wird in Häppchen gemalt
  const old = trail; newTrail(); if (old) { tctx.imageSmoothingEnabled = false; tctx.drawImage(old, 0, 0, W, H); }
  flakes.length = 0; const nf = Math.round(W * H / (PERF.level === 'light' ? 1800 : 900));
  for (let i = 0; i < nf; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7 });
}

// ---------------- Notenerkennung am Audio-Eingang ----------------
const NOTE_LO = 38, NOTE_HI = 96, NN = NOTE_HI - NOTE_LO + 1;
const A = { an2: [], semi: null, bins: null, hist: [], armed: new Uint8Array(NN).fill(1), lastM: new Float32Array(NN).fill(-9), pcLast: [], dense: 0, sr: 48000 };
function attach(actx, src) {                                               // von connectAudio() aufgerufen
  detach();
  try {
    const mk = (size) => { const a = actx.createAnalyser(); a.fftSize = size; a.smoothingTimeConstant = 0; src.connect(a); return { a, d: new Float32Array(a.frequencyBinCount) }; };
    A.an2 = [mk(16384), mk(8192), mk(4096)]; A.sr = actx.sampleRate;
  } catch (e) { console.warn('Skipiste: Analyser fehlgeschlagen', e); A.an2 = []; return; }
  const AC = { sampleRate: A.sr };
  // für jeden Analyser die Bins aller Halbtöne; jeder Halbton „gehört“ dem Analyser, der ihn sauber auflöst
  A.bins = A.an2.map(an => { const hz = AC.sampleRate / an.a.fftSize, r = [];
    for (let m = NOTE_LO; m <= NOTE_HI; m++) { const f = 440 * Math.pow(2, (m - 69) / 12);
      let i0 = Math.ceil(f * Math.pow(2, -0.45 / 12) / hz), i1 = Math.floor(f * Math.pow(2, 0.45 / 12) / hz); if (i1 < i0) i0 = i1 = Math.round(f / hz); r.push([i0, i1]); }
    return r; });
  A.semi = [];
  for (let m = NOTE_LO; m <= NOTE_HI; m++) { const k = m < 50 ? 0 : (m < 62 ? 1 : 2); A.semi.push({ k, win: A.an2[k].a.fftSize / AC.sampleRate + 0.03, ref: [0.25, 0.15, 0.09][k] }); }
  A.hist = []; A.armed.fill(1); A.lastM.fill(-9); A.pcLast = []; A.dense = 0;
}
function detach() { for (const x of A.an2) try { x.a.disconnect(); } catch (e) {} A.an2 = []; A.hist = []; }

// Erkennung: Ein Ton gilt als neu angeschlagen, wenn SEIN Halbton deutlich stärker ansteigt als das restliche Spektrum
// (Kick und Sidechain-Pumpen heben alles gleichzeitig an und werden herausgerechnet). Wiederholte gleiche Töne kommen durch,
// weil jeder Halbton nach dem Abklingen sofort wieder scharf ist. Obertöne werden ihrem Grundton zugeordnet.
const DET = { d0: 0.55, dAdd: 4, dCon: 6, thr: 9, maxPer: 4, q: 0.45, minN: 12, gate: 26, rep: 14, lw: 0.3, thr2: 10, same: 0.16 };   // Schwellen in dB
const DET_SENS = [{ thr: 11, thr2: 13 }, { thr: 9, thr2: 10 }, { thr: 7, thr2: 7 }];   // ruhig / normal / alles
function detect(now, dt, delay) {
  for (const x of A.an2) x.a.getFloatFrequencyData(x.d);
  // Halbton-Pegel in dB, für jeden Analyser getrennt (Nachbarvergleiche immer im selben Analyser)
  const LK = A.an2.map((an, k) => { const o = new Float32Array(NN), d = an.d, bn = A.bins[k];
    for (let j = 0; j < NN; j++) { let v = -200; for (let i = bn[j][0]; i <= bn[j][1]; i++) if (d[i] > v) v = d[i]; o[j] = Math.max(-140, v); } return o; });
  const L = new Float32Array(NN); let top = -200; const topK = [-200, -200, -200];
  for (let j = 0; j < NN; j++) { const k = A.semi[j].k; L[j] = LK[k][j]; if (L[j] > top) top = L[j]; if (L[j] > topK[k]) topK[k] = L[j]; }
  A.hist.push({ t: now, LK }); while (A.hist.length && A.hist[0].t < now - 0.45) A.hist.shift();
  // Anstieg je Halbton gegenüber dem Minimum im Zeitfenster seines Analysers
  const RK = LK.map((Lk, k) => { const r = new Float32Array(NN), w = A.an2[k].a.fftSize / A.sr + 0.03;
    for (let j = 0; j < NN; j++) { let mn = Lk[j]; for (let h = A.hist.length - 2; h >= 0 && A.hist[h].t >= now - w; h--) { const v = A.hist[h].LK[k][j]; if (v < mn) mn = v; } r[j] = Lk[j] - Math.max(mn, top - 45); } return r; });
  const rise = new Float32Array(NN), gate = new Uint8Array(NN);
  for (let j = 0; j < NN; j++) { rise[j] = RK[A.semi[j].k][j]; gate[j] = L[j] > Math.max(top - 38, topK[A.semi[j].k] - DET.gate) && L[j] > -100 ? 1 : 0; }
  // „Alles steigt“: typischer Anstieg aller hörbaren Halbtöne (Kick, Sidechain-Pumpen) wird abgezogen
  const rs = []; for (let j = 0; j < NN; j++) if (gate[j]) rs.push(rise[j]); rs.sort((x, y) => x - y);
  const med = rs.length >= DET.minN ? Math.max(0, rs[Math.floor(rs.length * DET.q)]) : 0;   // nur wenn genug klingt (sonst wäre es der neue Ton selbst)
  // Dichte Klangwand (Drop mit Supersaws, Verzerrung): fast alle Halbtöne sind laut -> automatisch strenger
  let gn = 0; for (let j = 0; j < NN; j++) gn += gate[j];
  const dense = Math.max(0, Math.min(1, (gn / NN - DET.d0) / 0.25));
  A.dense += (dense - A.dense) * (1 - Math.exp(-dt / 0.5));
  const thrD = DET.thr + DET.dAdd * A.dense, thr2D = DET.thr2 + DET.dAdd * A.dense, conD = DET.dCon * A.dense;
  const cand = [];
  for (let j = 1; j < NN - 1; j++) {
    const k = A.semi[j].k, Lk = LK[k], Rk = RK[k], rr = rise[j] - med;
    if (rr < DET.thr * 0.4) A.armed[j] = 1;                                           // abgeklungen -> wieder scharf
    if (!gate[j] || !A.armed[j] || rr < thrD) continue;
    if (Lk[j] < Lk[j - 1] || Lk[j] < Lk[j + 1]) continue;                             // nur echte Spitzen, keine Nachbar-Lecks
    let wide = 0; for (let q = -4; q <= 4; q++) if (q && j + q >= 0 && j + q < NN && Rk[j + q] > DET.thr) wide++;   // rohe Anstiege der Nachbarn
    const contrast = Lk[j] - (Lk[Math.max(0, j - 2)] + Lk[Math.min(NN - 1, j + 2)]) / 2;
    if (wide >= 5 && contrast < 12) continue;                                          // breites Rauschen (Clap, Snare, Becken)
    if (contrast < conD) continue;                                                     // in dichten Passagen nur klar herausstehende Töne
    if (k === 0 && contrast < 6) continue;                                             // tief: Kick-Wummern hat keine klare Tonhöhe
    if (rr + DET.lw * (L[j] - topK[k]) < thr2D) continue;                         // leise Töne brauchen einen deutlicheren Anstieg
    if (now - A.lastM[j] < A.semi[j].ref) continue;
    if (now - A.lastM[j] < 1.5 && rr < DET.rep) continue;                             // gleicher Ton gerade erst: nur echter neuer Anschlag
    cand.push({ j, rr });
  }
  // Obertöne aussortieren: klingt darunter ein Grundton (Oktave, Duodezime, Doppeloktave), der ebenfalls gerade
  // ansteigt und nicht viel leiser ist, ist der Kandidat nur dessen Oberton -> stattdessen den Grundton nehmen
  cand.sort((x, y) => x.j - y.j);
  const acc = [], took = new Set();
  const isPeak = (g) => { const Lk = LK[A.semi[g].k]; return Lk[g] >= Lk[Math.max(0, g - 1)] && Lk[g] >= Lk[Math.min(NN - 1, g + 1)]; };
  for (const c of cand) {
    let fund = -1, fiv = 0;
    const weak = L[c.j] < topK[A.semi[c.j].k] - 10;                                  // schwacher Kandidat: darf auch hoher Oberton sein
    for (const [iv, db] of [[12, 12], [19, 8], [24, 8], [28, weak ? 0 : -6], [31, weak ? 0 : -6], [34, weak ? 0 : -99], [36, weak ? 0 : -99], [38, weak ? 0 : -99], [40, weak ? 0 : -99]]) {
      if (db === -99) continue;
      const g = c.j - iv; if (g < 0) continue;
      // Grundton im selben (schnellen) Analyser ansehen; verglichen wird die NEU hinzugekommene Energie (linear),
      // weil im Grundton-Bereich oft schon andere Töne klingen (Akkord-Obertöne) und sein dB-Anstieg dann kleiner ausfällt
      const kc = A.semi[c.j].k, Lg = LK[kc][g], Rg = RK[kc][g], Lc = LK[kc][c.j], Rc = RK[kc][c.j];
      const addG = Math.pow(10, Lg / 10) - Math.pow(10, (Lg - Rg) / 10), addC = Math.pow(10, Lc / 10) - Math.pow(10, (Lc - Rc) / 10);
      if (Lg > -100 && Rg > 1.5 && addG >= addC * Math.pow(10, -db / 10) && (A.semi[g].k !== kc || isPeak(g))) { fund = g; fiv = iv; break; }
    }
    if (fund < 0) { if (!took.has(c.j)) { acc.push(c); took.add(c.j); } continue; }
    const fr = rise[fund] - med;
    if (took.has(fund)) continue;
    if (now - A.lastM[fund] >= A.semi[fund].ref && A.armed[fund] && fr >= DET.thr && (now - A.lastM[fund] >= 1.5 || fr >= DET.rep)) { acc.push({ j: fund, rr: Math.max(c.rr, fr) }); took.add(fund); }
    else if (fiv % 12 === 0 && !took.has(c.j) && now - A.lastM[fund] > 0.12) { acc.push(c); took.add(c.j); }   // Oktav-Oberton: gleicher Ton, nur zu hoch – lieber so als gar nicht
  }
  acc.sort((x, y) => y.rr - x.rr);
  let n = 0;
  for (const c of acc) {
    if (n >= DET.maxPer) break;
    const m = c.j + NOTE_LO; A.armed[c.j] = 0; A.lastM[c.j] = now;
    const pv = A.pcLast[m % 12];
    if (pv && now - pv.t < DET.same) {                                                // gleicher Ton in anderer Oktave gerade schon gestartet:
      if (m < pv.m) { retune(pv.s, m); pv.m = m; }                                    // tiefer = wahrscheinlich der echte Grundton -> Oktave korrigieren
      continue;
    }
    n++;
    const vel = Math.max(0.2, Math.min(1, (c.rr - DET.thr) / 14 + (L[c.j] - top + 30) / 45));
    const e = { pc: m % 12, oct: Math.floor(m / 12) - 1, vel, due: now + delay };     // Vorblick-Modus: erst losfahren, wenn der Ton zu hören ist
    Q.push(e); A.pcLast[m % 12] = { t: now, m, s: e };
  }
}


// ---------------- Ereignisse ----------------
let cols255 = [[190, 90, 255], [80, 240, 255], [255, 110, 210]];
function doDrop() {                                                        // Feuerwerk von der Hütte in den Cover-Farben, alle hüpfen
  for (let k = 0; k < 9; k++) rockets.push({ wait: k * 0.55 + Math.random() * 0.2, x: G.lodge[0] + (Math.random() - 0.5) * W * 0.06, y: G.lodge[1] - H * 0.03,
    tx: G.lodge[0] + (Math.random() - 0.65) * W * 0.32, ty: H * (0.05 + Math.random() * 0.15), col: cols255[k % 3], t: 0 });
  for (const s of skiers) s.hop = 0.6;
}
function groom() { if (!groomer) groomer = { v: -0.02 }; }

// ---------------- Simulation ----------------
function sim(dt) {
  simT += dt;
  noteRate *= Math.exp(-dt / 4);
  fadeT += dt;
  if (fadeT > 0.5) { fadeT = 0; if (!S.set.trail) { tctx.globalCompositeOperation = 'destination-out'; tctx.fillStyle = 'rgba(0,0,0,0.035)'; tctx.fillRect(0, 0, W, H); tctx.globalCompositeOperation = 'source-over'; } }
  for (const s of skiers) {
    s.t += dt;
    s.v += dt / s.dur * (0.6 + 0.8 * s.v);
    let carve;
    if (s.route === 0) { carve = Math.sin(s.ph0 + s.v * 2 * Math.PI * s.k); s.u = s.lane * (0.3 + 0.7 * Math.min(1, s.v * 1.6)) + s.RA * carve * Math.min(1, s.v * 5); }
    else { carve = Math.sin(s.ph + s.t * 2 * Math.PI * s.f); s.u = s.u0 * (0.4 + 0.6 * s.v) + s.A * carve * Math.min(1, s.v * 4); }
    s.u = Math.max(-0.9, Math.min(0.9, s.u));
    const sc = G.sc(Math.min(1, s.v));
    if (s.v > G.kick + 0.022 && s.v < G.kick + 0.11 && s.u > 0.05 && s.u < 0.55) { const p = (s.v - G.kick - 0.022) / 0.088; s.jump = 4 * p * (1 - p) * sc * 3.5; } else s.jump = 0;   // Schanze
    if (s.hop > 0) { s.hop -= dt; s.jump += Math.sin(Math.max(0, s.hop) / 0.6 * Math.PI) * sc * 2.5; }                                                           // Drop-Hüpfer
    const x = G.xc(Math.min(1.05, s.v)) + s.u * G.hw(Math.min(1.05, s.v)), y = G.y(Math.min(1.05, s.v));
    if (s.px !== null && s.v < 1.0) {
      const gap = sc * s.size * 0.7;
      if (gap >= 1.6) { line(tctx, s.px - gap / 2, s.py, x - gap / 2, y, 1, css(s.col, 0.6)); line(tctx, s.px + gap / 2, s.py, x + gap / 2, y, 1, css(s.col, 0.6)); }   // zwei Skirillen
      else line(tctx, s.px, s.py, x, y, 1, css(s.col, 0.65));
    }
    s.px = x; s.py = y; s.x = x; s.y = y - s.jump; s.dir = s.route === 0 ? Math.cos(s.ph0 + s.v * 2 * Math.PI * s.k) : Math.cos(s.ph + s.t * 2 * Math.PI * s.f);
    if (s.v >= 1.0 || s.done > 0) s.done += dt;
    s.label -= dt;
  }
  for (let i = skiers.length - 1; i >= 0; i--) if (skiers[i].done > 1.2) skiers.splice(i, 1);
  if (groomer) {                                                           // Pistenraupe: fährt von oben nach unten und glättet die Spuren
    groomer.v += dt / 9 * (0.5 + groomer.v);
    const v = Math.max(0, groomer.v), y = G.y(v), hw = G.hw(v) * 1.15, xc = G.xc(v);
    tctx.clearRect(Math.floor(xc - hw), Math.floor(G.y(Math.max(0, v - 0.03))) - 2, Math.ceil(hw * 2), Math.ceil(y - G.y(Math.max(0, v - 0.03))) + 4);
    if (groomer.v > 1.05) groomer = null;
  }
  chairs = (chairs + dt * 0.012) % 1;
  for (let i = rockets.length - 1; i >= 0; i--) {                            // Raketen steigen auf und platzen
    const r = rockets[i]; if (r.wait > 0) { r.wait -= dt; continue; }
    r.t += dt / 1.7; const e = 1 - (1 - Math.min(1, r.t)) ** 2; r.cx = r.x + (r.tx - r.x) * e; r.cy = r.y + (r.ty - r.y) * e;
    if (r.t >= 1) {
      rockets.splice(i, 1);
      const n = PERF.level === 'light' ? 60 : 100, sp0 = H * (0.19 + Math.random() * 0.08);
      for (let k = 0; k < n; k++) { const a = k / n * 6.283 + Math.random() * 0.1, v = sp0 * (0.75 + Math.random() * 0.35); sparks.push({ x: r.cx, y: r.cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 2.2 + Math.random() * 1.2, col: k % 5 ? r.col : [255, 240, 215] }); }
      flash = 0.35;
    }
  }
  if (flash > 0) flash -= dt;
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]; p.life -= dt; if (p.life <= 0) { sparks.splice(i, 1); continue; }
    p.vy += H * 0.035 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (const f of flakes) {
    f.y += dt * H * 0.05 * f.z; f.x += dt * W * 0.01 * Math.sin(simT * 0.5 + f.z * 10) * f.z;
    if (f.y > H) { f.y = 0; f.x = Math.random() * W; }
  }
}

// ---------------- Zeichnen (Canvas in kleiner Auflösung) ----------------
function draw() {
  const B = bg || bgPart;
  if (B) ctx.drawImage(B, 0, 0, W, H); else { ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, W, H); }
  ctx.drawImage(trail, 0, 0);
  drawKicker(ctx);
  const [l0, l1] = G.lift;                                                   // Lift-Sessel
  for (let k = 0; k < 14; k++) {
    const f = (chairs + k / 14) % 1, x = l0[0] + (l1[0] - l0[0]) * f, y = l0[1] + (l1[1] - l0[1]) * f - 3 - 14 * (1 - f), s = Math.max(1, Math.round(3 * (1 - f)));
    ctx.fillStyle = '#05070f'; ctx.fillRect(Math.round(x), Math.round(y), 1, s + 1); ctx.fillStyle = k % 3 ? '#3d3b52' : css(noteColor((k * 5) % 12, 4)); ctx.fillRect(Math.round(x) - s, Math.round(y) + s, s * 2 + 1, Math.max(1, s));
  }
  skiers.sort((a, b) => a.v - b.v);                                          // hinten zuerst
  for (const s of skiers) {
    ctx.globalAlpha = Math.max(0, s.done > 0 ? 1 - s.done / 1.2 : 1);
    drawSkier(s, s.x, s.y, G.sc(Math.min(1, s.v)), s.dir);
    if (S.set.names && s.label > 0 && s.v < 0.25) text(ctx, noteName(s.pc), s.x + 2, s.y - 9, css(s.col));
    ctx.globalAlpha = 1;
  }
  if (groomer && groomer.v > 0) {                                            // Pistenraupe
    const v = groomer.v, sc = G.sc(Math.min(1, v)), x = G.xc(v), y = G.y(v), w = Math.round(sc * 4 + 2), h = Math.round(sc * 2.2 + 1);
    ctx.fillStyle = '#c0402a'; ctx.fillRect(Math.round(x - w / 2), Math.round(y - h), w, h);
    ctx.fillStyle = '#0a0f1f'; ctx.fillRect(Math.round(x - w / 2), Math.round(y), w, Math.max(1, Math.round(sc * 0.6)));
    ctx.fillStyle = '#ffe9b8'; ctx.fillRect(Math.round(x - w / 2), Math.round(y - h * 0.6), 1, 1); ctx.fillRect(Math.round(x + w / 2) - 1, Math.round(y - h * 0.6), 1, 1);
    ctx.fillStyle = '#ffb347'; if (Math.floor(simT * 3) % 2) ctx.fillRect(Math.round(x), Math.round(y - h) - 1, 1, 1);   // Rundumleuchte
  }
  for (const r of rockets) if (r.wait <= 0 && r.cx !== undefined) {         // Raketen mit Schweif
    ctx.fillStyle = '#ffe9b8'; ctx.fillRect(Math.round(r.cx), Math.round(r.cy), 1, 2); ctx.fillStyle = 'rgba(255,179,71,0.5)'; ctx.fillRect(Math.round(r.cx), Math.round(r.cy) + 2, 1, 3);
  }
  if (flash > 0) { ctx.fillStyle = `rgba(255,240,215,${Math.max(0, flash) * 0.12})`; ctx.fillRect(0, 0, W, H); }
  for (const p of sparks) {
    if (p.life < 0.9 && Math.random() < 0.35) continue;                      // Glitzern beim Verlöschen
    const big = p.life > 2.4 ? 2 : 1;
    ctx.fillStyle = css(p.col, Math.min(1, p.life)); ctx.fillRect(Math.round(p.x), Math.round(p.y), big, big);
  }
  ctx.fillStyle = '#e4ecf8';                                                 // Schneefall
  for (const f of flakes) { ctx.globalAlpha = 0.4 + 0.6 * f.z; ctx.fillRect(Math.round(f.x), Math.round(f.y), f.z > 0.85 ? 2 : 1, 1); }
  ctx.globalAlpha = 1;
}

// ---------------- Schnittstelle für die App ----------------
const S = {
  ok: false, onNote: null,
  set: { route: 0, trail: 0, names: 1, sens: 1, res: 1 },
  attach, detach,
  init() {
    if (this.ok || !IS_GL2) return this.ok;
    const VS = '#version 300 es\nin vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
    prog = makeProgram(VS, SKI_BLIT);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    ['u_src', 'u_srcRes', 'u_dstRes', 'u_fade'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
    cv = document.createElement('canvas'); ctx = cv.getContext('2d');
    tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.ok = true;
    return true;
  },
  rows() {
    let r = SKI_ROWS[this.set.res] || 360;
    if (PERF.level === 'light') r = Math.min(r, 270); else if (PERF.level === 'mittel') r = Math.min(r, 360);
    return r;
  },
  // c: { dt, paused, drop, idle, hasAudio, cols }
  step(dt, c) {
    if (!this.ok || !cv) return;
    if (c.cols) cols255 = c.cols.map(col => col.map(v => Math.round(Math.min(255, 60 + v * 215))));
    if (painter) {                                                           // Hintergrund weitermalen (Zeitbudget pro Bild)
      const t0 = performance.now(), budget = PERF.level === 'light' ? 8 : 12;
      while (performance.now() - t0 < budget) if (painter.next().done) { painter = null; break; }
    }
    const now = performance.now() / 1000;
    if (c.paused) { Q.length = 0; return; }                                  // Leertaste: alles steht
    if (A.an2.length && c.idle < 0.9) detect(now, dt, Math.max(0, typeof getDelayMs === 'function' ? getDelayMs() / 1000 : 0));
    for (let i = 0; i < Q.length; i++) {                                     // erkannte Noten losschicken (Vorblick-Modus: verzögert)
      const e = Q[i]; if (e.due > now) continue;
      e.sk = spawn(e.pc, e.oct, e.vel); Q.splice(i--, 1);
      if (this.onNote) this.onNote(e);                                       // für Tests / spätere Ideen
    }
    if (c.drop > 0.5 && this.dropPrev <= 0.5 && now - (this.lastDrop || -99) > 20) { this.lastDrop = now; doDrop(); }
    this.dropPrev = c.drop;
    this.idleT = c.hasAudio && c.idle > 0.9 ? (this.idleT || 0) + dt : 0;    // lange Stille: Piste glätten
    if (this.idleT > 4 && this.idleT - dt <= 4 && tctx) groom();
    sim(Math.min(dt, 0.1));
  },
  render(dst, fade) {
    if (!this.ok) return;
    const rows = this.rows(), asp = dst.w / dst.h;
    if (H !== rows || Math.abs(asp - aspect) > 0.01 || !trail) resize(rows, asp);
    draw();
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.useProgram(prog);
    gl.uniform1i(U.u_src, 11); gl.uniform2f(U.u_srcRes, W, H); gl.uniform2f(U.u_dstRes, dst.w, dst.h); gl.uniform1f(U.u_fade, fade === undefined ? 1 : fade);
    drawTo(dst);
  },
  newSong() { if (this.ok && tctx) groom(); },                              // Songwechsel: Pistenraupe
  fireworks() { if (this.ok && G.lodge) doDrop(); },
  groom() { if (this.ok && tctx) groom(); },
  testNote() { const pc = Math.floor(Math.random() * 12); Q.push({ pc, oct: 3 + Math.floor(Math.random() * 3), vel: 0.6, due: 0 }); },
  get skiers() { return skiers.length; },
  get grooming() { return !!groomer; },
  get lastNote() { return lastNote ? noteName(lastNote.pc) + lastNote.oct : ''; },
  describe() { return { routen: this.set.route ? 'frei' : 'Regenbogen', spuren: this.set.trail ? 'bis Songende' : 'verblassen', erkennung: ['ruhig', 'normal', 'alles'][this.set.sens],
    fahrer: skiers.length, letzteNote: this.lastNote, notenProSekunde: +noteRate.toFixed(1), dichterKlang: +A.dense.toFixed(2) }; },
  getSet() { return { ...this.set }; },
  applySet(s) { this.set = { route: 0, trail: 0, names: 1, sens: 1, res: 1, ...(s || {}) }; Object.assign(DET, DET_SENS[this.set.sens] || DET_SENS[1]); skiRefreshUI(); },
};
return S;
})();
function skiRefreshUI() {
  const seg = (id, v) => document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('active', +b.dataset.v === v));
  seg('skiRouteToggle', SKI.set.route); seg('skiTrailToggle', SKI.set.trail); seg('skiSensToggle', SKI.set.sens); seg('skiNamesToggle', SKI.set.names); seg('skiResToggle', SKI.set.res);
}
[['skiRouteToggle', 'route'], ['skiTrailToggle', 'trail'], ['skiSensToggle', 'sens'], ['skiNamesToggle', 'names'], ['skiResToggle', 'res']].forEach(([id, key]) =>
  document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { const s = SKI.getSet(); s[key] = +b.dataset.v; SKI.applySet(s); saveSettings(); })));
window.addEventListener('keydown', (e) => {                 // Tasten nur im Pisten-Modus
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || appMode !== 'ski' || !SKI.ok) return;
  const k = e.key.toLowerCase();
  if (k === 'g') { SKI.groom(); notify('🚜 Pistenraupe', 1400); }
  if (k === 'v') { const s = SKI.getSet(); s.route = 1 - s.route; SKI.applySet(s); saveSettings(); notify(s.route ? 'Routen: frei' : 'Routen: Regenbogen', 1500); }
});
skiRefreshUI();
// ==== SKI END
