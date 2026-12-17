// Kaleidoskop – Farbpaletten und Neon-Symbole (Retro-Kranz)
// ============================================================================
// ==== PALETTE START =========================================================
// Album-Cover -> 3 leuchtende Farben im Stil des Kaleidoskops (Sättigung/Helligkeit normalisiert)
// ============================================================================
function palHsl(h, s, l) {
  h = ((h % 1) + 1) % 1;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t; if (t < 1/2) return q; if (t < 2/3) return p + (q - p) * (2/3 - t) * 6; return p; };
  return [f(h + 1/3), f(h), f(h - 1/3)];
}
function paletteFromPixels(px) {
  const B = 24, w = new Float64Array(B), cx = new Float64Array(B), cy = new Float64Array(B), ss = new Float64Array(B);
  let total = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    n++;
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 1e-6) continue;
    const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
    const wt = s * Math.max(0, 1 - Math.abs(l - 0.5) * 1.7);   // satte Mitteltöne zählen, Schwarz/Weiß/Grau kaum
    if (wt < 0.04) continue;
    const k = Math.floor(h * B) % B;
    w[k] += wt; cx[k] += Math.cos(2 * Math.PI * h) * wt; cy[k] += Math.sin(2 * Math.PI * h) * wt; ss[k] += s * wt;
    total += wt;
  }
  if (n === 0 || total < n * 0.006) return null;                // (fast) graues Cover -> keine eigene Palette; kleine Farbakzente reichen
  const sm = new Float64Array(B);
  for (let k = 0; k < B; k++) sm[k] = w[k] + 0.5 * (w[(k + 1) % B] + w[(k + B - 1) % B]);
  const chosen = [];
  const far = (k) => chosen.every(c => { const d = Math.abs(c - k); return Math.min(d, B - d) >= 3; });
  for (let pass = 0; pass < 3; pass++) {
    let bk = -1;
    for (let k = 0; k < B; k++) if (far(k) && (bk < 0 || sm[k] > sm[bk])) bk = k;
    if (bk < 0 || (chosen.length && sm[bk] < 0.12 * sm[chosen[0]])) break;
    chosen.push(bk);
  }
  const hueOf = (k) => {
    let x = 0, y = 0;
    for (const j of [k - 1, k, k + 1]) { const q = (j + B) % B; x += cx[q]; y += cy[q]; }
    return ((Math.atan2(y, x) / (2 * Math.PI)) + 1) % 1;
  };
  const satOf = (k) => w[k] > 0 ? ss[k] / w[k] : 0.7;
  const hues = chosen.map(hueOf), sats = chosen.map(satOf);
  if (hues.length === 1) { hues.push(hues[0] + 0.08); hues.push(hues[0] - 0.10); sats.push(sats[0], sats[0]); }
  else if (hues.length === 2) { hues.push(hues[0] - 0.12); sats.push(sats[0]); }
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  return {
    c1: palHsl(hues[0], cl(sats[0], 0.62, 0.92), 0.48),
    c2: palHsl(hues[1], cl(sats[1], 0.65, 0.92), 0.52),
    c3: palHsl(hues[2], cl(sats[2], 0.75, 0.95), 0.60),
    hues: hues.map(h => ((h % 1) + 1) % 1), distinct: chosen.length
  };
}
// ==== PALETTE END ===========================================================

// ============================================================================
// ==== NEON START ============================================================
// Retro-Symbole als Leuchtröhren (Palme, Ananas, Flamingo …). Sie werden einmal in einen Textur-Atlas gezeichnet
// und im Shader als Neon-Kranz ins Mandala eingebaut bzw. als Palmen an der Straße der Synthwave-Fahrt.
// ============================================================================
const NEON_ICONS = {
  palm(c) {
    c.beginPath(); c.moveTo(47, 97); c.quadraticCurveTo(58, 70, 54, 40); c.stroke();
    for (const [x, y] of [[50, 86], [53, 74], [55, 62], [55, 51]]) { c.beginPath(); c.moveTo(x - 4, y + 1.5); c.lineTo(x + 4, y - 1.5); c.stroke(); }
    for (const [cx, cy, x1, y1] of [[30, 22, 10, 38], [44, 14, 28, 8], [66, 12, 86, 18], [82, 26, 94, 48], [36, 36, 22, 60], [72, 40, 82, 64]]) {
      c.beginPath(); c.moveTo(54, 40); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke();
    }
    for (const [x, y] of [[50, 45], [58, 46]]) { c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.stroke(); }
  },
  pineapple(c) {
    c.beginPath(); c.ellipse(50, 64, 19, 27, 0, 0, Math.PI * 2); c.stroke();
    c.save(); c.beginPath(); c.ellipse(50, 64, 17, 25, 0, 0, Math.PI * 2); c.clip();
    for (let k = -3; k <= 3; k++) {
      c.beginPath(); c.moveTo(30 + k * 11, 36); c.lineTo(70 + k * 11, 92); c.stroke();
      c.beginPath(); c.moveTo(70 + k * 11, 36); c.lineTo(30 + k * 11, 92); c.stroke();
    }
    c.restore();
    c.beginPath(); c.moveTo(36, 40); c.lineTo(40, 22); c.lineTo(45, 34); c.lineTo(50, 8); c.lineTo(55, 34); c.lineTo(60, 22); c.lineTo(64, 40); c.stroke();
  },
  flamingo(c) {
    c.beginPath(); c.moveTo(42, 50); c.bezierCurveTo(48, 38, 76, 40, 80, 52); c.bezierCurveTo(76, 62, 54, 66, 42, 50); c.stroke();
    c.beginPath(); c.moveTo(43, 49); c.bezierCurveTo(22, 40, 46, 26, 35, 15); c.stroke();
    c.beginPath(); c.arc(36, 13, 4, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(39.5, 12); c.quadraticCurveTo(47, 14, 45, 23); c.stroke();
    c.beginPath(); c.moveTo(61, 61); c.lineTo(61, 96); c.stroke();
    c.beginPath(); c.moveTo(64, 61); c.lineTo(71, 77); c.lineTo(59, 80); c.stroke();
    c.beginPath(); c.moveTo(56, 47); c.quadraticCurveTo(65, 51, 72, 47); c.stroke();
  },
  cocktail(c) {
    c.beginPath(); c.moveTo(22, 28); c.lineTo(78, 28); c.lineTo(50, 58); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(50, 58); c.lineTo(50, 86); c.moveTo(34, 88); c.lineTo(66, 88); c.stroke();
    c.beginPath(); c.arc(58, 36, 5, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(46, 16); c.lineTo(62, 42); c.stroke();
    c.beginPath(); c.moveTo(66, 28); c.quadraticCurveTo(76, 8, 92, 16); c.lineTo(66, 28); c.stroke();
  },
  sunglasses(c) {
    c.beginPath(); c.moveTo(12, 40); c.lineTo(44, 40); c.lineTo(42, 55); c.quadraticCurveTo(28, 66, 16, 56); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(56, 40); c.lineTo(88, 40); c.lineTo(84, 56); c.quadraticCurveTo(72, 66, 58, 55); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(44, 43); c.quadraticCurveTo(50, 38, 56, 43); c.stroke();
    c.beginPath(); c.moveTo(12, 40); c.lineTo(4, 35); c.moveTo(88, 40); c.lineTo(96, 35); c.stroke();
  },
  bolt(c) { c.beginPath(); c.moveTo(58, 6); c.lineTo(28, 54); c.lineTo(48, 54); c.lineTo(40, 94); c.lineTo(74, 40); c.lineTo(53, 40); c.closePath(); c.stroke(); },
  star(c) { c.beginPath(); c.moveTo(50, 6); c.quadraticCurveTo(54, 46, 94, 50); c.quadraticCurveTo(54, 54, 50, 94); c.quadraticCurveTo(46, 54, 6, 50); c.quadraticCurveTo(46, 46, 50, 6); c.stroke(); },
  wave(c) {
    c.beginPath(); c.moveTo(6, 78); c.bezierCurveTo(30, 78, 30, 30, 58, 26); c.bezierCurveTo(80, 24, 88, 44, 74, 52); c.bezierCurveTo(64, 58, 56, 46, 64, 42); c.stroke();
    c.beginPath(); c.moveTo(6, 90); c.quadraticCurveTo(28, 82, 50, 90); c.quadraticCurveTo(72, 98, 94, 88); c.stroke();
  },
  heart(c) {
    c.beginPath(); c.moveTo(50, 86); c.bezierCurveTo(10, 60, 14, 22, 38, 22); c.bezierCurveTo(46, 22, 50, 30, 50, 34);
    c.bezierCurveTo(50, 30, 54, 22, 62, 22); c.bezierCurveTo(86, 22, 90, 60, 50, 86); c.stroke();
  },
  note(c) {
    c.beginPath(); c.ellipse(30, 78, 11, 8, -0.4, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(72, 70, 11, 8, -0.4, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(40, 75); c.lineTo(40, 18); c.lineTo(82, 10); c.lineTo(82, 67); c.stroke();
    c.beginPath(); c.moveTo(40, 30); c.lineTo(82, 22); c.stroke();
  },
  cassette(c) {
    c.beginPath(); c.roundRect ? c.roundRect(8, 22, 84, 58, 6) : c.rect(8, 22, 84, 58); c.stroke();
    c.beginPath(); c.rect(24, 34, 52, 22); c.stroke();
    for (const x of [36, 64]) { c.beginPath(); c.arc(x, 45, 6, 0, Math.PI * 2); c.stroke(); }
    c.beginPath(); c.moveTo(26, 80); c.lineTo(32, 66); c.lineTo(68, 66); c.lineTo(74, 80); c.stroke();
  },
  car(c) {
    c.beginPath(); c.roundRect ? c.roundRect(8, 52, 84, 26, 5) : c.rect(8, 52, 84, 26); c.stroke();
    c.beginPath(); c.moveTo(26, 52); c.lineTo(34, 30); c.lineTo(66, 30); c.lineTo(74, 52); c.stroke();
    c.beginPath(); c.moveTo(31, 50); c.lineTo(37, 34); c.lineTo(63, 34); c.lineTo(69, 50); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(4, 47); c.lineTo(96, 47); c.moveTo(14, 47); c.lineTo(16, 52); c.moveTo(86, 47); c.lineTo(84, 52); c.stroke();
    c.beginPath(); c.moveTo(13, 60); c.lineTo(39, 60); c.moveTo(61, 60); c.lineTo(87, 60); c.stroke();
    c.beginPath(); c.moveTo(10, 72); c.lineTo(90, 72); c.stroke();
    c.beginPath(); c.rect(44, 63, 12, 6); c.stroke();
    c.beginPath(); c.rect(14, 78, 14, 10); c.rect(72, 78, 14, 10); c.stroke();
  },
  moon(c) {
    c.beginPath(); c.arc(50, 50, 36, Math.PI * 0.35, Math.PI * 1.65); c.stroke();
    c.beginPath(); c.arc(64, 44, 30, Math.PI * 0.62, Math.PI * 1.38, false); c.stroke();
    c.beginPath(); c.moveTo(80, 18); c.lineTo(82, 24); c.lineTo(88, 26); c.lineTo(82, 28); c.lineTo(80, 34); c.lineTo(78, 28); c.lineTo(72, 26); c.lineTo(78, 24); c.closePath(); c.stroke();
  },
};
// Reihenfolge = Feld im Atlas (4 x 4). Feld 0 (Palme) nutzt auch die Synthwave-Fahrt.
const NEON_ATLAS = ['palm', 'pineapple', 'flamingo', 'cocktail', 'sunglasses', 'bolt', 'star', 'wave', 'heart', 'note', 'cassette', 'moon', 'car'];
const NEON_MANDALA = [0, 1, 2, 3, 4, 6, 8, 9, 10, 11];          // für den Neon-Kranz im Mandala

// Zeichnet alle Symbole einmal als weiß leuchtende Röhren in eine 1024er-Textur
function buildIconAtlas() {
  const S = 1024, cell = 256, px = 168, pad = (cell - px) / 2;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
  NEON_ATLAS.forEach((name, i) => {
    const x = (i % 4) * cell + pad, y = Math.floor(i / 4) * cell + pad, k = px / 100;
    for (const [lw, blur, col] of [[5.5, px * 0.09, 'rgba(255,255,255,0.55)'], [3.0, px * 0.03, 'rgba(255,255,255,0.85)'], [1.3, 0, '#fff']]) {
      c.save(); c.translate(x, y); c.scale(k, k);
      c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.shadowColor = '#fff'; c.shadowBlur = blur; c.lineWidth = lw;
      NEON_ICONS[name](c);
      c.restore();
    }
  });
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}
// ==== NEON END ==============================================================
