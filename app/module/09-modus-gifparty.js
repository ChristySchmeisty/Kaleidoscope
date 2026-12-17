// Kaleidoskop – Modus GIF-Party: tanzende GIFs (Tiere usw.) aus einem eigenen Ordner, im Takt der Musik.
// Ablauf je GIF: entpacken -> Hintergrund freistellen (wenn er einfarbig ist) -> Tanzrhythmus erkennen -> im Beat abspielen.
// Tanzen: Schritte/Wipper liegen fast immer auf den Schlägen (Viertel), eine ganze Bewegung (links-rechts) dauert meist 2 Schläge,
// Choreos zählen in 8ern (2 Takte). Deshalb: GIF-Schleife = ganze Zahl Schläge, Wipp-Tiefpunkt liegt auf dem Schlag,
// Schleifen mit 4/8 Schlägen beginnen auf der Eins des Takts.

// ==== GIF-CORE START (reine Rechenfunktionen, laufen im Hintergrund-Thread)
function gifCore() {
  // ---------- GIF entpacken (LZW, Zwischenbilder, Entsorgungsarten, Zeilensprung) ----------
  function lzw(data, minCode, npix) {
    const out = new Uint8Array(npix), clear = 1 << minCode, eoi = clear + 1;
    const prefix = new Int16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
    for (let i = 0; i < clear; i++) { prefix[i] = -1; suffix[i] = i; }
    let size = minCode + 1, mask = (1 << size) - 1, avail = clear + 2, old = -1, first = 0;
    let datum = 0, bits = 0, op = 0, ip = 0;
    while (op < npix) {
      while (bits < size) { if (ip >= data.length) return out; datum |= data[ip++] << bits; bits += 8; }
      let code = datum & mask; datum >>>= size; bits -= size;
      if (code === clear) { size = minCode + 1; mask = (1 << size) - 1; avail = clear + 2; old = -1; continue; }
      if (code === eoi) break;
      if (old === -1) { if (code >= clear) continue; out[op++] = suffix[code]; old = code; first = code; continue; }
      const inCode = code; let sp = 0;
      if (code >= avail) { stack[sp++] = first; code = old; }
      while (code >= clear) { stack[sp++] = suffix[code]; code = prefix[code]; if (sp > 4096) return out; }
      first = suffix[code]; stack[sp++] = first;
      if (avail < 4096) { prefix[avail] = old; suffix[avail] = first; avail++; if ((avail & mask) === 0 && avail < 4096) { size++; mask += avail; } }
      old = inCode;
      while (sp > 0 && op < npix) out[op++] = stack[--sp];
    }
    return out;
  }
  function decode(buf) {
    const b = new Uint8Array(buf);
    if (b[0] !== 71 || b[1] !== 73 || b[2] !== 70) throw new Error('keine GIF-Datei');
    const W = b[6] | b[7] << 8, H = b[8] | b[9] << 8, pk = b[10];
    let p = 13, gct = null;
    if (pk & 0x80) { const n = 2 << (pk & 7); gct = b.subarray(p, p + 3 * n); p += 3 * n; }
    const cv = new Uint8ClampedArray(W * H * 4), frames = [], delays = [];
    let gce = null;
    while (p < b.length) {
      const blk = b[p++];
      if (blk === 0x3B) break;
      if (blk === 0x21) {
        const label = b[p++];
        if (label === 0xF9 && b[p] === 4) { const f = b[p + 1]; gce = { disp: (f >> 2) & 7, tr: (f & 1) ? b[p + 4] : -1, delay: b[p + 2] | b[p + 3] << 8 }; p += 5; }
        while (p < b.length) { const s = b[p++]; if (!s) break; p += s; }
        continue;
      }
      if (blk !== 0x2C) break;
      const fx = b[p] | b[p + 1] << 8, fy = b[p + 2] | b[p + 3] << 8, fw = b[p + 4] | b[p + 5] << 8, fh = b[p + 6] | b[p + 7] << 8, fp = b[p + 8];
      p += 9;
      let ct = gct;
      if (fp & 0x80) { const n = 2 << (fp & 7); ct = b.subarray(p, p + 3 * n); p += 3 * n; }
      const minCode = b[p++];
      let len = 0, q = p;
      while (q < b.length) { const s = b[q++]; if (!s) break; len += s; q += s; }
      const data = new Uint8Array(len); let o = 0;
      while (p < b.length) { const s = b[p++]; if (!s) break; data.set(b.subarray(p, p + s), o); o += s; p += s; }
      const idx = lzw(data, minCode, fw * fh);
      let rows = null;
      if (fp & 0x40) { rows = []; for (const [st, sd] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let y = st; y < fh; y += sd) rows.push(y); }
      const disp = gce ? gce.disp : 0, tr = gce ? gce.tr : -1;
      const saved = disp === 3 ? cv.slice() : null;
      if (ct) for (let y = 0; y < fh; y++) {
        const cy = fy + (rows ? rows[y] : y); if (cy >= H) continue;
        for (let x = 0; x < fw; x++) {
          const cx = fx + x; if (cx >= W) continue;
          const ci = idx[y * fw + x]; if (ci === tr || ci * 3 + 2 >= ct.length) continue;
          const d = (cy * W + cx) * 4; cv[d] = ct[ci * 3]; cv[d + 1] = ct[ci * 3 + 1]; cv[d + 2] = ct[ci * 3 + 2]; cv[d + 3] = 255;
        }
      }
      frames.push(cv.slice());
      let dl = gce ? gce.delay / 100 : 0.1; if (dl <= 0.01) dl = 0.1;              // wie Browser: 0/1 cs -> 100 ms
      delays.push(dl);
      if (disp === 2) { for (let y = fy; y < Math.min(H, fy + fh); y++) cv.fill(0, (y * W + fx) * 4, (y * W + Math.min(W, fx + fw)) * 4); }
      else if (saved) cv.set(saved);
      gce = null;
      if (frames.length >= 400) break;                                               // Riesen-GIFs kappen
    }
    if (!frames.length) throw new Error('GIF ohne Bilder');
    return { w: W, h: H, frames, delays };
  }
  // ---------- verkleinern (Flächenmittel, mit Alpha gewichtet) ----------
  function shrink(dec, maxDim, maxBytes) {
    const { w, h, frames } = dec;
    let s = Math.max(1, Math.max(w, h) / maxDim);
    while ((w / s) * (h / s) * 4 * frames.length > maxBytes) s *= 1.15;
    if (s <= 1.001) return dec;
    const W = Math.max(1, Math.round(w / s)), H = Math.max(1, Math.round(h / s));
    const out = frames.map(f => {
      const o = new Uint8ClampedArray(W * H * 4);
      for (let Y = 0; Y < H; Y++) {
        const y0 = Math.floor(Y * h / H), y1 = Math.max(y0 + 1, Math.floor((Y + 1) * h / H));
        for (let X = 0; X < W; X++) {
          const x0 = Math.floor(X * w / W), x1 = Math.max(x0 + 1, Math.floor((X + 1) * w / W));
          let r = 0, g = 0, bb = 0, a = 0, n = 0;
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4, al = f[i + 3]; r += f[i] * al; g += f[i + 1] * al; bb += f[i + 2] * al; a += al; n++; }
          const d = (Y * W + X) * 4;
          if (a > 0) { o[d] = r / a; o[d + 1] = g / a; o[d + 2] = bb / a; } o[d + 3] = a / n;
        }
      }
      return o;
    });
    return { w: W, h: H, frames: out, delays: dec.delays };
  }
  // ---------- Hintergrund freistellen ----------
  // 'alpha': GIF ist schon durchsichtig. 'key': einfarbiger Rand -> von außen her flutfüllen (Löcher im Tier bleiben erhalten).
  // 'frame': unruhiger Hintergrund -> wird als leuchtendes Bild im Rahmen gezeigt.
  function cut(dec, forceFrame) {
    const { w, h, frames } = dec, N = frames.length;
    const border = [];
    for (let x = 0; x < w; x += Math.max(1, w >> 6)) border.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y += Math.max(1, h >> 6)) border.push(y * w, y * w + w - 1);
    let trans = 0, tot = 0; const R = [], G = [], B = [];
    for (let f = 0; f < N; f += Math.max(1, N >> 4)) for (const i of border) {
      const px = frames[f], a = px[i * 4 + 3]; tot++;
      if (a < 128) trans++; else { R.push(px[i * 4]); G.push(px[i * 4 + 1]); B.push(px[i * 4 + 2]); }
    }
    const opaqueAll = () => { for (const f of frames) for (let i = 3; i < f.length; i += 4) f[i] = 255; };
    if (forceFrame) { opaqueAll(); return { mode: 'frame' }; }
    if (trans / tot > 0.5) return { mode: 'alpha' };
    const med = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1] || 0; };
    const key = [med(R), med(G), med(B)];
    const dist = (px, i) => Math.max(Math.abs(px[i] - key[0]), Math.abs(px[i + 1] - key[1]), Math.abs(px[i + 2] - key[2])) / 255;
    let near = 0; for (let k = 0; k < R.length; k++) if (Math.max(Math.abs(R[k] - key[0]), Math.abs(G[k] - key[1]), Math.abs(B[k] - key[2])) / 255 < 0.11) near++;
    if (near / Math.max(1, R.length) < 0.8) { opaqueAll(); return { mode: 'frame' }; }
    const TH = 0.11, masks = [], q = new Int32Array(w * h);
    let cover = 0;
    for (const px of frames) {
      const bg = new Uint8Array(w * h); let qh = 0, qt = 0;
      const push = (i) => { if (!bg[i] && (px[i * 4 + 3] < 128 || dist(px, i * 4) < TH)) { bg[i] = 1; q[qt++] = i; } };
      for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
      for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
      while (qh < qt) { const i = q[qh++], x = i % w; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
      let fg = 0; for (let i = 0; i < w * h; i++) if (!bg[i]) fg++;
      cover += fg / (w * h) / N; masks.push(bg);
    }
    if (cover < 0.004 || cover > 0.9) { opaqueAll(); return { mode: 'frame' }; }
    for (let f = 0; f < N; f++) {
      const px = frames[f], bg = masks[f];
      for (let i = 0; i < w * h; i++) {
        const d = i * 4;
        if (bg[i]) { px[d + 3] = 0; continue; }
        const x = i % w, edge = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (i >= w && bg[i - w]) || (i < w * (h - 1) && bg[i + w]);
        if (!edge) continue;
        const a = Math.min(1, Math.max(0.2, (dist(px, d) - 0.04) / 0.16));          // weiche Kante + Randfarbe vom Hintergrund befreien
        for (let c = 0; c < 3; c++) px[d + c] = key[c] + (px[d + c] - key[c]) / a;
        px[d + 3] = Math.min(px[d + 3], a * 255);
      }
    }
    return { mode: 'key', key };
  }
  // ---------- Tanzrhythmus erkennen ----------
  function analyze(dec, mode) {
    const { w, h, frames, delays } = dec, N = frames.length, Gs = 20;
    const T = delays.reduce((a, b) => a + b, 0), t0 = []; let acc = 0;
    for (const d of delays) { t0.push(acc); acc += d; }
    // Umriss über alle Bilder (für Füße und Größe)
    let bx0 = w, by0 = h, bx1 = 0, by1 = 0;
    if (mode === 'frame') { bx0 = 0; by0 = 0; bx1 = w; by1 = h; }
    else for (const f of frames) for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (f[(y * w + x) * 4 + 3] > 100) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    if (bx1 <= bx0) { bx0 = 0; by0 = 0; bx1 = w; by1 = h; }
    const bbox = [bx0 / w, by0 / h, Math.min(1, (bx1 + 2) / w), Math.min(1, (by1 + 2) / h)];
    // kleine Merkmalsbilder: Helligkeit*Deckung und Deckung
    const feat = frames.map(f => {
      const v = new Float32Array(Gs * Gs * 2);
      for (let gy = 0; gy < Gs; gy++) for (let gx = 0; gx < Gs; gx++) {
        let l = 0, a = 0, n = 0;
        const ya = Math.floor(gy * h / Gs), yb = Math.max(ya + 1, Math.floor((gy + 1) * h / Gs)), xa = Math.floor(gx * w / Gs), xb = Math.max(xa + 1, Math.floor((gx + 1) * w / Gs));
        for (let y = ya; y < yb; y += 2) for (let x = xa; x < xb; x += 2) { const i = (y * w + x) * 4, al = f[i + 3] / 255; l += al * (0.3 * f[i] + 0.59 * f[i + 1] + 0.11 * f[i + 2]) / 255; a += al; n++; }
        v[(gy * Gs + gx) * 2] = l / n; v[(gy * Gs + gx) * 2 + 1] = mode === 'frame' ? 0 : a / n;
      }
      return v;
    });
    const base = { N, T, bbox, mode, L: 1, k: 1, natBpm: 0, ta: 0, free: true, still: N < 2, conc: 0, bob: 0 };
    if (N < 3 || T < 0.25) return base;
    const D = feat[0].length, mean = new Float32Array(D);
    for (let i = 0; i < N; i++) for (let j = 0; j < D; j++) mean[j] += feat[i][j] * delays[i] / T;
    let V = 0; for (let i = 0; i < N; i++) for (let j = 0; j < D; j++) { const e = feat[i][j] - mean[j]; V += e * e * delays[i] / T; }
    if (V / D < 2e-5) { base.still = true; return base; }                             // praktisch Standbild
    // Fourier-Koeffizient einer Stufenfunktion (jedes Bild hält seine Dauer): exakt statt Abtast-Fehler
    const M = Math.max(1, Math.min(16, Math.floor(N / 2)));
    const basis = [];
    for (let m = 1; m <= M; m++) {
      const om = 2 * Math.PI * m / T, re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) { const a = om * t0[i], b2 = om * (t0[i] + delays[i]); re[i] = (Math.sin(b2) - Math.sin(a)) / (om * T); im[i] = (Math.cos(b2) - Math.cos(a)) / (om * T); }
      basis.push([re, im]);
    }
    const spec = (sig) => basis.map(([re, im]) => { let r = 0, ii = 0; for (let i = 0; i < N; i++) { r += sig[i] * re[i]; ii += sig[i] * im[i]; } return [r, ii]; });
    const P = new Float64Array(M + 1), sig = new Float64Array(N);
    for (let j = 0; j < D; j++) { for (let i = 0; i < N; i++) sig[i] = feat[i][j] - mean[j]; const s = spec(sig); for (let m = 1; m <= M; m++) P[m] += s[m - 1][0] ** 2 + s[m - 1][1] ** 2; }
    const sumP = P.reduce((a, b) => a + b, 0) || 1e-9;
    // k = wie oft sich dieselbe Bewegung in der Schleife wiederholt (Energie nur auf Vielfachen von k)
    let k = 1;
    for (let kk = 2; kk <= M; kk++) { let s = 0; for (let m = kk; m <= M; m += kk) s += P[m]; if (s / sumP > 0.72) k = kk; }
    const sorted = Array.from(P).slice(1).sort((a, b) => b - a);
    const conc = (sorted[0] + (sorted[1] || 0) + (sorted[2] || 0)) / sumP;
    // senkrechte Bewegung (Wippen): Schwerpunkt der sich bewegenden Teile
    const ys = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let sw = 0, sy = 0;
      for (let gy = 0; gy < Gs; gy++) for (let gx = 0; gx < Gs; gx++) {
        const j = (gy * Gs + gx) * 2;
        const wgt = mode === 'frame' ? Math.abs(feat[i][j] - mean[j]) : feat[i][j + 1] + 0.5 * Math.abs(feat[i][j + 1] - mean[j + 1]);
        sw += wgt; sy += wgt * gy;
      }
      ys[i] = sw > 0 ? sy / sw : Gs / 2;
    }
    let ym = 0; for (let i = 0; i < N; i++) ym += ys[i] * delays[i] / T;
    for (let i = 0; i < N; i++) ys[i] -= ym;
    const Y = spec(ys), PY = Y.map(([r, i2]) => r * r + i2 * i2), sumY = PY.reduce((a, b) => a + b, 0) || 1e-12;
    let my = 1; for (let m = 2; m <= M; m++) if (PY[m - 1] > PY[my - 1]) my = m;
    const bob = PY[my - 1] / sumY, bobOk = bob > 0.4 && my % k === 0 && Math.sqrt(2 * PY[my - 1]) > 0.08;   // Amplitude > 0,08 Rasterzellen
    // Schläge pro Schleife
    let L;
    if (bobOk) { L = my; while (60 * L / T > 170 && L % 2 === 0) L /= 2; while (60 * L / T < 62) L *= 2; }
    else {
      let best = 1e9; L = k;
      for (const b of [1, 2, 4, 8]) { const bpm = 60 * k * b / T, c = Math.abs(Math.log(bpm / 110)); if (c < best) { best = c; L = k * b; } }
    }
    let ta = 0;
    if (bobOk) { const [r, i2] = Y[my - 1], om = 2 * Math.PI * my / T, ph = Math.atan2(i2, r); const per = T / my, half = T / N / 2; ta = (((-ph / om) - half) % per + per) % per; }   // tiefster Punkt (Beginn des Bildes, nicht Mitte)   // tiefster Punkt
    return { ...base, L, k, natBpm: 60 * L / T, ta, free: conc < 0.5 && !(bobOk && bob > 0.6), still: false, conc, bob: bobOk ? bob : 0 };
  }
  function premultiply(dec) { for (const f of dec.frames) for (let i = 0; i < f.length; i += 4) { const a = f[i + 3] / 255; f[i] *= a; f[i + 1] *= a; f[i + 2] *= a; } }
  function thumb(dec, S) {
    const { w, h } = dec, f = dec.frames[0], o = new Uint8ClampedArray(S * S * 4), s = Math.max(w, h) / S, ox = (S - w / s) / 2, oy = (S - h / s) / 2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const sx = Math.floor((x - ox) * s), sy = Math.floor((y - oy) * s), d = (y * S + x) * 4;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const i = (sy * w + sx) * 4; o[d] = f[i]; o[d + 1] = f[i + 1]; o[d + 2] = f[i + 2]; o[d + 3] = f[i + 3];
    }
    return o;
  }
  // alles zusammen: Datei -> fertige Bilder + Rhythmus
  function process(buf, opt) {
    opt = opt || {};
    let dec = decode(buf);
    dec = shrink(dec, opt.maxDim || 512, opt.maxBytes || 80e6);
    const c = cut(dec, opt.frame);
    const info = analyze(dec, c.mode);
    info.key = c.key || null; info.w = dec.w; info.h = dec.h;
    const th = thumb(dec, 40);
    premultiply(dec);
    return { w: dec.w, h: dec.h, frames: dec.frames, delays: dec.delays, info, thumb: th };
  }
  return { decode, shrink, cut, analyze, process, lzw };
}
// ==== GIF-CORE END

// ---------- Ablage: GIFs bleiben in der App gespeichert (IndexedDB), auch nach Neustart ----------
const GIFDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('kaleido-gifs', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('bytes'); d.createObjectStore('info', { keyPath: 'name' }); d.createObjectStore('meta'); };
      r.onsuccess = () => res(this.db = r.result); r.onerror = () => rej(r.error);
    });
  },
  run(store, mode, fn) {
    return this.open().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && 'result' in req ? req.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));
  },
  get: (st, k) => GIFDB.run(st, 'readonly', s => s.get(k)),
  put: (st, v, k) => GIFDB.run(st, 'readwrite', s => k === undefined ? s.put(v) : s.put(v, k)),
  del: (st, k) => GIFDB.run(st, 'readwrite', s => s.delete(k)),
  all: (st) => GIFDB.run(st, 'readonly', s => s.getAll()),
};

// ---------- Bühnen-Shader: Bühne + bis zu 5 Tänzer in einem Durchgang ----------
const DANCE_MAX = 5;
const DANCE_FS = (() => {
  let per = '', uni = '';
  for (let i = 0; i < DANCE_MAX; i++) {
    uni += `uniform sampler2D u_ta${i}, u_tb${i}; uniform vec4 u_r${i}, u_d${i}, u_b${i};\n`;
    per += `
  if (u_d${i}.y > 0.003) {
    vec4 r = u_r${i}; vec4 dd = u_d${i}; vec2 sz = r.zw - r.xy; float fl = u_b${i}.z;
    // Schatten unter den Füßen
    { vec2 e = (P - vec2(u_b${i}.x, fl)) / vec2(u_b${i}.y, u_b${i}.y * 0.17); col *= 1.0 - 0.62 * dd.y * exp(-dot(e, e) * 1.5); }
    // Spiegelung im Boden
    if (P.y < fl && u_bgMode < 0.5) {
      vec2 qm = (vec2(P.x, 2.0 * fl - P.y) - r.xy) / sz;
      if (qm.x > 0.0 && qm.x < 1.0 && qm.y > 0.0 && qm.y < 1.0) {
        vec2 tm = vec2(dd.w > 0.5 ? 1.0 - qm.x : qm.x, 1.0 - qm.y);
        vec4 s = mix(texture(u_ta${i}, tm), texture(u_tb${i}, tm), dd.x);
        s = frameIt(s, qm, sz, dd.z);
        float k = 0.2 * dd.y * smoothstep(0.18 * sz.y, 0.0, fl - P.y);
        col = col * (1.0 - s.a * k) + s.rgb * k * 0.85;
      }
    }
    vec2 q = (P - r.xy) / sz;
    if (dd.z > 0.5) { float g = sdBox(q, sz); col += mix(u_c1, u_c2, q.y) * 0.22 * dd.y * exp(-max(g, 0.0) / 0.012) * step(0.0, g); }   // Leuchtrahmen
    if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
      vec2 tq = vec2(dd.w > 0.5 ? 1.0 - q.x : q.x, 1.0 - q.y);   // w = gespiegelt
      vec4 s = mix(texture(u_ta${i}, tq), texture(u_tb${i}, tq), dd.x);
      s = frameIt(s, q, sz, dd.z);
      if (dd.z < 0.5) {                                          // farbiges Seitenlicht der Scheinwerfer am Umriss
        float ox = 0.012 / sz.x;
        float aL = texture(u_ta${i}, tq - vec2(ox, 0.0)).a, aR = texture(u_ta${i}, tq + vec2(ox, 0.0)).a;
        s.rgb += (u_c1 * max(s.a - aL, 0.0) + u_c2 * max(s.a - aR, 0.0)) * 0.32 * s.a;
      }
      col = col * (1.0 - s.a * dd.y) + s.rgb * dd.y * 1.06;
    }
  }`;
  }
  return `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res; uniform float u_t, u_m, u_en, u_bgMode, u_fade, u_lock, u_chaos;
uniform vec3 u_c1, u_c2, u_c3;
uniform sampler2D u_bg;
${uni}
const float HZ = 0.36;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 pal(float r) { return r < 0.33 ? u_c1 : r < 0.66 ? u_c2 : u_c3; }
float sdBox(vec2 q, vec2 sz) { vec2 d = (abs(q - 0.5) - 0.5) * sz; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
vec4 frameIt(vec4 s, vec2 q, vec2 sz, float framed) {
  if (framed < 0.5) return s;
  vec2 d = (abs(q - 0.5) - 0.5) * sz + 0.02; float g = length(max(d, 0.0)) - 0.02;   // runde Ecken
  float m = smoothstep(0.002, -0.002, g);
  return vec4(s.rgb + vec3(0.02, 0.02, 0.03) * (1.0 - s.a), 1.0) * m;
}
vec3 wall(vec2 P) {
  float g = smoothstep(1.05, HZ, P.y);
  vec3 c = mix(vec3(0.006, 0.005, 0.014), mix(u_c3, u_c1, 0.5) * 0.09 + 0.008, g * g);
  c *= 0.8 + 0.3 * (0.5 + 0.5 * sin(P.x * 38.0 + 2.0 * sin(P.x * 5.0 + u_t * 0.05)));   // Vorhangfalten
  // Lichtpunkte der Discokugel, wandern ganz langsam
  vec2 s = vec2(P.x + u_t * 0.022, P.y) * 24.0, id = floor(s);
  float r = h21(id), d = length(fract(s) - 0.5 - (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.6);
  c += pal(h21(id + 1.7)) * exp(-d * d * 70.0) * step(0.6, r) * (0.45 + 0.35 * sin(u_t * 0.6 + r * 40.0)) * 0.42 * smoothstep(HZ, HZ + 0.12, P.y);
  return c;
}
vec3 stage(vec2 P, float ar) {
  vec2 uv = gl_FragCoord.xy / u_res;
  if (u_bgMode > 2.5) return texture(u_bg, uv).rgb;            // weiterer Durchgang: nur Tänzer obendrauf
  if (u_bgMode > 0.5 && u_bgMode < 1.5) { vec3 k = texture(u_bg, uv).rgb * 0.4; return k * mix(0.3, 1.0, smoothstep(0.0, HZ + 0.1, P.y)); }
  vec3 col;
  if (u_bgMode > 1.5) col = mix(vec3(0.003, 0.003, 0.008), vec3(0.025, 0.02, 0.045), smoothstep(0.0, 0.9, P.y));
  else if (P.y > HZ) col = wall(P);
  else {
    float z = 0.22 / (HZ - P.y + 0.002);
    vec2 f = vec2(P.x * z, z);
    vec2 id = floor(f * 1.5), fr = fract(f * 1.5);
    col = vec3(0.012, 0.01, 0.02) + wall(vec2(P.x, 2.0 * HZ - P.y)) * 0.25;          // glänzender Boden
    // Fliesen blitzen auf jeden Schlag: neue Auswahl, kurz an, weich aus (auf der Eins mehr). Ohne Musik nur sanftes Glimmen.
    float bt = floor(u_m), fb = fract(u_m), one = step(mod(bt, 4.0), 0.5), f2 = fract(u_m / 2.0);
    float glow = step(h21(id + floor(u_m / 2.0) * 17.3), 0.1) * smoothstep(0.0, 0.3, f2) * pow(1.0 - f2, 1.2);
    float flash = step(h21(id + bt * 17.3), 0.15 + 0.08 * one + 0.4 * u_chaos) * smoothstep(0.0, 0.03, fb) * exp(-fb * 3.2);
    col += pal(h21(id * 1.7 + bt * u_chaos)) * (mix(glow * 0.22, flash * 0.45, u_lock) + flash * 0.5 * u_chaos) * smoothstep(7.0, 1.0, z);
    float edge = min(min(fr.x, 1.0 - fr.x), min(fr.y, 1.0 - fr.y));
    col *= 0.75 + 0.25 * smoothstep(0.0, 0.04, edge);
    for (int j = 0; j < 3; j++) {                                // Lichtkegel auf dem Boden
      float fj = float(j);
      vec2 pc = vec2(sin(u_m * 3.14159 / 16.0 + fj * 2.1) * 1.3, 1.4 + 0.5 * sin(u_m * 3.14159 / 24.0 + fj * 1.3));
      vec2 e = f - pc; col += pal(fj / 3.0 + 0.1) * exp(-dot(e, e) * 2.2) * 0.22 * (0.7 + 0.4 * u_en) * smoothstep(8.0, 1.0, z);
    }
  }
  if (u_bgMode < 0.5) {
    for (int j = 0; j < 3; j++) {                                // Scheinwerfer-Strahlen
      float fj = float(j);
      vec2 pc = vec2(sin(u_m * 3.14159 / 16.0 + fj * 2.1) * 1.3, 1.4 + 0.5 * sin(u_m * 3.14159 / 24.0 + fj * 1.3));
      vec2 B = vec2(pc.x / pc.y, HZ - 0.22 / pc.y), A = vec2((fj - 1.0) * 0.8, 1.08);
      vec2 ab = B - A; float t = clamp(dot(P - A, ab) / dot(ab, ab), 0.0, 1.0);
      float d = length(P - A - ab * t), wdt = 0.015 + 0.14 * t;
      col += pal(fj / 3.0 + 0.1) * exp(-(d * d) / (wdt * wdt)) * 0.08 * (0.5 + 0.5 * t) * (0.7 + 0.4 * u_en);
    }
    // Discokugel
    vec2 q = (P - vec2(0.0, 0.93)) / 0.045;
    float l = length(q);
    col = mix(col, vec3(0.5), smoothstep(0.0015, 0.0, abs(P.x)) * step(0.97, P.y) * 0.4);
    if (l < 1.0) {
      float zz = sqrt(1.0 - l * l);
      vec2 cell = floor(vec2((atan(q.x, zz) + u_t * 0.25) * 6.0, asin(clamp(q.y, -1.0, 1.0)) * 6.0));
      vec3 b = vec3(0.12 + 0.8 * pow(h21(cell), 7.0)) * (0.35 + 0.65 * zz) + pal(h21(cell + 2.0)) * 0.1;
      col = mix(col, b, smoothstep(1.0, 0.93, l));
    }
  }
  return col;
}
void main() {
  float ar = u_res.x / u_res.y;
  vec2 P = vec2((gl_FragCoord.x / u_res.x - 0.5) * ar, gl_FragCoord.y / u_res.y);
  vec3 col = stage(P, ar);
${per}
  vec2 c = gl_FragCoord.xy / u_res - 0.5;
  if (u_bgMode > 2.5) { o = vec4(col, 1.0); return; }
  col *= 1.0 - 0.45 * dot(c, c);
  o = vec4(col * u_fade, 1.0);
}`;
})();

// Aufstellungen: x (Bildschirmbreiten-Einheiten), Boden-Höhe (je höher, desto weiter hinten) und Grundgröße
const DANCE_LAYOUT = {
  1: { h: 0.6, s: [[0, 0.09]] },
  2: { h: 0.48, s: [[-0.4, 0.11], [0.4, 0.11]] },
  3: { h: 0.43, s: [[-0.54, 0.1], [0, 0.17], [0.54, 0.1]] },
  4: { h: 0.37, s: [[-0.63, 0.09], [-0.21, 0.16], [0.21, 0.16], [0.63, 0.09]] },
  5: { h: 0.35, s: [[-0.7, 0.08], [-0.36, 0.14], [0, 0.19], [0.36, 0.14], [0.7, 0.08]] },
};
const DANCE_COUNT = [1, 2, 3, 5, 0];                 // 0 = wechselnd nach Energie
const DANCE_SWAP = [90, 45, 0, -1];                  // Sekunden; 0 = pro Song, -1 = nie
const DANCE_CHAOS = [0, 1000, 100];                  // Chaos-Moment: aus / 1 zu 1000 pro Takt / 1 zu 100

const DANCE = window.DANCE = {
  ok: false, lib: [], cache: new Map(), loading: new Map(), slots: [], bag: [],
  set: { count: 2, bg: 0, beat: 0, swap: 1, smooth: 0, chaos: 1 }, chaos: null, lastBar: 0, lockSm: 0,
  ov: {}, m: 0, rate: 105 / 60, wasLocked: false, freeze: 1, swapT: 0, autoN: 3, autoT: 0, bpmSm: 105, status: '', srcNote: '',
  init() {
    if (this.ok || !IS_GL2) return this.ok;
    const VS = '#version 300 es\nin vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
    this.prog = makeProgram(VS, DANCE_FS);
    if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) return false;
    this.U = {}; this.u = (n) => this.U[n] !== undefined ? this.U[n] : (this.U[n] = gl.getUniformLocation(this.prog, n));
    this.dummy = this.mkTex(1, 1);
    try { this.ov = JSON.parse(LS.get('kal.gifOv') || '{}'); } catch (e) { this.ov = {}; }
    this.startWorker();
    this.ok = true;
    this.loadLib().then(() => this.tryStoredFolder());
    return true;
  },
  // ---- Hintergrund-Thread zum Entpacken ----
  startWorker() {
    this.jobs = new Map(); this.jobId = 0;
    try {
      const src = `${gifCore.toString()}\nconst C = gifCore();\nonmessage = (e) => { const { id, buf, opt } = e.data; try { const r = C.process(buf, opt); postMessage({ id, r }, r.frames.map(f => f.buffer)); } catch (err) { postMessage({ id, err: String(err && err.message || err) }); } };`;
      this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this.worker.onmessage = (e) => { const j = this.jobs.get(e.data.id); this.jobs.delete(e.data.id); if (j) e.data.err ? j.rej(new Error(e.data.err)) : j.res(e.data.r); };
      this.worker.onerror = () => { this.worker = null; };
    } catch (e) { this.worker = null; }
  },
  process(buf, opt) {
    if (this.worker) return new Promise((res, rej) => { const id = ++this.jobId; this.jobs.set(id, { res, rej }); this.worker.postMessage({ id, buf, opt }, [buf]); });
    return new Promise((res, rej) => setTimeout(() => { try { res(gifCore().process(buf, opt)); } catch (e) { rej(e); } }, 0));
  },
  // ---- Bibliothek ----
  async loadLib() {
    try { this.lib = (await GIFDB.all('info')).sort((a, b) => a.name.localeCompare(b.name)); } catch (e) { this.lib = []; }
    this.refreshList(); this.analyzeMissing(); if (!this.srcNote) this.note('');
  },
  saveOv() { LS.set('kal.gifOv', JSON.stringify(this.ov)); },
  isOn(name) { return !(this.ov[name] && this.ov[name].off); },
  async addFiles(files, mirror) {
    const gifs = files.filter(f => /\.gif$/i.test(f.name));
    let added = 0;
    const known = new Map(this.lib.map(e => [e.name, e]));
    for (const f of gifs) {
      const name = f.relName || f.name, old = known.get(name);
      if (old && old.size === f.size && old.mod === f.lastModified) { known.delete(name); continue; }
      const buf = await f.arrayBuffer();
      await GIFDB.put('bytes', buf, name);
      await GIFDB.put('info', { name, size: f.size, mod: f.lastModified, info: null, thumb: null });
      this.cache.delete(name); known.delete(name); added++;
    }
    if (mirror) for (const name of known.keys()) { await GIFDB.del('bytes', name); await GIFDB.del('info', name); this.cache.delete(name); }   // im Ordner gelöscht
    await this.loadLib();
    this.bag = [];
    return { total: gifs.length, added };
  },
  async readDir(dir, prefix, out, depth) {
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'file' && /\.gif$/i.test(name)) { const f = await h.getFile(); f.relName = prefix + name; out.push(f); }
      else if (h.kind === 'directory' && depth < 2) await this.readDir(h, prefix + name + '/', out, depth + 1);
    }
    return out;
  },
  async scanHandle(dir, ask) {
    try {
      let perm = await dir.queryPermission({ mode: 'read' });
      if (perm !== 'granted' && ask) perm = await dir.requestPermission({ mode: 'read' });
      if (perm !== 'granted') return false;
      const files = await this.readDir(dir, '', [], 0);
      const r = await this.addFiles(files, true);
      this.note(`${r.total} GIFs im Ordner „${dir.name}“` + (r.added ? ` (${r.added} neu)` : ''));
      return true;
    } catch (e) { return false; }
  },
  async tryStoredFolder() {
    let h = null; try { h = await GIFDB.get('meta', 'dir'); } catch (e) {}
    if (h && await this.scanHandle(h, false)) return;
    this.note(this.lib.length ? `${this.lib.length} GIFs gespeichert` + (h ? ' – „↻ Neu einlesen“ holt neue aus dem Ordner' : '') : '');
  },
  async pickFolder() {
    if (window.showDirectoryPicker) {
      try {
        const h = await window.showDirectoryPicker({ id: 'kaleido-gifs', mode: 'read' });
        try { await GIFDB.put('meta', h, 'dir'); } catch (e) {}
        if (await this.scanHandle(h, true)) return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    document.getElementById('gifDirInput').click();                 // Ersatzweg: klassische Ordnerauswahl
  },
  async rescan() {
    let h = null; try { h = await GIFDB.get('meta', 'dir'); } catch (e) {}
    if (h && await this.scanHandle(h, true)) return;
    this.pickFolder();
  },
  note(t) { this.srcNote = t; const el = document.getElementById('gifSrcNote'); if (el) el.textContent = t || (this.lib.length ? `${this.lib.length} GIFs gespeichert.` : '') || 'Noch keine GIFs. Lege einen Ordner mit tanzenden GIFs an und wähle ihn hier aus – oder zieh GIFs einfach ins Fenster.'; this.updateEmpty(); },
  updateEmpty() { const el = document.getElementById('gifEmpty'); if (el) el.style.display = ((modeNext || appMode) === 'gif' && !this.lib.length) ? '' : 'none'; },
  // ---- GIF laden (aus der Ablage, im Hintergrund entpackt) ----
  async get(name, small) {
    if (this.cache.has(name)) return this.cache.get(name);
    const key = small ? name + '#klein' : name;
    if (small && this.cache.has(key)) return this.cache.get(key);
    if (this.loading.has(key)) return this.loading.get(key);
    const pr = (async () => {
      const buf = await GIFDB.get('bytes', name);
      if (!buf) throw new Error('fehlt');
      const ov = this.ov[name] || {};
      const r = await this.process(buf, small ? { frame: !!ov.frame, maxDim: 256, maxBytes: 16e6 } : { frame: !!ov.frame, maxDim: PERF.cur().gifDim, maxBytes: PERF.level === 'light' ? 24e6 : 80e6 });
      const cum = []; let a = 0; for (const d of r.delays) { cum.push(a); a += d; }
      const e = { name, w: r.w, h: r.h, frames: r.frames, delays: r.delays, cum, info: r.info };
      this.cache.set(key, e); this.trimCache();
      if (small) return e;
      const rec = this.lib.find(x => x.name === name);
      if (rec && (!rec.info || !rec.thumb || rec.forceFrame !== !!ov.frame)) {
        rec.info = r.info; rec.thumb = this.thumbURL(r.thumb); rec.forceFrame = !!ov.frame;
        GIFDB.put('info', rec).catch(() => {}); this.refreshList();
      }
      return e;
    })();
    this.loading.set(key, pr);
    try { return await pr; } finally { this.loading.delete(key); }
  },
  trimCache() {
    const keep = new Set(this.slots.map(d => d.name));
    if (this.chaos) for (const l of this.chaos.leaders) keep.add(l.key);
    for (const k of this.cache.keys()) { if (this.cache.size <= 8) break; if (!keep.has(k)) this.cache.delete(k); }
  },
  thumbURL(px) {
    const c = document.createElement('canvas'); c.width = c.height = 40;
    const x = c.getContext('2d'); x.fillStyle = '#15131c'; x.fillRect(0, 0, 40, 40);
    const t = document.createElement('canvas'); t.width = t.height = 40; t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), 40, 40), 0, 0);
    x.drawImage(t, 0, 0); return c.toDataURL('image/png');
  },
  async analyzeMissing() {
    if (this.analyzing) return; this.analyzing = true;
    try {
      for (const rec of this.lib.slice()) {
        if (rec.info && rec.thumb) continue;
        try { const buf = await GIFDB.get('bytes', rec.name); if (!buf) continue; const r = await this.process(buf, { frame: !!(this.ov[rec.name] || {}).frame });
          rec.info = r.info; rec.thumb = this.thumbURL(r.thumb); await GIFDB.put('info', rec); this.refreshList(); } catch (e) { rec.bad = true; }
      }
    } finally { this.analyzing = false; }
  },
  // ---- Bühne ----
  mkTex(w, h) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, t);   // Einheit 14 nur zum Hochladen
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, w, h };
  },
  upload(tex, e, i) {
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, tex.t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, e.w, e.h, gl.RGBA, gl.UNSIGNED_BYTE, e.frames[i]);
  },
  pool() { return this.lib.filter(r => this.isOn(r.name) && !r.bad).map(r => r.name); },
  nextName(exclude) {
    const pool = this.pool(); if (!pool.length) return null;
    for (let tries = 0; tries < 2; tries++) {
      if (!this.bag.length) { this.bag = pool.slice(); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
      while (this.bag.length) { const n = this.bag.pop(); if (pool.includes(n) && !exclude.has(n)) return n; }
    }
    return pool.length > exclude.size ? pool.find(n => !exclude.has(n)) : pool[Math.floor(Math.random() * pool.length)];
  },
  wantCount() { const c = DANCE_COUNT[this.set.count]; return Math.max(1, Math.min(DANCE_MAX, PERF.cur().gifMax, c || this.autoN, Math.max(1, this.pool().length))); },
  active() { return this.slots.filter(d => !d.leaving); },
  spawn(name, slotIdx) {
    if (!name) return null;
    const d = { name, slot: slotIdx, a: 0, leaving: false, ready: false, p: 0, iA: -1, iB: -1, texA: null, texB: null, x: null, f: 1, born: performance.now() };
    this.slots.push(d);
    this.get(name).then(e => { d.e = e; d.ready = true; d.init = true; }).catch(() => { d.leaving = true; d.dead = true; const r = this.lib.find(x => x.name === name); if (r) r.bad = true; });
    return d;
  },
  swapOne(d) {
    if (!d) { const act = this.active().filter(x => x.ready); if (!act.length) return; d = act.reduce((a, b) => a.born < b.born ? a : b); }
    const ex = new Set(this.slots.filter(x => !x.leaving).map(x => x.name));
    const n = this.nextName(ex); if (!n || ex.has(n)) return;            // kein anderes GIF frei -> bleibt
    d.leaving = true; this.spawn(n, d.slot);
  },
  show(name) {                                             // „jetzt zeigen“ aus der Liste: ersetzt den Tänzer in der Mitte
    const act = this.active(); const L = act.length;
    const mid = act.find(d => d.slot === Math.floor(L / 2)) || act[0];
    if (mid) { mid.leaving = true; this.spawn(name, mid.slot); } else this.spawn(name, 0);
  },
  onTrack() { if (this.ok && DANCE_SWAP[this.set.swap] === 0 && appMode === 'gif') this.active().forEach((d, i) => setTimeout(() => !d.leaving && this.swapOne(d), 300 + i * 1400)); },
  beatsPerLoop(d) {                                        // wie viele Musik-Schläge eine GIF-Schleife dauert
    const I = d.e.info, ov = this.ov[d.name] || {};
    if (I.free) {                                          // kein Rhythmus erkannt: Länge auf ganze Schläge runden (Start immer auf dem Schlag)
      const beats = I.T * this.bpmSm / 60; let best = 1, bc = 1e9;
      for (const c of [1, 2, 3, 4, 6, 8, 12, 16]) { const k = Math.abs(Math.log(c / beats)) + (c & (c - 1) ? 0.08 : 0); if (k < bc) { bc = k; best = c; } }
      return best * (ov.mul || 1) * (this.set.beat === 2 ? 2 : 1);
    }
    const L = I.L * (ov.mul || 1);
    const nat = 60 * L / I.T;                              // eigenes Tempo des GIFs
    let f;
    if (this.set.beat === 1) f = 1;
    else {
      const opts = [0.5, 1, 2].filter(o => Number.isInteger(L * o) || o >= 1);   // Schleife muss ganze Schläge dauern
      const cost = (o) => { const sp = this.bpmSm / (nat * o); return Math.abs(Math.log(sp)) + (sp > 1 ? 0.12 : 0); };   // lieber etwas langsamer
      f = d.fSel && cost(d.fSel) < cost(opts.reduce((a, b) => cost(a) < cost(b) ? a : b)) + 0.1 ? d.fSel : opts.reduce((a, b) => cost(a) < cost(b) ? a : b);
      d.fSel = f;
      if (this.set.beat === 2) f *= 2;
    }
    return L * f;
  },
  step(dt, ctx) {
    if (!this.ok) return;
    this.updateEmpty();
    // Musik-Uhr: zählt Schläge, rastet auf Beat und Takt-Eins ein (nur sanfte Tempo-Korrektur, nie springen)
    const m0 = this.m;
    if (ctx.lockOk) {
      this.bpmSm += (ctx.bpm - this.bpmSm) * (1 - Math.exp(-dt / 3));
      const tgt = ((ctx.bar || 0) + ctx.beatPh) % 4;
      let err = tgt - (this.m % 4); err -= 4 * Math.round(err / 4);
      if (!this.wasLocked && Math.abs(err) > 0.25) this.m += err;
      else this.m += dt * this.bpmSm / 60 * (1 + Math.max(-0.12, Math.min(0.12, err * 0.6)));
      this.wasLocked = true;
    } else { this.m += dt * this.bpmSm / 60 * (1 - 0.3 * ctx.idle); this.wasLocked = false; }
    const dm = this.m - m0;                                  // so weit ist die Musik in diesem Bild gelaufen
    this.freeze += ((ctx.paused ? 0 : 1) - this.freeze) * (1 - Math.exp(-dt / 0.35));
    // wie viele tanzen?
    if (DANCE_COUNT[this.set.count] === 0) {
      this.autoT -= dt;
      const want = ctx.energy < 0.25 ? 2 : ctx.energy < 0.5 ? 3 : 5;
      if (this.autoT <= 0 && want !== this.autoN) { this.autoN = want; this.autoT = 40; }
    }
    const n = this.wantCount();
    let act = this.active();
    while (act.length > n) { const d = act.reduce((a, b) => a.born < b.born ? a : b); d.leaving = true; act = this.active(); }
    if (act.length < n && this.pool().length) {
      const ex = new Set(act.map(x => x.name)); const nm = this.nextName(ex);
      if (nm && !(ex.has(nm) && this.pool().length > act.length)) this.spawn(nm, act.length);
      act = this.active();
    }
    act.sort((a, b) => a.slot - b.slot).forEach((d, i) => d.slot = i);
    // Wechsel nach Zeit (auf der Takt-Eins)
    const sw = DANCE_SWAP[this.set.swap];
    if (sw > 0 && act.length) {
      this.swapT += dt;
      const per = act.length > 1 ? sw : sw * 1.5;
      if (this.swapT > per && (this.m % 4) < dt * this.bpmSm / 60 * 1.5) { this.swapT = 0; this.swapOne(); }
    }
    // Tänzer bewegen
    const lay = DANCE_LAYOUT[Math.max(1, act.length)] || DANCE_LAYOUT[1];
    for (const d of this.slots) {
      const s = lay.s[Math.min(d.slot, lay.s.length - 1)];
      const tx = s[0], tfy = s[1], th = lay.h * (HZ_D - tfy) / (HZ_D - 0.09);
      if (d.x === null) { d.x = tx; d.fy = tfy; d.h = th; }
      const k = 1 - Math.exp(-dt / 1.4);
      d.x += (tx - d.x) * k; d.fy += (tfy - d.fy) * k; d.h += (th - d.h) * k;
      const tgtA = d.leaving ? 0 : d.ready ? 1 : 0;
      d.a += (tgtA - d.a) * (1 - Math.exp(-dt / (d.leaving ? 0.6 : 0.8)));
      if (!d.ready) continue;
      const I = d.e.info;
      if (I.still) { d.p = 0; continue; }
      this.phaseStep(d, dt, dm, ctx);
    }
    for (const d of this.slots) if (d.leaving && d.a < 0.004 && d.texA) { gl.deleteTexture(d.texA.t); gl.deleteTexture(d.texB.t); d.texA = d.texB = null; }
    this.slots = this.slots.filter(d => !(d.leaving && d.a < 0.004));
    this.chaosStep(dt, dm, ctx);
    this.trimCache();
  },
  phaseStep(d, dt, dm, ctx) {                              // Abspielposition eines GIFs (0..1) im Takt halten
      const I = d.e.info;
      if (ctx.lockOk) {
        const Lb = this.beatsPerLoop(d);
        const target = ((this.m / Lb + (I.free ? 0 : I.ta / I.T)) % 1 + 1) % 1;
        if (d.init) { d.p = target; d.init = false; }
        d.p += (dm / Lb) * this.freeze;                      // läuft mit der Musik-Uhr mit …
        const cyc = I.free ? 1 : 1 / Math.max(1, I.k);                   // gleiche Bewegung wiederholt sich k-mal: kürzester Weg
        let err = (target - d.p) % cyc; if (err > cyc / 2) err -= cyc; if (err < -cyc / 2) err += cyc;
        const cmax = 0.15 * Math.abs(dm) / Lb * this.freeze; // … und rückt höchstens 15 % schneller/langsamer auf den Schlag
        d.p += Math.max(-cmax, Math.min(cmax, err * Math.min(1, dt * 3)));
      } else { d.init = false; d.p += dt / I.T * (1 - 0.25 * ctx.idle) * this.freeze; }
      d.p = ((d.p % 1) + 1) % 1;
  },
  prepare(d) {                                             // aktuelle Bilder hochladen (nur wenn sie wechseln)
    const e = d.e, N = e.frames.length;
    if (!d.texA || d.texA.w !== e.w || d.texA.h !== e.h) { d.texA = this.mkTex(e.w, e.h); d.texB = this.mkTex(e.w, e.h); d.iA = d.iB = -1; }
    const t = d.p * e.info.T; let i = 0, lo = 0, hi = N - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (e.cum[mid] <= t) { i = mid; lo = mid + 1; } else hi = mid - 1; }
    const j = (i + 1) % N, frac = Math.min(1, (t - e.cum[i]) / e.delays[i]);
    if (d.iA !== i) { this.upload(d.texA, e, i); d.iA = i; }
    if (this.set.smooth === 0 && N > 1 && d.iB !== j) { this.upload(d.texB, e, j); d.iB = j; }
    if (!(this.set.smooth === 0 && N > 1)) return 0;
    const x = Math.max(0, (frac - 0.55) / 0.45); return x * x * (3 - 2 * x) * 0.7;   // erst gegen Ende des Bildes sanft ins nächste blenden
  },
  // ein Zeichen-Eintrag: Texturen, Rechteck, Parameter
  item(d, ar) {
    const mixF = this.prepare(d), I = d.e.info, bb = I.bbox, framed = I.mode === 'frame';
    // Größe: der Körper (Umriss) bekommt die Zielhöhe, Füße stehen auf dem Boden
    let ch = d.h * (framed ? 0.82 : 1), imgH = ch / Math.max(0.05, bb[3] - bb[1]), imgW = imgH * d.e.w / d.e.h;
    const maxW = (DANCE_LAYOUT[Math.max(1, this.active().length)] || DANCE_LAYOUT[1]).h * 1.5;
    const cw = imgW * (bb[2] - bb[0]); if (cw > maxW) { const k = maxW / cw; imgW *= k; imgH *= k; ch *= k; }
    let sx = 1, sy = 1;
    if (I.still) { const b = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * this.m), 3) * this.freeze; sy = 1 - 0.05 * b; sx = 1 + 0.03 * b; }   // Standbild wippt sanft
    imgW *= sx; imgH *= sy;
    const enter = (1 - d.a) * (d.leaving ? -0.015 : 0.03);   // beim Kommen leicht absinken, beim Gehen leicht nach unten
    const footY = d.fy + (framed ? 0.006 : 0) + enter;
    const cx = d.x * ar / 1.78, y0 = footY - imgH * (1 - bb[3]), x0 = cx - imgW * (bb[0] + bb[2]) / 2;
    return { tA: d.texA, tB: mixF > 0 ? d.texB : d.texA, r: [x0, y0, x0 + imgW, y0 + imgH], d: [mixF, d.a, framed ? 1 : 0, 0], b: [cx, imgW * (bb[2] - bb[0]) * 0.55, footY, 0] };
  },
  pass(dst, items, bgTex, bgMode, fade) {
    const u = (n) => this.u(n);
    gl.uniform1f(u('u_bgMode'), bgMode); gl.uniform1f(u('u_fade'), fade);
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, bgTex || this.dummy.t); gl.uniform1i(u('u_bg'), 15);
    for (let i = 0; i < DANCE_MAX; i++) {
      const it = items[i];
      gl.activeTexture(gl.TEXTURE4 + 2 * i); gl.bindTexture(gl.TEXTURE_2D, it ? it.tA.t : this.dummy.t); gl.uniform1i(u('u_ta' + i), 4 + 2 * i);
      gl.activeTexture(gl.TEXTURE5 + 2 * i); gl.bindTexture(gl.TEXTURE_2D, it ? it.tB.t : this.dummy.t); gl.uniform1i(u('u_tb' + i), 5 + 2 * i);
      if (!it) { gl.uniform4f(u('u_d' + i), 0, 0, 0, 0); continue; }
      gl.uniform4fv(u('u_r' + i), it.r); gl.uniform4fv(u('u_d' + i), it.d); gl.uniform4fv(u('u_b' + i), it.b);
    }
    drawTo(dst);
  },
  render(dst, cols, energy, fade, bgTex) {
    const u = (n) => this.u(n);
    gl.useProgram(this.prog);
    gl.uniform2f(u('u_res'), dst.w, dst.h); gl.uniform1f(u('u_t'), performance.now() / 1000); gl.uniform1f(u('u_m'), this.m);
    gl.uniform1f(u('u_en'), energy); gl.uniform1f(u('u_lock'), this.lockSm); gl.uniform1f(u('u_chaos'), this.chaosAmt());
    gl.uniform3fv(u('u_c1'), cols[0]); gl.uniform3fv(u('u_c2'), cols[1]); gl.uniform3fv(u('u_c3'), cols[2]);
    const ar = dst.w / dst.h;
    const base = this.slots.filter(d => d.ready && d.a > 0.003).sort((a, b) => b.fy - a.fy).slice(0, DANCE_MAX).map(d => this.item(d, ar));   // hinten zuerst
    const extra = this.chaosItems(ar);
    if (!extra.length) { this.pass(dst, base, bgTex, this.set.bg, fade); return; }
    // Chaos: mehrere Durchgänge abwechselnd in eine Hilfsfläche und zurück, der letzte landet im Bild
    if (!this.tmpT || this.tmpT.w !== dst.w || this.tmpT.h !== dst.h) {
      if (this.tmpT) { gl.deleteTexture(this.tmpT.tex); gl.deleteFramebuffer(this.tmpT.fb); }
      gl.activeTexture(gl.TEXTURE14); this.tmpT = makeTarget(dst.w, dst.h); gl.useProgram(this.prog);
    }
    const batches = []; for (let i = 0; i < extra.length && batches.length < 10; i += DANCE_MAX) batches.push(extra.slice(i, i + DANCE_MAX));
    const total = 1 + batches.length, tgt = (k) => ((total - 1 - k) % 2 === 0 ? dst : this.tmpT);
    this.pass(tgt(0), base, bgTex, this.set.bg, fade);
    batches.forEach((bt, k) => this.pass(tgt(k + 1), bt, tgt(k).tex, 3, 1));
  },
  // ---------- Chaos-Moment: ganz selten tauchen ALLE GIFs gleichzeitig auf ----------
  chaosAmt() { const c = this.chaos; if (!c) return 0; const t = this.m - c.t0; return Math.min(1, t / 0.5) * Math.min(1, (c.dur - t) / 1.5); },
  startChaos() {
    const pool = this.pool(); if (!pool.length || this.chaos) return false;
    const names = pool.slice().sort(() => Math.random() - 0.5).slice(0, 12);
    const leaders = names.map(n => ({ name: n, key: n, e: null, ready: false, init: true, p: 0, fSel: 0, tex: null, iA: -1 }));
    leaders.forEach(l => this.get(l.name, true).then(e => { l.e = e; l.key = this.cache.has(l.name) && this.cache.get(l.name) === e ? l.name : l.name + '#klein'; l.ready = true; }).catch(() => {}));
    const n = Math.min(PERF.cur().chaosMax, Math.max(12, names.length * 3)), items = [];
    for (let i = 0; i < n; i++) {
      const h = 0.1 + Math.pow(Math.random(), 1.6) * 0.42;
      items.push({ l: leaders[i % leaders.length], x: (Math.random() * 2 - 1) * 0.92, y: Math.random() * 0.62 - 0.04, h, mir: Math.random() < 0.5,
        tA: Math.random() * 3, tL: 13 + Math.random() * 2.2, bob: Math.random() * 6.28 });
    }
    items.sort((a, b) => a.h - b.h);                               // kleine (weit weg) zuerst
    this.chaos = { t0: this.m, dur: 16, leaders, items };
    notify('🎉🐾 CHAOS! 🐾🎉', 2200);
    return true;
  },
  chaosStep(dt, dm, ctx) {
    // Chance: auf jeder Takt-Eins einmal würfeln
    const bar = Math.floor(this.m / 4);
    if (bar !== this.lastBar) {
      this.lastBar = bar;
      const ch = DANCE_CHAOS[this.set.chaos === undefined ? 1 : this.set.chaos];
      if (ch && appMode === 'gif' && (ctx.idle || 0) < 0.5 && Math.random() < 1 / ch) this.startChaos();
    }
    this.lockSm += ((ctx.lockOk ? 1 : 0) - (this.lockSm || 0)) * (1 - Math.exp(-dt / 1.5)) || 0;
    const c = this.chaos; if (!c) return;
    if (this.m - c.t0 > c.dur) {
      for (const l of c.leaders) if (l.tex) gl.deleteTexture(l.tex.t);
      this.chaos = null; this.trimCache(); return;
    }
    for (const l of c.leaders) if (l.ready) this.phaseStep(l, dt, dm, ctx);
  },
  chaosItems(ar) {
    const c = this.chaos; if (!c) return [];
    const t = this.m - c.t0, out = [];
    for (const l of c.leaders) {                                  // ein Bild pro GIF, alle Kopien teilen es
      if (!l.ready) continue;
      const e = l.e, N = e.frames.length;
      if (!l.tex || l.tex.w !== e.w || l.tex.h !== e.h) { l.tex = this.mkTex(e.w, e.h); l.iA = -1; }
      const tt = l.p * e.info.T; let i = 0; while (i < N - 1 && e.cum[i + 1] <= tt) i++;
      if (l.iA !== i) { this.upload(l.tex, e, i); l.iA = i; }
    }
    for (const it of c.items) {
      const l = it.l; if (!l.ready) continue;
      const ein = Math.min(1, Math.max(0, (t - it.tA) / 0.45)), aus = Math.min(1, Math.max(0, (t - it.tL) / 0.5));
      if (ein <= 0 || aus >= 1) continue;
      const pop = ein < 1 ? 1 + 2.70158 * Math.pow(ein - 1, 3) + 1.70158 * Math.pow(ein - 1, 2) : 1;   // springt mit Überschwung rein
      const sc = pop * (1 - aus * aus);
      const I = l.e.info, bb = I.bbox;
      const imgH = it.h * sc / Math.max(0.05, bb[3] - bb[1]), imgW = imgH * l.e.w / l.e.h;
      const cx = it.x * ar / 2, y = it.y + 0.012 * Math.sin(this.m * Math.PI + it.bob);
      const y0 = y - imgH * (1 - bb[3]), x0 = cx - imgW * (bb[0] + bb[2]) / 2;
      out.push({ tA: l.tex, tB: l.tex, r: [x0, y0, x0 + imgW, y0 + imgH], d: [0, Math.min(1, ein * 2) * (1 - aus), I.mode === 'frame' ? 1 : 0, it.mir ? 1 : 0], b: [cx, 1e-4, -9, 0] });
    }
    return out;
  },
  describe() { return { tänzer: this.slots.filter(d => d.ready && !d.leaving).map(d => { const I = d.e.info; return `${d.name} (${I.free ? 'frei' : I.still ? 'Standbild' : I.L * ((this.ov[d.name] || {}).mul || 1) + ' Schläge/Schleife'}, ${I.mode})`; }), anzahl: this.set.count, bühne: this.set.bg }; },
  // ---- Liste in den Einstellungen ----
  refreshList() {
    const box = document.getElementById('gifList'); if (!box) return;
    box.innerHTML = '';
    for (const r of this.lib) {
      const ov = this.ov[r.name] || {}, I = r.info, row = document.createElement('div'); row.className = 'gif-row' + (this.isOn(r.name) ? '' : ' off');
      const mul = ov.mul || 1;
      const desc = r.bad ? 'defekt' : !I ? '…' : I.still ? 'Standbild' : I.free ? 'frei' : `${Math.round(I.L * mul)} Schläge · ${Math.round(I.natBpm / mul)} BPM`;
      row.innerHTML = `<img src="${r.thumb || ''}" alt=""><span class="gif-txt"><span class="gif-name" title="${r.name.replace(/"/g, '')}"></span><span class="gif-desc">${desc}${I && I.mode === 'frame' ? ' · im Rahmen' : ''}</span></span>
        <button data-a="slow" title="halb so schnell tanzen">🐢</button><button data-a="fast" title="doppelt so schnell tanzen">🐇</button><button data-a="frame" title="Hintergrund behalten (im Rahmen zeigen) an/aus"${ov.frame ? ' class="active"' : ''}>🖼</button><button data-a="show" title="jetzt zeigen">👁</button><input type="checkbox" data-a="on"${this.isOn(r.name) ? ' checked' : ''} title="mittanzen lassen">`;
      row.querySelector('.gif-name').textContent = r.name.replace(/\.gif$/i, '');
      row.querySelectorAll('[data-a]').forEach(b => b.addEventListener(b.type === 'checkbox' ? 'change' : 'click', () => {
        const o = this.ov[r.name] = this.ov[r.name] || {};
        const a = b.dataset.a;
        if (a === 'slow') o.mul = Math.min(4, (o.mul || 1) * 2);
        if (a === 'fast') o.mul = Math.max(0.25, (o.mul || 1) / 2);
        if (a === 'frame') { o.frame = !o.frame; this.cache.delete(r.name); r.info = null; this.slots.filter(d => d.name === r.name).forEach(d => { d.leaving = true; this.spawn(r.name, d.slot); }); this.get(r.name).catch(() => {}); }
        if (a === 'on') { o.off = !b.checked; if (o.off) this.slots.filter(d => d.name === r.name).forEach(d => this.swapOne(d)); }
        if (a === 'show' && this.isOn(r.name)) this.show(r.name);
        if (o.mul === 1) delete o.mul;
        this.saveOv(); this.refreshList();
      }));
      box.appendChild(row);
    }
    const c = document.getElementById('gifCount'); if (c) c.textContent = this.lib.length ? `(${this.pool().length}/${this.lib.length})` : '';
  },
  getSet() { return { ...this.set }; },
  applySet(s) { this.set = { count: 2, bg: 0, beat: 0, swap: 1, smooth: 0, chaos: 1, ...(s || {}) }; danceRefreshUI(); },
};
const HZ_D = 0.36;                                          // Horizont der Bühne (wie im Shader)


function danceRefreshUI() {
  const seg = (id, v) => document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('active', +b.dataset.v === v));
  seg('gifChaosToggle', DANCE.set.chaos);
  seg('gifCountToggle', DANCE.set.count); seg('gifBgToggle', DANCE.set.bg); seg('gifBeatToggle', DANCE.set.beat); seg('gifSwapToggle', DANCE.set.swap); seg('gifSmoothToggle', DANCE.set.smooth);
}
(() => {
  const ref = document.getElementById('gifSmoothToggle'); if (!ref || document.getElementById('gifChaosToggle')) return;
  const row = document.createElement('div'); row.className = 'lookahead-row';
  row.innerHTML = '<span title="Ganz selten tauchen alle GIFs gleichzeitig auf. Taste C löst es sofort aus.">Chaos-Moment</span><div class="seg-toggle" id="gifChaosToggle"><button data-v="0">Aus</button><button data-v="1">1 : 1000</button><button data-v="2">1 : 100</button></div>';
  ref.closest('.lookahead-row').after(row);
})();
window.addEventListener('keydown', (e) => {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && appMode === 'gif' && DANCE.ok && !DANCE.startChaos() && !DANCE.pool().length) notify('Erst GIFs hinzufügen 🙂', 1500);
});
[['gifChaosToggle', 'chaos'], ['gifCountToggle', 'count'], ['gifBgToggle', 'bg'], ['gifBeatToggle', 'beat'], ['gifSwapToggle', 'swap'], ['gifSmoothToggle', 'smooth']].forEach(([id, key]) =>
  document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { DANCE.set[key] = +b.dataset.v; if (key === 'swap') DANCE.swapT = 0; danceRefreshUI(); saveSettings(); })));
document.getElementById('gifPick').addEventListener('click', () => { if (!DANCE.ok) DANCE.init(); DANCE.pickFolder(); });
document.getElementById('gifRescan').addEventListener('click', () => { if (!DANCE.ok) DANCE.init(); DANCE.rescan(); });
document.getElementById('gifDirInput').addEventListener('change', async (ev) => {
  const files = [...ev.target.files]; files.forEach(f => f.relName = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name);
  const r = await DANCE.addFiles(files, true); DANCE.note(`${r.total} GIFs eingelesen` + (r.added ? ` (${r.added} neu)` : '')); ev.target.value = '';
});
// GIFs ins Fenster ziehen (sonst würde das Fenster die Datei öffnen)
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  const files = [...(e.dataTransfer && e.dataTransfer.files || [])].filter(f => /\.gif$/i.test(f.name));
  if (!files.length) return;
  if (!DANCE.ok && !DANCE.init()) return;
  const r = await DANCE.addFiles(files, false);
  notify(`${r.added} GIF${r.added === 1 ? '' : 's'} hinzugefügt`, 2000);
  DANCE.note(`${DANCE.lib.length} GIFs gespeichert`);
  if (appMode !== 'gif') setMode('gif');
});
danceRefreshUI();
