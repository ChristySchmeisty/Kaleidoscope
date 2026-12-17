// Kaleidoskop – Regie: Welten, Kapitel, Formen, Blüten – entscheidet, was das Kaleidoskop gerade zeigt
// ============================================================================
// ==== LOOK START ============================================================
// Look-Steuerung: macht aus Brain-Daten die "Regie" des Bildes.
//  - Warp-Hüllkurve (Spaghettisierung) ist an die Phrasen gekoppelt: Aufbau -> Spitze -> garantierter Rückfall
//  - Verweil-Limit, Energieabfall, Taktwechsel und Abschnittswechsel erzwingen die Rückkehr zu klaren Formen
//  - Song-Charakter: glatt gemischte Parameter aus 7 Archetypen (Tempo/Bass/Helligkeit/Dichte/Dynamik)
//  - Blüten-Regie (gelegentlich) und Retro-Erkennung (Synthwave/Outrun)
// ============================================================================
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const LOOK_KEYS = ['warpAmp', 'floor', 'poly', 'asymProb', 'ringLo', 'ringHi', 'speed', 'form', 'spread', 'maxHold',
                   'fl', 'wLotus', 'wLily', 'wHib', 'wJag', 'jag', 'wFrac', 'wRay', 'wGyr', 'wHyp'];
const LOOK_NEUTRAL = { warpAmp: 0.7, floor: 0.12, poly: 0.4, asymProb: 0.4, ringLo: 9, ringHi: 13, speed: 1, form: 0, spread: 0.28, maxHold: 6,
                       fl: 0.35, wLotus: 1, wLily: 1, wHib: 1, wJag: 1, jag: 0.15, wFrac: 0.8, wRay: 0.8, wGyr: 0.7, wHyp: 0.7, phraseBars: 4, pool: [6, 8, 10, 12] };
const WORLD_NAMES = ['Tunnel', 'Fraktal', 'Raum-Tunnel', 'Synthwave-Roadtrip', 'Organische Höhle', 'Hyperraum'];
// Blütenfamilien: [Lotus-artig, Lilien-artig, Hibiskus-artig, Zackig] -> Shader-Typen
// 0 Lotus, 1 Lilie, 2 Hibiskus, 3 Zackenstern, 4 Rose, 5 Dahlie, 6 Kirschblüte, 7 Sonnenblume, 8 Orchidee
const FLOWER_FAMILIES = [[0, 4, 6], [1, 8], [2, 7], [3, 5]];
const FLOWER_NAMES = ['Lotus', 'Lilie', 'Hibiskus', 'Zackenstern', 'Rose', 'Dahlie', 'Kirschblüte', 'Sonnenblume', 'Orchidee'];
// v = [Tempo, Bass, Helligkeit, Onset-Dichte, Dynamik] jeweils 0..1
// fl = Blüten-Wahrscheinlichkeit pro Phrase, w* = Gewicht der Blütenarten, jag = Zacken an den Blütenrändern
const ARCH = [
  { name: 'Ambient · weich',    v: [0.22, 0.35, 0.30, 0.12, 0.35], p: { warpAmp: 0.42, floor: 0.06, poly: 0.18, asymProb: 0.80, ringLo: 6.5, ringHi: 10, speed: 0.72, form: -0.10, spread: 0.34, maxHold: 7, fl: 0.55, wLotus: 3, wLily: 1.5, wHib: 0.5, wJag: 0.2, jag: 0.0,  wFrac: 1.4, wRay: 0.3, wGyr: 1.3, wHyp: 0.8, phraseBars: 8, pool: [4, 6, 8] } },
  { name: 'Techno · Treiber',   v: [0.68, 0.80, 0.40, 0.80, 0.15], p: { warpAmp: 0.95, floor: 0.14, poly: 0.75, asymProb: 0.25, ringLo: 11,  ringHi: 16, speed: 1.10, form: 0.00,  spread: 0.26, maxHold: 5, fl: 0.22, wLotus: 0.5, wLily: 0.3, wHib: 0.6, wJag: 3, jag: 0.55, wFrac: 0.4, wRay: 1.6, wGyr: 0.4, wHyp: 1.5, phraseBars: 4, pool: [8, 10, 12] } },
  { name: 'Pop · hell',         v: [0.50, 0.45, 0.78, 0.50, 0.20], p: { warpAmp: 0.65, floor: 0.12, poly: 0.50, asymProb: 0.45, ringLo: 9,   ringHi: 13, speed: 0.95, form: 0.08,  spread: 0.30, maxHold: 6, fl: 0.42, wLotus: 1, wLily: 1.5, wHib: 2, wJag: 0.7, jag: 0.15, wFrac: 0.8, wRay: 0.8, wGyr: 0.8, wHyp: 1.0, phraseBars: 4, pool: [6, 8, 10] } },
  { name: 'Dark · Bass',        v: [0.32, 0.90, 0.20, 0.45, 0.25], p: { warpAmp: 0.85, floor: 0.10, poly: 0.30, asymProb: 0.55, ringLo: 7,   ringHi: 11, speed: 0.85, form: -0.14, spread: 0.40, maxHold: 6, fl: 0.25, wLotus: 1.2, wLily: 0.6, wHib: 0.4, wJag: 2, jag: 0.45, wFrac: 0.6, wRay: 1.4, wGyr: 1.2, wHyp: 0.9, phraseBars: 4, pool: [4, 6, 8] } },
  { name: 'Organisch · warm',   v: [0.38, 0.20, 0.55, 0.25, 0.40], p: { warpAmp: 0.48, floor: 0.08, poly: 0.22, asymProb: 0.95, ringLo: 8,   ringHi: 12, speed: 0.80, form: 0.04,  spread: 0.36, maxHold: 7, fl: 0.6, wLotus: 1.5, wLily: 2.5, wHib: 1.5, wJag: 0.2, jag: 0.05, wFrac: 1.3, wRay: 0.3, wGyr: 1.5, wHyp: 0.3, phraseBars: 8, pool: [6, 8] } },
  { name: 'Hochenergie',        v: [0.95, 0.70, 0.62, 0.92, 0.15], p: { warpAmp: 1.00, floor: 0.20, poly: 0.60, asymProb: 0.30, ringLo: 12,  ringHi: 18, speed: 1.25, form: 0.12,  spread: 0.24, maxHold: 4, fl: 0.25, wLotus: 0.3, wLily: 0.5, wHib: 1.5, wJag: 2.5, jag: 0.6, wFrac: 0.5, wRay: 1.8, wGyr: 0.4, wHyp: 1.8, phraseBars: 4, pool: [10, 12, 8] } },
  { name: 'Klassik · Orchester', v: [0.35, 0.20, 0.45, 0.15, 0.85], p: { warpAmp: 0.32, floor: 0.04, poly: 0.25, asymProb: 0.85, ringLo: 6,   ringHi: 10, speed: 0.70, form: 0.06,  spread: 0.32, maxHold: 5, fl: 0.65, wLotus: 2.5, wLily: 2.5, wHib: 0.6, wJag: 0.3, jag: 0.0, wFrac: 1.5, wRay: 0.2, wGyr: 1.0, wHyp: 0.6, phraseBars: 8, pool: [6, 8, 12] } },
];
const RETRO_V = [0.40, 0.50, 0.60, 0.55];     // Synthwave-Klang: ~85-120 BPM, mittlerer Bass, hell, Arpeggien, Backbeat

class Look {
  constructor() {
    this.reseed();
    this.C = { ...LOOK_NEUTRAL, pool: LOOK_NEUTRAL.pool.slice() };
    this.arch = -1; this.name = 'Hört zu …'; this.feat = [0, 0, 0, 0, 0];
    this.warp = 0.3; this.clarity = 0.3; this.asym = 0; this.poly = 0.3; this.ring = 10;
    this.asymT = 0; this.polyT = 0.3; this.ringT = 10;
    this.hold = 0; this.cool = 0; this.loudAvg = 0; this.t = 0; this.pos = 0; this.idleT = 0;
    this.hueJitter = (this.rng() - 0.5) * 0.14; this.hueJitterT = this.hueJitter;
    this.boost = 0; this.rotBoost = 0;
    // Blüten
    this.flowerSetting = 1; this.fl = null; this.flCool = 12;
    this.flower = 0; this.flowerType = 0; this.flowerMode = 0; this.flowerProg = 0; this.flowerJag = 0;
    // Retro
    this.retroSetting = 1; this.retroMeta = 0; this.retroAudio = 0; this.retro = 0;
    // Welten: 0 Tunnel (Heimat), 1 Fraktal, 2 Raum-Tunnel, 3 Synthwave, 4 Organische Höhle, 5 Hyperraum
    this.worldSetting = 1; this.world = 0; this.worldNext = 0; this.worldMix = 0; this.worldDur = 2.5;
    this.worldT = 0; this.worldStay = 45; this.harm = 0.5; this.worldSoft = 1;
    // Neon-Kranz (Retro-Symbole im Mandala)
    this.nn = null; this.neonCool = 6; this.neon = 0; this.neonProg = 0; this.neonMode = 0; this.neonA = 0; this.neonB = 1;
    // Nutzer-Einstellungen
    this.style = 'reise';                                  // 'reise' = entspannte Kapitel, 'lebendig' = reagiert auf Ereignisse
    this.worldsOn = [true, true, true, false, true, true];   // Welt 3 = Roadtrip (eigener Modus)
    this.flowersOn = new Array(9).fill(true);
    this.warpAmt = 0.35;                                   // Verzerrung 0..1
    this.geo = 0.4;                                        // Anteil klarer Geometrie 0..1
    this.spag = 0; this.spagSetting = 1; this.spagWait = 50 + Math.random() * 60; this.sp = null;   // Fäden-Phasen
    this.chapLen = 110;                                    // Kapitel-Länge (s) im Reise-Modus
    // Reise-Kapitel
    this.chapNo = 0; this.chapT = 0; this.chapDur = 90; this.chapMoment = false; this.chapReady = false;
    this.wantMorph = false; this.eSlow = 0.6;
  }
  get reise() { return this.style === 'reise'; }
  reseed() { this.rng = mulberry32((Math.random() * 4294967296) >>> 0); }
  home() { if (this.worldsOn[0]) return 0; const i = this.worldsOn.findIndex((on, j) => on && j !== 3); return i < 0 ? 0 : i; }   // Welt 3 = Roadtrip-Modus

  // Neuer Song: nichts springt – Charakter gleitet zurück zur Mitte, neue Farblage wird eingeblendet
  newSong() {
    this.reseed();
    this.arch = -1; this.name = 'Hört zu …';
    this.hold = 0; this.cool = 0; this.loudAvg = 0;
    this.hueJitterT = (this.rng() - 0.5) * 0.14;
    this.boost += 7 + this.rng() * 30;
    this.flCool = Math.min(this.flCool, 8 + this.rng() * 10);
    if (this.reise) this.chapReady = this.chapT > 20;      // neuer Song = guter Moment für das nächste Kapitel
    else this.onPhrase();
  }

  features(B) {
    const bpm = B.bpm || 70;
    return [clamp01((bpm - 60) / 100),
            clamp01((B.bassShare() - 0.45) / 0.5),
            clamp01(Math.log2(Math.max(B.cSlow, 200) / 400) / 3),
            clamp01(B.dens[1] / 4),
            clamp01((B.dynStd() - 2.5) / 8)];
  }

  updatePersona(dt, B) {
    const age = (B.n - B.n0) / B.rate, ready = clamp01((age - 8) / 14);
    const f = this.feat = this.features(B);
    const ws = new Array(ARCH.length); let sum = 1e-9, bi = 0;
    for (let i = 0; i < ARCH.length; i++) {
      let d = 0; for (let k = 0; k < 5; k++) { const e = f[k] - ARCH[i].v[k]; d += e * e; }
      ws[i] = Math.exp(-d / (2 * 0.32 * 0.32)); sum += ws[i];
      if (ws[i] > ws[bi]) bi = i;
    }
    const a = 1 - Math.exp(-dt / (this.reise ? 12 : 4));    // Reise: Charakter ändert sich noch gemächlicher
    for (const key of LOOK_KEYS) {
      let t = 0; for (let i = 0; i < ARCH.length; i++) t += ws[i] * ARCH[i].p[key];
      t /= sum;
      const tgt = LOOK_NEUTRAL[key] + (t - LOOK_NEUTRAL[key]) * ready;
      this.C[key] += (tgt - this.C[key]) * a;
    }
    if (ready > 0.5 && bi !== this.arch && ws[bi] > 1.25 * (this.arch >= 0 ? ws[this.arch] : 0)) {
      this.arch = bi; this.name = ARCH[bi].name;
      this.C.phraseBars = ARCH[bi].p.phraseBars; this.C.pool = ARCH[bi].p.pool.slice();
    }
    let d = 0; for (let k = 0; k < 4; k++) { const e = f[k] - RETRO_V[k]; d += e * e; }
    const ra = Math.exp(-d / (2 * 0.25 * 0.25)) * clamp01((B.confS - 0.4) / 0.4) * ready;
    this.retroAudio += (ra - this.retroAudio) * a;
  }

  // S: brain.sample(), B: brain (darf null sein), idle: 0..1 (Ruhe-Modus ohne Musik)
  update(dt, S, B, idle = 0) {
    const kf = (tau) => 1 - Math.exp(-dt / tau);
    const C = this.C, R = this.reise;
    this.t += dt;
    this.fastT = Math.max(0, (this.fastT || 0) - dt);
    if (B) this.updatePersona(dt, B);
    this.hueJitter += (this.hueJitterT - this.hueJitter) * kf(R ? 8 : 3);
    this.idleT += dt * idle;
    if (this.idleT > (R ? 24 : 14)) { this.idleT = 0; this.onPhrase(); if (this.rng() < 0.35) this.maybeFlower('idle', 1); }
    const T = S.tension, D = S.drop, I = S.intensity === undefined ? 1 : S.intensity;
    this.eSlow += (I * (1 - idle) - this.eSlow) * kf(15);    // Energie des Songs, über ~15 s gemittelt

    let pos;
    if (B && B.P && B.nextBeat > 0) {
      const L = C.phraseBars, frac = clamp01(1 - (B.nextBeat - B.n) / B.P);
      const bars = ((B.barCount % L) + L) % L;
      pos = (bars + (B.barStep + frac) / B.meter) / L;
    } else pos = (this.t % 16) / 16;
    this.pos = pos;

    // ---- Blüten & Neon-Kranz (Reise: langsam ein- und ausblenden) ----
    const fadeIn = R ? 4 : 1.4, fadeOut = R ? 5 : 1.8;
    this.flCool -= dt;
    if (this.fl) {
      const fl = this.fl; fl.t += dt;
      const env = Math.min(clamp01(fl.t / fadeIn), clamp01((fl.dur - fl.t) / fadeOut));
      this.flower = env * env * (3 - 2 * env);
      this.flowerProg = clamp01(fl.t / fl.dur);
      this.flowerJag = clamp01(C.jag * (R ? 0.5 : 1) + (R ? 0.2 : 0.6) * T + (fl.type === 3 || fl.type === 5 ? 0.35 : 0)) * (fl.type === 7 || fl.type === 6 ? 0.3 : 1);
      if (fl.t >= fl.dur) { this.fl = null; this.flower = 0; }
    }
    this.neonCool -= dt;
    if (this.nn) {
      const nn = this.nn; nn.t += dt;
      const env = Math.min(clamp01(nn.t / fadeIn), clamp01((nn.dur - nn.t) / fadeOut));
      this.neon = env * env * (3 - 2 * env) * clamp01(this.retro / 0.45);
      this.neonProg = clamp01(nn.t / nn.dur);
      if (nn.t >= nn.dur) { this.nn = null; this.neon = 0; }
    }

    if (R) {
      // ================= REISE: langsame Kapitel, nichts springt =================
      this.chapT += dt;
      if (idle < 0.5) {
        if (this.chapT > this.chapDur) this.chapReady = true;           // nächster Abschnitts-/Phrasenwechsel beginnt neues Kapitel
        if (this.chapT > this.chapDur + 25) this.nextChapter();         // spätestens dann
      }
      // Verzerrung: eine langsame Welle (~95 s), Höhe nach Regler und Song-Energie – keine Phrasen-Rampe, keine Drop-Spitze
      const wave = 0.5 + 0.5 * Math.sin(this.t * 2 * Math.PI / 95 + this.chapNo * 1.7);
      let target = Math.min(1, this.warpAmt * 1.25 * (0.25 + 0.75 * wave) * (0.55 + 0.45 * this.eSlow) + 0.15 * T * this.warpAmt);
      target = Math.min(target, 1 - 0.6 * Math.max(this.flower, this.neon));
      target += (0.06 - target) * idle;
      const quick = this.fastT > 0;                                    // gerade am Regler gedreht -> schnell sichtbar machen
      this.warp += (target - this.warp) * kf(quick ? 1.2 : 6);
      const tt = clamp01((0.75 - this.warp) / 0.6), cT = tt * tt * (3 - 2 * tt);
      this.clarity += (cT * this.geo * 0.8 - this.clarity) * kf(quick ? 1.0 : 4);
    } else {
      // ================= LEBENDIG: reagiert auf Phrasen, Drops, Abschnitte =================
      const ramp = Math.pow(clamp01((pos - 0.30) / 0.70), 1.6);
      this.loudAvg += (S.loud - this.loudAvg) * kf(6);
      const lowE = this.loudAvg > 0.01 && S.loud < 0.5 * this.loudAvg;
      let target = C.floor + C.warpAmp * ramp + 0.65 * T + D;
      target *= (0.5 + 0.5 * I) * (this.warpAmt / 0.35);
      if (lowE) target *= 0.3;
      target = Math.min(1, target);
      target = Math.min(target, 1 - 0.6 * Math.max(this.flower, this.neon));
      target += (0.06 - target) * idle;
      if (this.warp > 0.6) this.hold += dt; else this.hold = Math.max(0, this.hold - 2 * dt);
      if (this.hold > C.maxHold && this.cool <= 0) { this.cool = 3.5; this.hold = 0; }
      if (this.cool > 0) { this.cool -= dt; target = Math.min(target, 0.12); }
      const tau = target > this.warp ? (D > 0.3 ? 0.12 : 0.7) : (this.cool > 0 ? 0.45 : 0.9);
      this.warp += (target - this.warp) * kf(tau);
      const tt = clamp01((0.75 - this.warp) / 0.6), cT = tt * tt * (3 - 2 * tt);
      this.clarity += (cT * Math.min(1, this.geo * 2) - this.clarity) * kf(0.5);
    }

    // Fäden-Phase: ab und an fließen die Formen zu feinen Fäden zusammen (nur Tunnel), sehr weich ein- und ausgeblendet
    if (this.sp) {
      const sp = this.sp; sp.t += dt;
      const e = Math.min(clamp01(sp.t / 9), clamp01((sp.dur - sp.t) / 9));
      this.spag = e * e * (3 - 2 * e) * sp.amt;
      if (sp.t >= sp.dur || this.spagSetting === 0) { if (this.spagSetting === 0) this.spag = 0; this.sp = null; }
    } else {
      this.spag = 0;
      if (this.spagSetting > 0 && idle < 0.5) {
        this.spagWait -= dt;
        if (this.spagWait <= 0) this.startSpag();
      }
    }
    const g = R ? 8 : 2.5;
    this.asym += (this.asymT - this.asym) * kf(g);
    this.poly += (this.polyT - this.poly) * kf(g);
    // Ringdichte höchstens 0,15/s ändern: so bleibt die Fahrt nach außen immer stärker als jede Dichte-Änderung
    this.ring += Math.max(-0.15 * dt, Math.min(0.15 * dt, (this.ringT - this.ring) * kf(g)));

    // ---- Welten ----
    this.worldT += dt;
    this.worldSoft = R ? 1 : 0;
    if (this.worldMix > 0) {
      this.worldMix += dt / this.worldDur;
      if (this.worldMix >= 1) {
        this.world = this.worldNext; this.worldMix = 0; this.worldT = 0;
        const often = this.worldSetting === 2, rare = this.worldSetting === 0;
        this.worldStay = ((this.world === 0 ? (often ? 18 : 40) : (often ? 22 : 30)) + this.rng() * 20) * (rare ? 1.8 : 1);
      }
    } else if (!this.worldsOn[this.world] || this.world === 3) {
      this.startWorld(this.home(), R ? 8 : 2.5);                      // Welt wurde abgewählt
    } else if (this.world !== this.home() && this.t > (this.manualT || 0) &&
               (idle > 0.6 || (!R && this.worldT > this.worldStay + 40))) {
      this.startWorld(this.home(), R ? 8 : 3.0);                      // Heimweg (Ruhe-Modus oder zu lange weg)
    }
    if (S.harm !== undefined) this.harm += (S.harm - this.harm) * kf(2);

    // ---- Retro ----
    const rt = this.retroSetting === 2 ? 1 : this.retroSetting === 0 ? 0 : clamp01(this.retroMeta + 0.5 * this.retroAudio);
    const rAmt = this.retroSetting === 2 ? 1 : (rt <= 0.35 ? 0 : rt >= 0.75 ? 1 : ((rt - 0.35) / 0.4) ** 2 * (3 - 2 * (rt - 0.35) / 0.4));
    this.retro += (rAmt * (1 - 0.5 * idle) - this.retro) * kf(3);
    if (this.retro > 0.5 && this.arch >= 0) this.name = 'Retro · Neon';
    else if (this.arch >= 0) this.name = ARCH[this.arch].name;
    return this;
  }

  // ---- Reise-Kapitel ----
  startSpag(forced) {
    const often = this.spagSetting === 2;
    this.sp = { t: 0, dur: forced ? 30 : 22 + Math.random() * (often ? 30 : 22), amt: 0.75 + Math.random() * 0.25 };
    this.spagWait = often ? 70 + Math.random() * 70 : 160 + Math.random() * 160;
  }
  nextChapter() {
    const r = this.rng;
    this.chapNo++; this.chapT = 0; this.chapReady = false; this.chapMoment = false;
    this.chapDur = this.chapLen * (0.75 + 0.5 * r());
    this.onPhrase();                                     // neue Form-Ziele (gleiten über ~8 s)
    this.wantMorph = true;                               // neue Spiegelachsen (langsamer Übergang)
    const pw = [0.35, 0.65, 1.0][this.worldSetting] || 0.65;
    if (this.worldMix === 0 && r() < pw) {
      const target = this.pickWorld('chapter');
      if (target >= 0) this.startWorld(target, 9 + 3 * r());
    }
  }

  // ---- Welten-Regie ----
  startWorld(target, dur) {
    if (target === this.world || this.worldMix > 0) return;
    this.worldNext = target; this.worldDur = dur; this.worldMix = 0.0001;
  }
  pickWorld(kind) {
    const h = this.harm, C = this.C, r = this.rng;
    const retroOk = this.retroSetting > 0 && this.retro > 0.45;
    const w = [
      this.reise ? 1.4 : 0,                                                    // Tunnel (Heimat) – im Reise-Modus gern wieder
      C.wFrac * (kind === 'section' ? 1.4 : 1) * (0.6 + 0.8 * h),
      C.wRay * (kind === 'drop' ? 1.8 : 1) * (1.4 - 0.8 * h),
      retroOk ? 3.0 * this.retro * (this.retroSetting === 2 ? 2 : 1) : 0,
      C.wGyr * (0.6 + 0.8 * h),
      C.wHyp * (kind === 'drop' ? 1.6 : 1)];
    for (let i = 0; i < w.length; i++) if (!this.worldsOn[i] || i === 3) w[i] = 0;   // Welt 3 ist ein eigener Modus
    w[this.world] = 0;
    const sum = w.reduce((a, b) => a + b, 0);
    if (sum <= 0) return -1;
    let x = r() * sum;
    for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; }
    return -1;
  }
  maybeWorld(kind) {
    if (this.reise || this.worldMix > 0 || this.worldT < this.worldStay || this.t < (this.manualT || 0)) return;
    const r = this.rng, often = this.worldSetting === 2, rare = this.worldSetting === 0;
    const dur = kind === 'drop' ? 1.2 : 2.8, home = this.home();
    if (this.world !== home && r() < 0.65) { this.startWorld(home, dur); return; }
    if (this.world === home) {
      let p = kind === 'drop' ? 0.55 : kind === 'section' ? 0.45 : 0.10;
      if (often) p = Math.min(1, p * 1.8);
      if (rare) p *= 0.5;
      if (r() > p) return;
    }
    const target = this.pickWorld(kind);
    if (target >= 0) this.startWorld(target, dur);
  }

  // ---- Neon-Kranz-Regie (nur bei Retro-Stimmung) ----
  maybeNeon(kind) {
    if (this.inRoad()) return false;
    if (typeof NEON_MANDALA === 'undefined' || this.retroSetting === 0 || this.retro < 0.45 || this.nn || this.fl || this.neonCool > 0) return false;
    const r = this.rng;
    if (r() > (kind === 'drop' ? 0.8 : kind === 'section' ? 0.6 : kind === 'reise' ? 0.7 : 0.45)) return false;
    const a = NEON_MANDALA[Math.floor(r() * NEON_MANDALA.length)];
    let b = NEON_MANDALA[Math.floor(r() * NEON_MANDALA.length)];
    if (b === a) b = NEON_MANDALA[(NEON_MANDALA.indexOf(a) + 3) % NEON_MANDALA.length];
    const mode = r() < 0.6 ? 0 : 1;
    const dur = this.reise ? (mode === 0 ? 15 + 4 * r() : 20 + 6 * r()) : (mode === 0 ? 7 + 2 * r() : 11 + 3 * r());
    this.nn = { t: 0, dur }; this.neonMode = mode; this.neonA = a; this.neonB = b; this.neonProg = 0;
    this.neonCool = dur + 8 + 12 * r();
    return true;
  }

  // ---- Blüten-Regie ----
  inRoad() { return typeof appMode !== 'undefined' && appMode === 'road'; }
  maybeFlower(kind, prob) {
    if (this.inRoad() || this.flowerSetting === 0 || this.fl || this.flCool > 0 || this.nn) return false;
    const often = this.flowerSetting === 2;
    if (this.rng() > Math.min(1, prob * (often ? 2.2 : 1))) return false;
    const C = this.C, r = this.rng;
    const fams = FLOWER_FAMILIES.map(f => f.filter(t => this.flowersOn[t]));   // nur ausgewählte Blütenarten
    const w = [C.wLotus, C.wLily, C.wHib * (1 + 2 * this.retro), C.wJag];
    if (kind === 'drop') { w[3] *= 2.5; w[2] *= 1.5; }
    if (kind === 'break' || kind === 'idle' || kind === 'reise') { w[0] *= 2.0; w[3] *= this.reise ? 0.4 : 0.3; }
    for (let i = 0; i < 4; i++) if (!fams[i].length) w[i] = 0;
    const s = w.reduce((a, b) => a + b, 0);
    if (s <= 0) return false;
    let x = r() * s, fam = 0;
    for (; fam < 3; fam++) { x -= w[fam]; if (x <= 0) break; }
    while (!fams[fam].length) fam = (fam + 1) % 4;
    const members = fams[fam];
    const type = members[Math.floor(r() * members.length)];
    let mode;
    if (kind === 'drop') mode = 1;
    else if (kind === 'break') mode = 0;
    else if (kind === 'idle') mode = r() < 0.6 ? 0 : 2;
    else { const m = r(); mode = m < 0.4 ? 0 : m < 0.7 ? 1 : 2; }
    const dur = this.reise ? (mode === 1 ? 14 + 4 * r() : 22 + 8 * r()) : (mode === 1 ? 6.5 + 2 * r() : 11 + 3 * r());
    this.fl = { type, mode, t: 0, dur };
    this.flowerType = type; this.flowerMode = mode; this.flowerProg = 0;
    this.flCool = dur + (often ? 5 + 6 * r() : 20 + 25 * r());
    return true;
  }

  // ---- Ereignisse ----
  onPhrase() {
    const C = this.C, r = this.rng;
    this.asymT = r() < C.asymProb * (0.7 + 0.6 * this.harm) ? 0.25 + 0.7 * r() : 0.0;
    this.polyT = r() < C.poly ? 0.65 + 0.35 * r() : 0.35 * r();
    this.ringT = C.ringLo + (C.ringHi - C.ringLo) * r();
  }
  // Reise: ein "Moment" (Blüte oder Neon-Kranz) pro Kapitel, im mittleren Teil, auf einer Phrasengrenze
  reiseMoment(kind) {
    if (this.chapMoment || this.chapT < this.chapDur * 0.25 || this.chapT > this.chapDur * 0.85) return;
    this.chapMoment = true;
    if (!this.maybeNeon('reise')) this.maybeFlower(kind, [0, 0.6, 0.95][this.flowerSetting]);
  }
  onMusicPhrase() {
    if (this.reise) { if (this.chapReady) this.nextChapter(); else this.reiseMoment('reise'); return; }
    this.onPhrase(); this.maybeNeon('phrase'); this.maybeFlower('phrase', this.C.fl); this.maybeWorld('phrase');
  }
  onDrop() {
    if (this.reise) { if (this.chapReady || this.chapT > this.chapDur * 0.6) this.nextChapter(); return; }
    this.asymT = 0; this.polyT = 0.75 + 0.25 * this.rng(); this.hold = 0; this.cool = 0; this.maybeNeon('drop'); this.maybeFlower('drop', 0.45); this.maybeWorld('drop');
  }
  onLift() {
    if (this.reise) { if (this.chapReady || this.chapT > this.chapDur * 0.6) this.nextChapter(); return; }
    this.hold = 0; this.cool = 0; this.polyT = 0.6 + 0.4 * this.rng(); this.maybeWorld('section');
  }
  onSection() {
    if (this.reise) { if (this.chapReady || this.chapT > this.chapDur * 0.6) this.nextChapter(); return; }
    if (this.warp > 0.5) this.cool = Math.max(this.cool, 2.5); this.onPhrase(); this.maybeNeon('section'); this.maybeWorld('section');
  }
  onMeter() { if (!this.reise) this.cool = Math.max(this.cool, 2.0); }
  onBreak() {
    if (this.reise) { this.reiseMoment('break'); return; }         // Breakdown = ruhige Blüte, wenn das Kapitel noch keine hatte
    this.cool = Math.max(this.cool, 1.5); this.maybeFlower('break', 0.5);
  }
}
// ==== LOOK END ==============================================================
