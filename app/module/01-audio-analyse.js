// Kaleidoskop – Audio-Analyse: Merkmale (AudioWorklet) und „Gehirn“ (Takt, Tempo, Drops, Tonart, Melodie)
// ============================================================================
// ==== DSP-CORE START ========================================================
// Läuft (FFT + FeatureExtractor) im AudioWorklet mit fester Hop-Rate,
// Brain läuft im Hauptthread und arbeitet nur mit diesen Features.
// ============================================================================
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FIFTHS_POS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
const MAJOR_PROF = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROF = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function centerProfile(p) {
  const m = p.reduce((a, b) => a + b, 0) / 12;
  const c = p.map(v => v - m);
  return { c, nrm: Math.sqrt(c.reduce((a, b) => a + b * b, 0)) };
}
const KEY_PROFS = { Maj: centerProfile(MAJOR_PROF), Min: centerProfile(MINOR_PROF) };

class FFT {
  constructor(n) {
    this.n = n;
    const levels = Math.round(Math.log2(n));
    this.cos = new Float32Array(n / 2);
    this.sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos(2 * Math.PI * i / n);
      this.sin[i] = Math.sin(2 * Math.PI * i / n);
    }
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < levels; b++) r |= ((i >> b) & 1) << (levels - 1 - b);
      this.rev[i] = r;
    }
  }
  forward(re, im) {
    const n = this.n, rev = this.rev, cs = this.cos, sn = this.sin;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half;
          const tr = re[l] * cs[k] + im[l] * sn[k];
          const ti = im[l] * cs[k] - re[l] * sn[k];
          re[l] = re[j] - tr; im[l] = im[j] - ti;
          re[j] += tr; im[j] += ti;
        }
      }
    }
  }
}

// Liefert pro Hop (512 Samples) 13 Features + alle 4 Hops ein Chromagramm.
// Bänder: 0 Kick 35-130 | 1 Low 130-500 | 2 Mid 500-1500 | 3 Snap/Clap 1500-6000 | 4 Hat 6500-16000 Hz
class FeatureExtractor {
  constructor(sr) {
    this.sr = sr;
    this.N = 2048; this.HOP = 512; this.N2 = 8192;
    this.fft = new FFT(this.N); this.fft2 = new FFT(this.N2);
    this.ring = new Float32Array(this.N2);
    this.wpos = 0; this.sinceHop = 0; this.hopIndex = 0;
    this.win = new Float32Array(this.N); this.win2 = new Float32Array(this.N2);
    let s1 = 0, s2 = 0;
    for (let i = 0; i < this.N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / this.N); this.win[i] = w; s1 += w; }
    for (let i = 0; i < this.N2; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / this.N2); this.win2[i] = w; s2 += w; }
    this.norm1 = 2 / s1; this.norm2 = 2 / s2;
    this.re = new Float32Array(this.N); this.im = new Float32Array(this.N);
    this.re2 = new Float32Array(this.N2); this.im2 = new Float32Array(this.N2);
    this.mag = new Float32Array(this.N / 2 + 1);
    this.mag2 = new Float32Array(this.N2 / 2 + 1);
    this.logm = new Float32Array(this.N / 2 + 1);
    this.prevLog = new Float32Array(this.N / 2 + 1);
    const binHz = sr / this.N; this.binHz = binHz;
    const H = this.N / 2;
    const edges = [[35, 130], [130, 500], [500, 1500], [1500, 6000], [6500, 16000]];
    this.bands = edges.map(([a, b]) => [Math.max(2, Math.round(a / binHz)), Math.max(3, Math.min(H - 2, Math.round(b / binHz)))]);
    this.chroma = new Float32Array(12);
    // Harmonisch/Perkussiv-Trennung (HPSS light): Median über die letzten 7 Spektren je Frequenz.
    // Gehaltene Töne (Gesang, Synth-Lead, Streicher) bleiben im Median, kurze Schläge nicht.
    this.kH = Math.min(H - 1, Math.round(8000 / binHz));
    this.mh = Array.from({ length: 7 }, () => new Float32Array(this.kH + 1)); this.mhi = 0;
    this.med7 = new Float32Array(7);
    this.prevHLog = new Float32Array(this.kH + 1);
    this.melLo = Math.round(250 / binHz); this.melHi = Math.round(3000 / binHz);
    // Melodie-Tonhöhe auf dem feinen 8192er-Spektrum (Median über 5 Spektren gegen Schlagzeug)
    const binHz2 = sr / this.N2;
    this.kM = Math.min(this.N2 / 2 - 2, Math.round(5200 / binHz2));
    this.mh2 = Array.from({ length: 5 }, () => new Float32Array(this.kM + 1)); this.mh2i = 0;
    this.lm2 = new Float32Array(this.kM + 1); this.med5 = new Float32Array(5);
    this.melCand = []; for (let m = 48; m <= 84; m += 1 / 3) this.melCand.push(m);
    this.melSal = new Float32Array(this.melCand.length);
    this.lastMel = new Float32Array(2);
  }

  pushBlock(block, emit) {
    const mask = this.N2 - 1;
    for (let i = 0; i < block.length; i++) {
      this.ring[this.wpos] = block[i];
      this.wpos = (this.wpos + 1) & mask;
      if (++this.sinceHop === this.HOP) {
        this.sinceHop = 0;
        this.hopIndex++;
        const f = this.analyse();
        const c = (this.hopIndex % 4 === 0) ? this.computeChroma() : null;
        emit({ f, c, m: c ? Float32Array.from(this.lastMel) : null });
      }
    }
  }

  analyse() {
    const N = this.N, mask = this.N2 - 1, H = N / 2;
    const start = (this.wpos - N) & mask;
    const re = this.re, im = this.im, win = this.win, ring = this.ring;
    for (let i = 0; i < N; i++) { re[i] = ring[(start + i) & mask] * win[i]; im[i] = 0; }
    this.fft.forward(re, im);
    const mag = this.mag, logm = this.logm, prev = this.prevLog, nrm = this.norm1;
    let totE = 0, cNum = 0, cDen = 0;
    for (let k = 0; k <= H; k++) {
      const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * nrm;
      mag[k] = m;
      logm[k] = Math.log(1 + 1000 * m);
      if (k >= 2) { totE += m * m; if (k >= 3) { cNum += k * m; cDen += m; } }
    }
    const out = new Float32Array(15);
    out[0] = this.hopIndex;
    for (let b = 0; b < 5; b++) {
      const lo = this.bands[b][0], hi = this.bands[b][1];
      let flux = 0, e = 0;
      for (let k = lo; k <= hi; k++) {
        // SuperFlux: Vergleich mit dem Maximum der Nachbar-Bins des Vor-Frames (unterdrückt Vibrato)
        const ref = Math.max(prev[k - 1], prev[k], prev[k + 1]);
        const d = logm[k] - ref;
        if (d > 0) flux += d;
        e += mag[k] * mag[k];
      }
      out[1 + b] = flux / (hi - lo + 1);
      out[6 + b] = Math.sqrt(e);
    }
    out[11] = Math.sqrt(totE);
    out[12] = cDen > 1e-9 ? (cNum / cDen) * this.binHz : 0;
    prev.set(logm);
    // HPSS light: Anteil gehaltener Töne (13) und Einsätze im harmonischen Teil = Melodie-/Silben-Onsets (14)
    const kH = this.kH, hist = this.mh, med = this.med7;
    hist[this.mhi].set(mag.subarray(0, kH + 1)); this.mhi = (this.mhi + 1) % 7;
    let eH = 0, eP = 0, hFlux = 0;
    for (let k = 2; k <= kH; k++) {
      for (let j = 0; j < 7; j++) {                       // Einfügesortierung von 7 Werten
        const v = hist[j][k]; let q = j - 1;
        while (q >= 0 && med[q] > v) { med[q + 1] = med[q]; q--; }
        med[q + 1] = v;
      }
      const hm = Math.min(mag[k], med[3]), pm = mag[k] - hm;
      eH += hm * hm; eP += pm * pm;
      if (k >= this.melLo && k <= this.melHi) {
        const lh = Math.log(1 + 1000 * hm), d = lh - this.prevHLog[k];
        if (d > 0) hFlux += d;
        this.prevHLog[k] = lh;
      }
    }
    out[13] = eH / (eH + eP + 1e-12);
    out[14] = hFlux / (this.melHi - this.melLo + 1);
    return out;
  }

  computeChroma() {
    const N2 = this.N2, mask = N2 - 1, start = (this.wpos - N2) & mask;
    const re = this.re2, im = this.im2, win = this.win2, ring = this.ring;
    for (let i = 0; i < N2; i++) { re[i] = ring[(start + i) & mask] * win[i]; im[i] = 0; }
    this.fft2.forward(re, im);
    const mag = this.mag2, H2 = N2 / 2;
    for (let k = 0; k <= H2; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * this.norm2;
    const binHz2 = this.sr / N2;
    const kLo = Math.ceil(130 / binHz2), kHi = Math.min(H2 - 2, Math.floor(2000 / binHz2));
    const ch = new Float32Array(12);
    for (let k = kLo; k <= kHi; k++) {
      const a = mag[k - 1], b = mag[k], c = mag[k + 1];
      if (b > a && b >= c && b > 0.0005) {
        const den = a - 2 * b + c;
        const d = den !== 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)) : 0;
        const fr = (k + d) * binHz2;
        const midi = 69 + 12 * Math.log2(fr / 440);
        ch[((Math.round(midi) % 12) + 12) % 12] += Math.log1p(300 * b);
      }
    }
    this.estimateMelody(mag, binHz2);
    return ch;
  }

  // Vorherrschende Tonhöhe (Gesang / Lead) per Harmonischen-Summe über 130 Hz - 1 kHz
  estimateMelody(mag, binHz2) {
    const kM = this.kM, h = this.mh2, med = this.med5, lm = this.lm2;
    h[this.mh2i].set(mag.subarray(0, kM + 1)); this.mh2i = (this.mh2i + 1) % 5;
    let peak = 0;
    for (let k = 1; k <= kM; k++) {
      for (let j = 0; j < 5; j++) { const v = h[j][k]; let q = j - 1; while (q >= 0 && med[q] > v) { med[q + 1] = med[q]; q--; } med[q + 1] = v; }
      lm[k] = Math.log1p(200 * med[2]); if (lm[k] > peak) peak = lm[k];
    }
    if (peak < 0.08) { this.lastMel[0] = 0; this.lastMel[1] = 0; return; }
    const at = (fHz) => { const x = fHz / binHz2, i = Math.floor(x), t = x - i; return i + 1 > kM ? 0 : lm[i] * (1 - t) + lm[i + 1] * t; };
    let best = 0, bi = 0, sum = 0;
    const C = this.melCand, S = this.melSal;
    for (let c = 0; c < C.length; c++) {
      const f0 = 440 * Math.pow(2, (C[c] - 69) / 12);
      let s = 0, w = 1;
      for (let hh = 1; hh <= 8; hh++) { const fh = hh * f0; if (fh > 5000) break; s += w * at(fh); w *= 0.84; }
      S[c] = s; sum += s;
      if (s > best) { best = s; bi = c; }
    }
    const mean = sum / C.length;
    let midi = C[bi];
    if (bi > 0 && bi < C.length - 1) {
      const y0 = S[bi - 1], y1 = S[bi], y2 = S[bi + 1], den = y0 - 2 * y1 + y2;
      if (den < 0) midi += Math.max(-0.5, Math.min(0.5, 0.5 * (y0 - y2) / den)) / 3;
    }
    this.lastMel[0] = midi;
    // Sicherheit: Harmonischen-Summe deutlich über dem Durchschnitt (Gesang ~7-16x, Schlagzeug-Reste ~2-5x) und nicht zu leise
    this.lastMel[1] = Math.max(0, Math.min(1, (best / (mean + 1e-6) - 4.0) / 5.0)) * Math.max(0, Math.min(1, (best - 0.8) / 1.5));
  }
}

// ----------------------------------------------------------------------------
// Brain: adaptive Onset-Erkennung, Tempo/Phase-Tracking, Takt, Struktur (Break/Build/Drop), Tonart
// Alle Zeitkonstanten sind in Sekunden angegeben -> unabhängig von Framerate und Samplerate.
// ----------------------------------------------------------------------------
// Kanäle: 0 Kick, 1 Low, 2 Snap/Clap, 3 Hat, 4 Akzent (breitbandig: Orchester-Tutti, Klavier, Stabs), 5 Stimme/Mitten
const P_TAU = [160, 180, 150, 70, 210, 120];        // Abklingzeit der Pulse (ms)
const P_THR = [0.30, 0.25, 0.18, 0.15, 0.16, 0.14]; // absolute Mindest-Flux-Stärke
const P_SDF = [0.10, 0.10, 0.08, 0.06, 0.06, 0.05]; // Untergrenze der Streuung
const P_REFR = [0.11, 0.10, 0.09, 0.05, 0.12, 0.09];// Refraktärzeit (s)
const P_FPMIN = [0.5, 0.4, 0.3, 0.25, 0.25, 0.2];
const NCH = 6;

class Brain {
  constructor(sr, hop) {
    this.sr = sr; this.hop = hop; this.hs = hop / sr; this.rate = sr / hop;
    this.OL = 1024;
    this.cb = { beat() {}, drop() {}, section() {}, silence() {}, phrase() {}, breakStart() {}, lift() {}, retune() {} };
    const a = (tau) => 1 - Math.exp(-this.hs / tau);
    this.aAtt = a(0.06); this.aRel = a(0.16); this.aSlow = a(3.0); this.aStat = a(2.5);
    this.aBassMid = a(0.3); this.aLoudFast = a(0.35); this.aAttL = a(0.1); this.aRelL = a(0.65);
    this.aCF = a(0.6); this.aCS = a(4.0); this.aD1 = a(1.2); this.aD2 = a(8.0);
    this.pkDecay = Math.exp(-this.hs / 25); this.fpDecay = Math.exp(-this.hs / 8); this.bpDecay = Math.exp(-this.hs / 20);
    this.aChroma = 1 - Math.exp(-4 * this.hs / 7);
    this.aProf = a(12.0);
    this.aPerc = a(1.5); this.aLoudRef = a(2.0); this.loudRefDecay = Math.exp(-this.hs / 240); this.aLoudSlow = a(4.0);
    this.tensDecay = Math.exp(-this.hs / 3);
    this.aHarm = a(1.0);
    this.structEvery = Math.max(1, Math.round(this.rate / 10));
    this.HL = 640;
    this.hist = { k: new Float32Array(this.HL), s: new Float32Array(this.HL), h: new Float32Array(this.HL),
                  o: new Float32Array(this.HL), t: new Float32Array(this.HL), m: new Uint8Array(this.HL) };
    this.xbuf = new Float32Array(this.OL); this.acbuf = new Float32Array(512); this.salbuf = new Float32Array(512);
    this.out = { kick: 0, clap: 0, hat: 0, vox: 0, bass: 0, mid: 0, high: 0, loud: 0, drop: 0, tension: 0, intensity: 1, melody: 0.5, melConf: 0, harm: 0.5 };
    this.autoReset = true;
    // Lautstärke-Bezug über Songs hinweg (wird bei Songwechsel NICHT zurückgesetzt): leise Intros reagieren sanfter
    this.loudRef = 0;
    this.fullReset();
  }

  fullReset() {
    this.n = 0; this.n0 = 0; this.lastT = 0;
    this.mu = [0.2, 0.2, 0.1, 0.1, 0.1, 0.1]; this.vr = [0.04, 0.04, 0.02, 0.02, 0.02, 0.02];
    this.fp = P_FPMIN.slice(); this.prevX = new Array(NCH).fill(0);
    this.lastEv = new Array(NCH).fill(-999); this.lastOnT = new Array(NCH).fill(-1e9);
    this.pulse = new Array(NCH).fill(0); this.pulseT = new Array(NCH).fill(0);
    this.perc = 0; this.tensMax = 0; this.dipT = 0; this.dipMem = 0; this.loudSlow = 0;
    this.retuneAt = -1; this.noDropUntil = -1; this.fastUntil = -1;
    this.harm = 0.5; this.melMidi = 0; this.melConf = 0; this.melNote = -1;
    this.peak = new Float64Array(5).fill(0.004); this.sm = new Float64Array(5); this.slow = new Float64Array(5);
    this.bass = 0; this.midLvl = 0; this.hiLvl = 0;
    this.loudSm = 0; this.loudFast = 0;
    this.cFast = 1500; this.cSlow = 1500;
    this.oss = new Float32Array(this.OL); this.kRing = new Float32Array(this.OL);
    this.sRing = new Float32Array(this.OL); this.bRing = new Float32Array(this.OL);
    this.bpm = 0; this.P = 0; this.tempoConf = 0; this.challenger = 0; this.challengerN = 0; this.tempoLockN = -1;
    this.nextBeat = -1; this.barStep = 0; this.meter = 4; this.meterCand = 0; this.meterCandN = 0;
    this.barCount = 0; this.beatCount = 0; this.prevBeatHop = -1;
    this.accents = []; this.hitsAny = []; this.hitsK = []; this.hitsS = [];
    this.gridConf = 0; this.confK = 0; this.confS = 0; this.phaseChallengerN = 0;
    this.ghost = null; this.lastSolve = 0;
    this.silentHops = 0; this.silent = false;
    this.bassMid = 0; this.bassPeak = 0.6; this.breakT = 0; this.breakFired = false; this.bassSeen = false;
    this.tension = 0; this.dens = [0, 0];
    this.lastDropN = -99999; this.lastSectionN = -99999; this.lastLiftN = -99999; this.liftT = -1e9;
    this.dropStrength = 0; this.dropT = -1e9;
    this.sHist = []; this.novAvg = 0.1; this.loudHist = []; this.state = 'Groove';
    this.chroma = new Float64Array(12); this.chromaN = 0;
    this.key = { root: 0, mode: 'Maj', score: 0 }; this.keyCand = null; this.keyCandN = 0; this.keyKnown = false;
    // Song-Profil (absolute Bandanteile, Dynamik) für den Song-Charakter
    this.profA = new Float64Array(5); this.profN = 0; this.dynMean = 0; this.dynVar = 0;
  }

  // Songwechsel / Stille: Rhythmus & Struktur vergessen, Tonart sanft behalten
  softReset() {
    this.oss.fill(0); this.kRing.fill(0); this.sRing.fill(0); this.bRing.fill(0);
    this.bpm = 0; this.P = 0; this.nextBeat = -1; this.tempoConf = 0; this.challenger = 0; this.challengerN = 0; this.tempoLockN = -1;
    this.accents = []; this.hitsAny = []; this.hitsK = []; this.hitsS = [];
    this.gridConf = 0; this.confK = 0; this.confS = 0; this.prevBeatHop = -1;
    this.barStep = 0; this.barCount = 0; this.beatCount = 0; this.ghost = null;
    this.breakT = 0; this.breakFired = false; this.bassSeen = false; this.tension = 0; this.bassPeak = 0.6; this.bassMid = 0;
    this.peak.fill(0.004); this.fp = P_FPMIN.slice(); this.loudFast = 0;
    this.sHist = []; this.loudHist = [];
    this.chromaN = Math.min(this.chromaN, 20); this.keyCand = null;
    this.profA.fill(0); this.profN = 0; this.dynMean = 0; this.dynVar = 0;
    this.perc = 0; this.tensMax = 0; this.dipT = 0; this.dipMem = 0; this.retuneAt = -1; this.noDropUntil = -1;
    this.n0 = this.n;
  }

  // Songwechsel mit Crossfade (Spotify meldet den neuen Titel, wenn das Überblenden beginnt):
  // Beat läuft weiter, Drops werden während der Überblendung unterdrückt, Tempo/Takt/Charakter
  // werden neu bestimmt, sobald der neue Song dominiert (nach ~55 % der Überblendzeit).
  songChange(xfadeSec) {
    if (!(xfadeSec > 0.3)) { this.softReset(); this.cb.retune(); return; }
    const R = this.rate;
    this.retuneAt = this.n + Math.round(0.55 * xfadeSec * R);
    this.noDropUntil = this.n + Math.round(xfadeSec * R);
    this.tension = 0; this.tensMax = 0;
  }
  retune() {
    // weicher Neustart: altes Tempo bleibt als Startwert (kein Aussetzer), Analysefenster beginnt neu
    this.n0 = this.n; this.fastUntil = this.n + Math.round(9 * this.rate);
    this.tempoConf = Math.min(this.tempoConf, 0.3); this.challengerN = 0;
    this.accents = []; this.meterCand = 0; this.meterCandN = 0;
    this.breakT = 0; this.breakFired = false; this.dipT = 0; this.dipMem = 0; this.tensMax = 0;
    this.sHist = []; this.loudHist = []; this.peak.fill(0.004); this.fp = P_FPMIN.slice();
    this.chromaN = Math.min(this.chromaN, 20); this.keyCand = null;
    this.profA.fill(0); this.profN = 0; this.dynMean = 0; this.dynVar = 0;
    this.cb.retune();
  }

  bassShare() { return this.profA[0] + this.profA[1]; }
  dynStd() { return Math.sqrt(Math.max(0, this.dynVar)); }

  inject(i, v, t) {
    const cur = this.pulse[i] * Math.exp(-Math.max(0, t - this.pulseT[i]) / P_TAU[i]);
    if (v > cur) { this.pulse[i] = v; this.pulseT[i] = t; }
  }

  // f: Float32Array(13) aus dem FeatureExtractor, tMs: Zeitstempel des Hops (ms)
  update(f, tMs) {
    const n = ++this.n, hs = this.hs, R = this.rate, hist = this.hist, hi = n % this.HL;
    this.lastT = tMs; hist.m[hi] = 0;
    const loud = f[11];

    if (loud < 0.0025) {
      // autoReset = false, wenn Spotify Songwechsel zuverlässig meldet -> Pausen innerhalb eines Songs behalten Tempo & Takt
      if (++this.silentHops > 1.1 * R && !this.silent) { this.silent = true; if (this.autoReset) this.softReset(); this.cb.silence(); }
    } else { this.silentHops = 0; this.silent = false; }
    const gate = loud > 0.004;

    // ---- Pegel (pro Band relativ zum eigenen Song-Maximum -> lautstärke- und mix-unabhängig) ----
    for (let b = 0; b < 5; b++) {
      const lv = f[6 + b];
      this.peak[b] = Math.max(this.peak[b] * this.pkDecay, lv, 0.004);
      const nl = Math.min(1.3, lv / (0.85 * this.peak[b]));
      this.sm[b] += (nl > this.sm[b] ? this.aAtt : this.aRel) * (nl - this.sm[b]);
      this.slow[b] += this.aSlow * (nl - this.slow[b]);
    }
    this.bass = 0.6 * this.sm[0] + 0.4 * this.sm[1];
    this.midLvl = 0.55 * this.sm[2] + 0.45 * this.sm[3];
    this.hiLvl = this.sm[4];
    this.loudSm += (loud > this.loudSm ? this.aAttL : this.aRelL) * (loud - this.loudSm);
    this.loudFast += this.aLoudFast * (loud - this.loudFast);
    this.loudSlow += this.aLoudSlow * (loud - this.loudSlow);
    if (this.loudSm > this.loudRef) this.loudRef += this.aLoudRef * (this.loudSm - this.loudRef);
    else this.loudRef *= this.loudRefDecay;
    if (this.retuneAt > 0 && n >= this.retuneAt) { this.retuneAt = -1; this.retune(); }
    if (gate) { this.cFast += this.aCF * (f[12] - this.cFast); this.cSlow += this.aCS * (f[12] - this.cSlow); }
    if (gate) {
      this.profN++;
      const ap = Math.max(this.aProf, 1 / Math.min(this.profN, 1000));
      let tot = 1e-9; for (let b = 0; b < 5; b++) tot += f[6 + b];
      for (let b = 0; b < 5; b++) this.profA[b] += ap * (f[6 + b] / tot - this.profA[b]);
      const lg = 20 * Math.log10(loud + 1e-4), dd = lg - this.dynMean;
      this.dynMean += ap * dd; this.dynVar += ap * (dd * dd - this.dynVar);
    }

    // ---- Onsets: Kick / Low / Snap(Clap) / Hat / Akzent (breitbandig) / Stimme (Mitten) ----
    // Kanal 5 (Stimme/Melodie): Einsätze im HARMONISCHEN Teil (ohne Schlagzeug), ältere Aufnahmen: Mitten-Flux
    const flux = [f[1], f[2], f[4], f[5], (f[1] + f[2] + f[3] + f[4] + f[5]) / 5, f.length > 14 ? 1.6 * f[14] : f[3]];
    if (f.length > 13 && gate) this.harm += this.aHarm * (f[13] - this.harm);
    const aS = Math.max(this.aStat, 1 / Math.min(n, 400));
    const z = [0, 0, 0, 0, 0, 0], rel = [0, 0, 0, 0, 0, 0], onset = [false, false, false, false, false, false], tgt = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < NCH; i++) {
      const x = flux[i];
      const d = x - this.mu[i];
      const sd = Math.max(Math.sqrt(this.vr[i]), P_SDF[i]);
      z[i] = d / sd;
      this.mu[i] += aS * d; this.vr[i] += aS * (d * d - this.vr[i]);
      this.fp[i] = Math.max(this.fp[i] * this.fpDecay, x, P_FPMIN[i]);
      rel[i] = Math.min(1.25, x / (0.75 * this.fp[i]));
      const rising = x > this.prevX[i]; this.prevX[i] = x;
      if (gate && z[i] > 1.3 && x > P_THR[i]) {
        tgt[i] = Math.pow(rel[i], 0.85);
        this.inject(i, tgt[i], tMs);
      }
      if (gate && z[i] > (i === 4 ? 2.2 : 2.0) && x > P_THR[i] && rising && (n - this.lastEv[i]) > P_REFR[i] * R) {
        this.lastEv[i] = n; this.lastOnT[i] = tMs; onset[i] = true;
      }
    }
    const zp = (v, off) => Math.min(6, Math.max(0, v - off));
    // Perkussivität: wie verlässlich Kick/Snare das Raster tragen. Ohne Schlagzeug (Klassik, Ambient, Akustik)
    // übernehmen die breitbandigen Akzente die Rolle von Kick und Clap.
    const percT = Math.min(1, 1.3 * this.confK * (this.P ? 1 : 0.5));
    this.perc += this.aPerc * (percT - this.perc);
    const o = gate ? zp(z[0], 0.5) + 0.8 * zp(z[2], 0.5) + 0.35 * zp(z[1], 0.5) + 0.15 * zp(z[3], 0.5)
                     + 0.8 * (1 - this.perc) * zp(z[4], 0.8) : 0;
    const idx = n & (this.OL - 1);
    this.oss[idx] = o; this.kRing[idx] = tgt[0]; this.sRing[idx] = tgt[2]; this.bRing[idx] = this.sm[0];

    // Onset-Dichte (für Build-up-Erkennung)
    const evRate = (onset[0] || onset[2]) ? 1 / hs : 0;
    this.dens[0] += this.aD1 * (evRate - this.dens[0]); this.dens[1] += this.aD2 * (evRate - this.dens[1]);

    // ---- Beat-Grid: PLL auf echte Kicks, Beats auslösen ----
    if (onset[0] && this.P && this.nextBeat > 0 && rel[0] > 0.5) {
      const last = this.nextBeat - this.P;
      let e = (n - 1) - last; e -= Math.round(e / this.P) * this.P;
      if (Math.abs(e) < 0.1 * this.P) this.nextBeat += 0.08 * e;
    }
    if (this.P && this.nextBeat > 0 && n >= this.nextBeat && !this.silent) {
      const nb = this.nextBeat;
      while (this.nextBeat <= n) this.nextBeat += this.P;
      this.fireBeat(tMs - (n - nb) * hs * 1000, nb);
    }

    // Ghost-Pulse: nur wenn ein erwarteter Schlag NICHT erkannt wurde (z. B. sehr leiser Clap)
    if (this.ghost && tMs >= this.ghost.due) {
      const g = this.ghost; this.ghost = null;
      if (gate) {
        if (g.kick && this.confK > 0.45 && this.lastOnT[0] < g.t0 - 110) this.inject(0, 0.35 + 0.4 * this.confK, tMs);
        if (g.clap && this.confS > 0.45 && this.lastOnT[2] < g.t0 - 110) this.inject(2, 0.3 + 0.4 * this.confS, tMs);
      }
    }

    // ---- Break / Drop pro Hop (niedrige Latenz) ----
    // Break-Erkennung nur am Kick-/Sub-Band (Pads und Flächen im Low-Band halten sonst den Wert oben)
    this.bassMid += this.aBassMid * (this.sm[0] - this.bassMid);
    this.bassPeak = Math.max(this.bassPeak * this.bpDecay, this.bassMid, 0.6);
    if (this.bassMid > 0.6) this.bassSeen = true;
    if (gate && this.bassMid < 0.3 * this.bassPeak) this.breakT += hs;
    else if (this.bassMid > 0.45 * this.bassPeak || !gate) this.breakT = 0;
    if (this.breakT >= 1.5 && !this.breakFired) { this.breakFired = true; this.cb.breakStart(); }
    if (this.breakT === 0) this.breakFired = false;
    const songHops = n - this.n0;
    if (gate && this.bassSeen && songHops > 6 * R && this.breakT >= 1.2 && (n - this.lastDropN) > 5 * R &&
        ((onset[0] && rel[0] > 0.55) || this.sm[0] > 0.8)) {
      this.fireDrop(Math.min(1, 0.7 + this.breakT / 12), tMs);
    }
    // Drop nach Build-up OHNE kompletten Break (Bass nur abgesenkt, z. B. Schluss-Drops im Pop):
    // erst Bass-Senke (< 55 % für ~1 s) plus Spannung, dann kehrt der Kick kräftig zurück.
    this.tensMax = Math.max(this.tensMax * this.tensDecay, this.tension);
    if (gate && this.bassMid < 0.55 * this.bassPeak) this.dipT += hs;
    else if (this.bassMid > 0.72 * this.bassPeak || !gate) { if (this.dipT > 0) this.dipMem = Math.max(this.dipMem, this.dipT); this.dipT = 0; }
    this.dipMem = Math.max(0, this.dipMem - 0.5 * hs);
    const dipped = Math.max(this.dipT, this.dipMem);
    if (gate && this.bassSeen && songHops > 8 * R && this.breakT < 1.2 && (n - this.lastDropN) > 8 * R &&
        onset[0] && rel[0] > 0.6 && this.sm[0] > 0.75 * this.bassPeak &&
        ((dipped >= 0.9 && this.tensMax > 0.3) || dipped >= 2.0)) {
      this.fireDrop(this.tensMax > 0.3 ? 0.85 : 0.65, tMs);
      this.dipMem = 0;
    }

    // ---- Struktur (10 Hz) & Tempo (alle 0.4 s) ----
    if (n % this.structEvery === 0) this.structStep(tMs);
    if (n - this.lastSolve >= 0.4 * R && !this.silent) { this.lastSolve = n; this.solve(); }

    hist.k[hi] = tgt[0]; hist.s[hi] = tgt[2]; hist.h[hi] = tgt[3]; hist.o[hi] = o; hist.t[hi] = this.tension;
  }

  // ------------------------------------------------------------------ Beats & Takt
  fireBeat(tMs, nBeat) {
    this.beatCount++;
    if (this.prevBeatHop > 0) {
      const A = this.accentAt(this.prevBeatHop);
      this.accents.push(A.acc); if (this.accents.length > 32) this.accents.shift();
      this.hitsAny.push(A.hit); this.hitsK.push(A.kHit); this.hitsS.push(A.sHit);
      for (const h of [this.hitsAny, this.hitsK, this.hitsS]) if (h.length > 8) h.shift();
      const mean = (h) => h.length ? h.reduce((s, v) => s + v, 0) / h.length : 0;
      this.gridConf = mean(this.hitsAny); this.confK = mean(this.hitsK); this.confS = mean(this.hitsS);
    }
    this.prevBeatHop = nBeat;
    this.barStep = (this.barStep + 1) % this.meter;
    if (this.barStep === 0) this.barCount++;
    if (this.beatCount % 4 === 0) this.evalMeter();
    const step = this.barStep, M = this.meter;
    this.hist.m[this.n % this.HL] |= 1;
    this.cb.beat(step, M);
    if (step === 0 && this.barCount % 4 === 0) this.cb.phrase(tMs);
    const kickPos = (step === 0) || (M === 4 && step === 2);
    const clapPos = (M === 4 && (step === 1 || step === 3)) || (M === 3 && step === 2);
    this.ghost = { due: tMs + 70, t0: tMs, kick: kickPos, clap: clapPos };
  }

  accentAt(h) {
    const OL = this.OL, a = Math.round(h) - 1, b = Math.round(h) + Math.ceil(0.4 * this.P);
    let km = 0, sm = 0, bs = 0, mo = 0, c = 0;
    for (let q = a; q <= b; q++) {
      const i = q & (OL - 1);
      km = Math.max(km, this.kRing[i]); sm = Math.max(sm, this.sRing[i]);
      bs += this.bRing[i]; mo = Math.max(mo, this.oss[i]); c++;
    }
    return { acc: km + 0.5 * bs / c, hit: mo > 1.5 ? 1 : 0, kHit: km > 0.45 ? 1 : 0, sHit: sm > 0.4 ? 1 : 0 };
  }

  evalMeter() {
    const A = this.accents;
    if (A.length < 12) return;
    // Ohne tragende Kicks/Claps (Breakdown, Riser) ist jede Taktschätzung Zufall -> aktuellen Takt behalten
    if (this.confK < 0.5 && this.confS < 0.5) return;
    const cand = [3, 4, 5, 6, 7], pri = { 3: 1.03, 4: 1.10, 5: 0.98, 6: 1.03, 7: 0.97 };
    const mean = A.reduce((s, v) => s + v, 0) / A.length;
    if (mean < 0.02) return;
    const score = (M, ph) => {
      let s = 0, c = 0;
      for (let i = 0; i < A.length; i++) if (i % M === ph) { s += A[i]; c++; }
      return c < 2 ? 0 : (s / c) / mean * pri[M];
    };
    let bm = this.meter, bp = 0, bc = 0;
    for (const M of cand) for (let ph = 0; ph < M; ph++) { const sc = score(M, ph); if (sc > bc) { bc = sc; bm = M; bp = ph; } }
    if (bc < 1.14) return;
    if (bm !== this.meter) {
      if (this.meterCand === bm) this.meterCandN++; else { this.meterCand = bm; this.meterCandN = 1; }
      if (this.meterCandN < 2) return;
      this.meter = bm; this.meterCand = 0;
    } else {
      // Gleicher Takt: nur neu ausrichten, wenn die neue Phase deutlich besser ist als die aktuelle
      const curPh = (((A.length - this.barStep) % bm) + bm) % bm;
      if (bc <= score(bm, curPh) * 1.12) return;
    }
    this.barStep = (((A.length - bp) % this.meter) + this.meter) % this.meter;
  }

  // Ein Drop landet musikalisch auf der "1": nächsten Beat zur Eins machen
  alignDownbeat() {
    if (!this.P || this.nextBeat < 0) return;
    const n = this.n, last = this.nextBeat - this.P;
    if (this.nextBeat - n < n - last) { this.barStep = this.meter - 1; this.barCount = -1; }
    else { this.barStep = 0; this.barCount = 0; this.cb.beat(0, this.meter); }
    this.accents = [];
  }

  // ------------------------------------------------------------------ Tempo & Phase
  solve() {
    this.solveTempo();
    if (this.P) this.solvePhase();
  }

  solveTempo() {
    const R = this.rate, OL = this.OL, n = this.n;
    const W = Math.min(n - this.n0, Math.floor(7 * R));
    if (W < 2.5 * R) return;
    const x = this.xbuf; let mean = 0;
    for (let i = 0; i < W; i++) { const v = this.oss[(n - W + 1 + i) & (OL - 1)]; x[i] = v; mean += v; }
    mean /= W;
    let e = 0;
    for (let i = 0; i < W; i++) { x[i] -= mean; e += x[i] * x[i]; }
    if (e / W < 0.02) { this.tempoConf *= 0.8; return; }          // kein rhythmischer Inhalt
    const minLag = Math.floor(R * 60 / 185), maxLag = Math.ceil(R * 60 / 65);
    const maxAc = Math.min(W - 10, maxLag * 4 + 3);
    const ac = this.acbuf; ac.fill(0);
    for (let lag = minLag - 1; lag <= maxAc; lag++) {
      let s = 0;
      for (let i = lag; i < W; i++) s += x[i] * x[i - lag];
      ac[lag] = s / (W - lag);
    }
    const sal = this.salbuf; sal.fill(0);
    let best = -1, bestS = 0, sum = 0, cnt = 0;
    for (let L = minLag; L <= maxLag; L++) {
      let s = Math.max(0, ac[L]);
      if (2 * L <= maxAc) s += 0.5 * Math.max(0, ac[2 * L]);
      if (4 * L <= maxAc) s += 0.35 * Math.max(0, ac[4 * L]);
      const bpmL = R * 60 / L;
      const pr = Math.exp(-0.5 * Math.pow(Math.log2(bpmL / 118) / 0.6, 2));
      s *= 0.35 + 0.65 * pr;
      sal[L] = s; sum += s; cnt++;
      if (s > bestS) { bestS = s; best = L; }
    }
    if (best < 0) return;
    let exact = best;
    if (best > minLag && best < maxLag) {
      const y0 = sal[best - 1], y1 = sal[best], y2 = sal[best + 1], den = y0 - 2 * y1 + y2;
      if (den < 0) exact = best + Math.max(-0.5, Math.min(0.5, 0.5 * (y0 - y2) / den));
    }
    // Feinauflösung über das k-fache der Periode (k=4: 4x genauer)
    for (const k of [4, 3, 2]) {
      const c = Math.round(k * exact);
      if (c + k + 1 > maxAc) continue;
      let bl = c, bv = -1e9;
      for (let l = c - k; l <= c + k; l++) if (ac[l] > bv) { bv = ac[l]; bl = l; }
      let ex = bl;
      if (ac[bl - 1] !== undefined && bl > c - k && bl < c + k) {
        const y0 = ac[bl - 1], y1 = ac[bl], y2 = ac[bl + 1], den = y0 - 2 * y1 + y2;
        if (den < 0) ex = bl + Math.max(-0.5, Math.min(0.5, 0.5 * (y0 - y2) / den));
      }
      exact = ex / k; break;
    }
    const bpm = R * 60 / exact;
    const conf = Math.max(0, Math.min(1, ((bestS / (sum / cnt)) - 1.5) / 3.5));
    this.tempoConf += (conf - this.tempoConf) * 0.4;
    if (n < this.tempoLockN) return;
    if (this.bpm === 0) { this.setBpm(bpm); return; }
    if (this.breakT >= 1.0) return;   // Riser/Snare-Rolls beschleunigen scheinbar -> Tempo im Breakdown einfrieren
    if (Math.abs(bpm / this.bpm - 1) < 0.045) { this.setBpm(this.bpm + (bpm - this.bpm) * 0.3); this.challengerN = 0; }
    else {
      if (this.challenger > 0 && Math.abs(bpm / this.challenger - 1) < 0.04) this.challengerN++;
      else { this.challenger = bpm; this.challengerN = 1; }
      if (this.challengerN >= (n < this.fastUntil ? 1 : 3) || this.tempoConf < 0.15) { this.setBpm(bpm); this.challengerN = 0; }
    }
  }

  setBpm(b) {
    const oldP = this.P;
    this.bpm = b; this.P = this.rate * 60 / b;
    if (this.nextBeat > 0 && oldP > 0) this.nextBeat = (this.nextBeat - oldP) + this.P;
  }

  phaseScore(phi, P, K, W) {
    const n = this.n, OL = this.OL;
    let s = 0, w = 1;
    for (let k = 0; k <= K; k++) {
      const pos = Math.round(n - phi - k * P);
      if (pos <= n - W + 1) break;
      let v = 0;
      for (let d = -1; d <= 1; d++) {
        const q = pos + d;
        if (q > n || q <= n - W) continue;
        v += (d === 0 ? 1.0 : 0.6) * this.oss[q & (OL - 1)];
      }
      s += w * v; w *= 0.9;
    }
    return s;
  }

  solvePhase() {
    const R = this.rate, n = this.n, P = this.P;
    const W = Math.min(n - this.n0, Math.floor(7 * R));
    const K = Math.min(12, Math.floor(W / P) - 1);
    if (K < 2) return;
    const Pi = Math.max(2, Math.round(P));
    let bestPhi = 0, bestS = -1;
    for (let phi = 0; phi < Pi; phi++) {
      const s = this.phaseScore(phi, P, K, W);
      if (s > bestS) { bestS = s; bestPhi = phi; }
    }
    if (bestS <= 0) return;
    const beatHop = n - bestPhi;
    if (this.nextBeat < 0) { this.nextBeat = beatHop + P; this.barStep = this.meter - 1; return; }
    const last = this.nextBeat - P;
    let err = beatHop - last; err -= Math.round(err / P) * P;
    if (Math.abs(err) <= 0.12 * P) { this.nextBeat += 0.25 * err; this.phaseChallengerN = 0; }
    else {
      const curPhi = (((n - last) % P) + P) % P;
      const curS = this.phaseScore(curPhi, P, K, W);
      if (bestS > 1.3 * curS) this.phaseChallengerN++; else this.phaseChallengerN = 0;
      if (this.phaseChallengerN >= 2) { this.nextBeat += err; this.phaseChallengerN = 0; }
    }
  }

  tap(bpm, tMs) {
    this.setBpm(bpm);
    const tapHop = this.n + (tMs - this.lastT) / (this.hs * 1000);
    this.nextBeat = tapHop + this.P;
    this.barStep = 0; this.barCount = 0; this.accents = [];
    this.tempoLockN = this.n + 15 * this.rate;
    this.cb.beat(0, this.meter);
  }

  // ------------------------------------------------------------------ Struktur
  structStep(tMs) {
    const n = this.n, R = this.rate;
    // Lautstärke-Sprung
    this.loudHist.push(this.loudFast); if (this.loudHist.length > 20) this.loudHist.shift();
    if (this.loudHist.length >= 20 && (n - this.n0) > 6 * R && (n - this.lastDropN) > 4 * R) {
      let ref = 0; for (let i = 0; i < 12; i++) ref += this.loudHist[i]; ref /= 12;
      if (this.bassSeen && this.loudFast > 0.02 && this.loudFast / (ref + 1e-4) > 1.8 && Math.max(this.sm[0], this.sm[1]) > 0.6)
        this.fireDrop(0.55, tMs);
    }
    // Spannung (Build-up): steigende Höhen/Zentroid, steigende Onset-Dichte, fehlender Bass
    const centRise = Math.max(0, Math.min(1, (this.cFast / (this.cSlow + 1) - 1.12) / 0.5));
    const hiRise = Math.max(0, Math.min(1, (this.sm[4] / (this.slow[4] + 0.05) - 1.2) / 0.8));
    const densRise = Math.max(0, Math.min(1, (this.dens[0] / (this.dens[1] + 0.5) - 1.2) / 1.0));
    const inBreak = this.breakT >= 0.9;
    // Crescendo (lauter werdend über einige Sekunden) baut ebenfalls Spannung auf – wichtig für Orchester & Balladen
    const cresc = Math.max(0, Math.min(1, (this.loudFast / (this.loudSlow + 1e-4) - 1.12) / 0.6));
    let target = 0.5 * Math.max(centRise, hiRise) + 0.5 * densRise + (inBreak ? 0.35 : 0);
    target = Math.max(target, 0.7 * cresc);
    target = Math.max(0, Math.min(1, target));
    if (!this.silent && (n - this.lastDropN) > 1.5 * R) {
      const a = target > this.tension ? 1 - Math.exp(-0.1 / 1.2) : 1 - Math.exp(-0.1 / 0.8);
      this.tension += a * (target - this.tension);
    } else this.tension *= 0.9;
    // Abschnittswechsel: Spektralprofil der letzten 1.5 s vs. der Zeit davor
    const v = [this.sm[0], this.sm[1], this.sm[2], this.sm[3], this.sm[4]];
    this.sHist.push(v); if (this.sHist.length > 80) this.sHist.shift();
    if (this.sHist.length >= 70) {
      const L = this.sHist.length, ma = [0, 0, 0, 0, 0], mb = [0, 0, 0, 0, 0];
      for (let i = L - 15; i < L; i++) for (let b = 0; b < 5; b++) ma[b] += this.sHist[i][b] / 15;
      for (let i = L - 70; i < L - 25; i++) for (let b = 0; b < 5; b++) mb[b] += this.sHist[i][b] / 45;
      let dist = 0; for (let b = 0; b < 5; b++) dist += Math.abs(ma[b] - mb[b]) / 5;
      if (dist > Math.max(0.3, 2.0 * this.novAvg) && (n - this.lastSectionN) > 7 * R && (n - this.lastDropN) > 2 * R) {
        this.lastSectionN = n; this.hist.m[n % this.HL] |= 4; this.cb.section(Math.min(1, dist));
        // "Lift": neuer Abschnitt ist deutlich voller/lauter -> kleiner Impact (z. B. Refrain, Bridge mit mehr Energie)
        let up = 0; for (let b = 0; b < 5; b++) up += (ma[b] - mb[b]) / 5;
        // nicht im Breakdown/Build-up (Riser machen den Klang auch "voller") – dort entscheidet der echte Drop
        if (up > 0.12 && (n - this.lastDropN) > 4 * R && (n - this.lastLiftN) > 8 * R && n >= this.noDropUntil &&
            this.breakT < 0.3 && this.dipT < 0.5 && this.tension < 0.3) this.fireLift(Math.min(0.6, 0.3 + up), tMs);
      }
      this.novAvg += (dist - this.novAvg) * (1 - Math.exp(-0.1 / 8));
    }
    // Zustandsanzeige
    if (this.silent) this.state = 'Stille';
    else if (tMs - this.dropT < 2500) this.state = (this.dropT === this.liftT) ? 'Lift ▲' : 'DROP';
    else if (this.tension > 0.35) this.state = 'Build-up ▲';
    else if (inBreak) this.state = 'Breakdown';
    else this.state = 'Groove';
  }

  fireLift(s, tMs) {
    this.dropStrength = s; this.dropT = tMs; this.liftT = tMs; this.lastLiftN = this.n;
    for (const i of [0, 2]) { this.pulse[i] = Math.max(this.pulse[i], 0.9); this.pulseT[i] = tMs; }
    this.hist.m[this.n % this.HL] |= 2;
    this.cb.lift(s);
  }

  fireDrop(s, tMs) {
    if (this.n < this.noDropUntil) return;                 // während einer Crossfade-Überblendung keine Drops
    this.lastDropN = this.n; this.dropStrength = s; this.dropT = tMs; this.tension = 0; this.breakT = 0;
    this.dipT = 0; this.dipMem = 0; this.tensMax = 0;
    for (const i of [0, 2]) { this.pulse[i] = 1.2; this.pulseT[i] = tMs; }
    this.hist.m[this.n % this.HL] |= 2;
    this.alignDownbeat();
    this.cb.drop(s);
  }

  // ------------------------------------------------------------------ Melodie (ca. 23 x pro Sekunde)
  pushMelody(m) {
    const midi = m[0], conf = m[1];
    this.melConf += (conf - this.melConf) * 0.25;
    if (conf > 0.3 && midi > 0) {
      this.melMidi = this.melMidi ? this.melMidi + (midi - this.melMidi) * 0.35 : midi;   // weiches Gleiten (~0,1 s)
      this.melNote = Math.round(midi);
    }
  }

  // ------------------------------------------------------------------ Tonart
  pushChroma(c) {
    this.chromaN++;
    let mx = 0; for (let k = 0; k < 12; k++) mx = Math.max(mx, c[k]);
    if (mx < 0.05) return;
    const a = Math.max(this.aChroma, 1 / Math.min(this.chromaN, 170));
    for (let k = 0; k < 12; k++) this.chroma[k] += a * (c[k] / mx - this.chroma[k]);
    if (this.chromaN % 12 === 0) this.estimateKey();
  }

  estimateKey() {
    const x = this.chroma; let mx = 0;
    for (let k = 0; k < 12; k++) mx += x[k]; mx /= 12;
    let sx = 0; for (let k = 0; k < 12; k++) sx += (x[k] - mx) * (x[k] - mx);
    sx = Math.sqrt(sx); if (sx < 1e-4) return;
    let br = 0, bm = 'Maj', bs = -2;
    for (const mode of ['Maj', 'Min']) {
      const P = KEY_PROFS[mode];
      for (let root = 0; root < 12; root++) {
        let d = 0;
        for (let i = 0; i < 12; i++) d += (x[(root + i) % 12] - mx) * P.c[i];
        const r = d / (sx * P.nrm);
        if (r > bs) { bs = r; br = root; bm = mode; }
      }
    }
    if (!this.keyKnown) { this.key = { root: br, mode: bm, score: bs }; this.keyKnown = true; return; }
    if (br === this.key.root && bm === this.key.mode) { this.keyCand = null; this.key.score = bs; return; }
    const id = br + bm;
    if (this.keyCand === id) this.keyCandN++; else { this.keyCand = id; this.keyCandN = 1; }
    if (this.keyCandN >= 3) { this.key = { root: br, mode: bm, score: bs }; this.keyCand = null; }
  }

  // ------------------------------------------------------------------ Visuelle Werte zum Zeitpunkt "now"
  sample(now) {
    const o = this.out;
    const p = (i) => this.pulse[i] * Math.exp(-Math.max(0, now - this.pulseT[i]) / P_TAU[i]);
    // Intensität: aktuelle Lautheit relativ zur typischen Lautheit der letzten Minuten (0.3..1)
    const I = this.loudRef > 0.004 ? Math.max(0.25, Math.min(1, Math.pow(this.loudSm / this.loudRef, 0.9))) : 1;
    const g = 0.25 + 0.75 * I, np = 1 - this.perc, acc = p(4);
    o.intensity = I;
    o.kick = g * Math.max(p(0), 0.9 * np * acc);
    o.clap = g * Math.max(p(2), 0.55 * np * acc);
    o.hat = g * p(3);
    o.vox = g * p(5);
    o.bass = this.bass * (0.55 + 0.45 * I); o.mid = this.midLvl * (0.55 + 0.45 * I);
    o.high = Math.max(this.hiLvl * (0.55 + 0.45 * I), 0.9 * o.hat);
    o.loud = this.loudSm;
    o.drop = this.dropStrength * Math.exp(-Math.max(0, now - this.dropT) / 700) * (0.5 + 0.5 * I);
    o.tension = this.tension;
    o.melody = this.melMidi ? Math.max(0, Math.min(1, (this.melMidi - 48) / 36)) : 0.5;   // Tonhöhe 0 (tief) .. 1 (hoch)
    o.melConf = Math.max(0, Math.min(1, this.melConf * 1.4));
    o.harm = this.harm;
    return o;
  }
}
// ==== DSP-CORE END ==========================================================
