// Kaleidoskop – Haupt-Schleife: berechnet jedes Bild
// --- RENDER LOOP ---
let lastFrame = performance.now(), lastHud = 0, lastWatch = 0, fpsAvg = 60;
let sogSm = 1, sMel = 0.5, sMelConf = 0, warpSm = 0.3;
const ZERO_S = { kick: 0, clap: 0, hat: 0, vox: 0, bass: 0, mid: 0, high: 0, loud: 0, drop: 0, tension: 0, intensity: 1 };
const RETRO_COLS = [[1.0, 0.16, 0.43], [0.02, 0.85, 0.91], [0.73, 0.40, 1.0]];   // Magenta, Cyan, Violett
const MIX_S = { ...ZERO_S };
const mixv = (a, b, t) => a + (b - a) * t;

const perfTag = () => (renderScale < 0.995 ? ' @' + Math.round(renderScale * 100) + '%' : '') + (PERF.level !== 'voll' ? ' · ' + PERF_LEVELS[PERF.level].name : '');
function render(now) {
  if (!PERF.ready) PERF.detect();
  const PL = PERF.cur();
  if (PL.cap && now - lastFrame < 1000 / PL.cap - 3) { requestAnimationFrame(render); return; }   // Light: nur jedes zweite Bild rechnen
  const dt = Math.max(0, Math.min((now - lastFrame) * 0.001, 0.1));   // nie negativ (erster Frame kann vor dem Start liegen)
  lastFrame = now;

  // Adaptive Auflösung im Rahmen der Leistungsstufe (Voll: 75–100 %, Mittel: 50–85 %, Light: 30–62 %, mit CCTV noch etwas tiefer)
  const sMin = PERF.scaleMin(), sMax = PL.sMax, tgt = PL.cap ? 1 / PL.cap : 1 / 60;
  const downAt = PL.cap ? tgt * 1.35 : (PERF.level === 'voll' ? 0.040 : 0.026), upAt = PL.cap ? tgt * 1.12 : (PERF.level === 'voll' ? 0.020 : 0.0185);
  if (renderScale > sMax) renderScale = sMax; if (renderScale < sMin) renderScale = sMin;
  if (dt < 0.09) dtAvg += (dt - dtAvg) * 0.03;
  if (dtAvg > downAt && renderScale > sMin) { slowTime += dt; if (slowTime > 3) { renderScale = Math.max(sMin, renderScale - 0.05); slowTime = 0; dtAvg = tgt * 1.1; PERF.lastDown = now; } }
  else if (dtAvg < upAt && renderScale < sMax && now - PERF.lastDown > 20000) { slowTime -= dt; if (slowTime < -4) { renderScale = Math.min(sMax, renderScale + 0.05); slowTime = 0; } }
  else slowTime = 0;
  // Auflösung: echte Bildschirmpixel (devicePixelRatio, max. 2), gedeckelt auf 4K (3840x2160)
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let cw = Math.max(2, Math.floor(window.innerWidth * dpr * renderScale)), ch = Math.max(2, Math.floor(window.innerHeight * dpr * renderScale));
  if (cw * ch > 8294400) { const k = Math.sqrt(8294400 / (cw * ch)); cw = Math.floor(cw * k); ch = Math.floor(ch * k); }
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  ensureTargets(cw, ch);
  fpsAvg += ((dt > 0 ? 1 / dt : 60) - fpsAvg) * 0.05;

  const react = parseFloat(reactSlider.value);
  const kf = (tau) => 1 - Math.exp(-dt / tau);   // framerate-unabhängiger Glättungsfaktor
  const userSpeed = parseFloat(speedSlider.value);              // nur der Regler – Musik ändert die Bewegung nie

  // --- Idle: keine Musik, Pause oder kein Audio -> ruhige, atmende Eigenanimation ---
  const audioOk = !!brain && !brain.silent && brain.loudSm > 0.003;
  silentFor = audioOk ? 0 : silentFor + dt;
  const paused = sp.healthy && sp.isPlaying === false;
  const idleTarget = (!brain || silentFor > 2.5 || (paused && silentFor > 0.4)) ? 1 : 0;
  idle += (idleTarget - idle) * kf(idleTarget > idle ? 1.6 : 0.25);   // langsam hinein, schnell heraus
  if (idle < 0.001) idle = 0;

  const S = brain ? brain.sample(now) : ZERO_S;
  const it = now / 1000;
  const breath = Math.pow(0.5 + 0.5 * Math.sin(it * 2 * Math.PI / 6.5), 3);     // ein Atemzug alle 6,5 s
  MIX_S.kick = mixv(S.kick, 0.22 * breath, idle);
  MIX_S.clap = S.clap * (1 - idle);
  MIX_S.hat = S.hat * (1 - idle);
  MIX_S.bass = mixv(S.bass, 0.32 + 0.12 * Math.sin(it * 0.31), idle);
  MIX_S.mid = mixv(S.mid, 0.30 + 0.12 * Math.sin(it * 0.23 + 1.0), idle);
  MIX_S.high = mixv(S.high, 0.18 + 0.08 * Math.sin(it * 0.17 + 2.0), idle);
  MIX_S.loud = mixv(S.loud, 0.1, idle);
  MIX_S.drop = S.drop * (1 - idle);
  MIX_S.tension = S.tension * (1 - idle);
  MIX_S.vox = S.vox * (1 - idle);
  MIX_S.intensity = mixv(S.intensity, 1, idle);
  const M = MIX_S;

  const tKick = Math.min(1.2, 0.95 * M.kick * react);
  const tClap = Math.min(1.2, 0.95 * M.clap * react);
  // Sofortiger Anstieg (Kick/Clap sind bereits exponentiell abklingend), nur minimale Anstiegsglättung gegen Pixel-Sprung
  // Reise: Beats als weiches Anschwellen und Ausatmen statt Blitz; Bass/Mitten färben langsam statt zu flackern
  const RZ = look.reise;
  if (RZ) {
    sKick += (tKick - sKick) * kf(tKick > sKick ? 0.07 : 0.30);
    sClap += (tClap - sClap) * kf(tClap > sClap ? 0.07 : 0.30);
  } else {
    sKick = tKick > sKick ? sKick + (tKick - sKick) * kf(0.010) : tKick;
    sClap = tClap > sClap ? sClap + (tClap - sClap) * kf(0.010) : tClap;
  }
  sBass += (M.bass - sBass) * kf(RZ ? 0.6 : 0.05);
  sMid  += (M.mid + 0.3 * M.vox - sMid) * kf(RZ ? 1.5 : 0.05);  // Mitten verschieben die Farbe -> im Reise-Modus langsam
  sHigh += (M.high + 0.1 * M.vox - sHigh) * kf(RZ ? 0.4 : 0.03);
  const energyTarget = mixv(Math.min(1, S.loud * 2.0), 0.2, idle);
  sEnergy += (energyTarget - sEnergy) * (energyTarget > sEnergy ? kf(0.10) : kf(0.65));

  // Adaptiv: Groß <-> Fein
  const intricacy = (M.high * 0.7 + M.mid * 0.5) - (M.bass * 0.65);
  const targetScale = Math.max(0.52, Math.min(1.26, 0.84 + look.C.form + intricacy * 0.52));
  // Formgröße wandert höchstens so schnell, dass die Fahrt nach außen immer überwiegt (sonst würden Muster kurz nach innen laufen)
  const fsRate = 0.012 * Math.max(0.2, travelVel / 0.255);
  sFormScale += Math.max(-fsRate * dt, Math.min(fsRate * dt, (targetScale - sFormScale) * kf(0.8)));
  const archSignal = Math.max(0, Math.min(1, 0.5 + 0.42 * Math.sin(journey * 0.26) + (M.bass - M.mid) * 0.35));
  sArchMix += (archSignal - sArchMix) * kf(look.reise ? 6 : 0.9);

  const T = M.tension, D = M.drop;
  look.update(dt, M, brain, idle);                 // Regie: Warp-Hüllkurve, Klarheit, Asymmetrie, Charakter
  // GLEICHMÄSSIGE FAHRT IN DIE TIEFE: konstante Geschwindigkeit und Drehung, nur vom Regler bestimmt.
  // (Leertaste = Schweben hält sie sanft an.) Musik wirkt ausschließlich auf Licht, Farbe und Muster.
  const targetVel = isHoverPaused ? 0 : 0.30 * userSpeed;
  travelVel += (targetVel - travelVel) * kf(1.5);
  travel += dt * travelVel;
  rotation += dt * 0.065 * (travelVel / 0.255) * parseFloat(rotSlider.value);
  journey += dt * 0.11 * (1 + 0.5 * T) * mixv(1, 0.6, idle) * parseFloat(wandelSlider.value);
  // Reise: neue Spiegelachsen nur zu Kapitelbeginn; abgewählte Achsenzahl sanft verlassen
  if (!isMorphingSeg && (look.wantMorph || !symOn[segA])) { look.wantMorph = false; startMorph(poolFor('phrase')); }

  // Modi: Roadtrip und ASCII laufen nur, wenn sie zu sehen sind
  stepModeFade(dt);
  const B = brain, lockOk = !!(B && B.P && B.nextBeat > 0 && B.tempoConf > 0.3 && !B.silent);
  if (appMode === 'gif' && DANCE.ok) DANCE.step(dt, { lockOk, bpm: lockOk ? B.bpm : 105, beatPh: lockOk ? clamp01(1 - (B.nextBeat - B.n) / B.P) : 0,
    bar: B ? B.barStep : 0, paused: isHoverPaused, idle, energy: sEnergy });
  if (appMode === 'sea' && SEA.ok) SEA.step(dt, { lockOk, bpm: lockOk ? B.bpm : 96, beatPh: lockOk ? clamp01(1 - (B.nextBeat - B.n) / B.P) : 0,
    bass: M.bass, kick: M.kick, drop: M.drop, energy: sEnergy, idle, paused: isHoverPaused, cols: [currCol1, currCol2, currCol3] });
  if (appMode === 'ski' && SKI.ok) SKI.step(dt, { drop: M.drop, idle, hasAudio: !!B, paused: isHoverPaused, cols: [currCol1, currCol2, currCol3] });
  if (appMode === 'road' && RT.ok) {
    RT.setArtist(sp.track && sp.track.artists);
    RT.step({ dt, bpm: lockOk ? Math.max(70, Math.min(150, B.bpm)) : 105, lockOk,
              beatPh: lockOk ? clamp01(1 - (B.nextBeat - B.n) / B.P) : (RT.S.beat % 1), down: !!(B && B.barStep === 0), paused: isHoverPaused, idle });
  }
  if (appMode === 'ascii' && ASC.ok) ASC.step(dt, isHoverPaused);
  // weiche Songwechsel-Sprünge (neue Startphase) über einige Sekunden einblenden statt springen
  if (look.boost > 0) { const d = Math.min(look.boost, dt * (look.reise ? 0.25 : 0.6)); journey += d; look.boost -= d; }   // nur Muster-Wandel, keine Bewegung
  look.rotBoost = 0;
  // Sog: nur der Regler (sanft geglättet). Musik wirkt über die Fluggeschwindigkeit – so strömt alles gleichmäßig nach außen.
  sogSm += (parseFloat(sogSlider.value) - sogSm) * kf(0.6);
  const sogEff = sogSm;
  // Melodie: Tonhöhe gleitet weich, wirkt nur, wenn sicher erkannt
  sMelConf += ((S.melConf || 0) * (1 - idle) - sMelConf) * kf(0.4);
  sMel += ((S.melody === undefined ? 0.5 : S.melody) - sMel) * kf(look.reise ? 2.5 : 0.15);   // Reise: Melodie färbt ganz langsam
  const melAmt = 0.5 + (sMel - 0.5) * sMelConf * (look.reise ? 0.3 : 1);   // Reise: Melodie färbt nur sanft
  // Verzerrung für den Shader höchstens 0,15/s ändern (sie verformt Muster – langsam bleibt es ein Fließen)
  warpSm += Math.max(-0.15 * dt, Math.min(0.15 * dt, look.warp - warpSm));

  if (isMorphingSeg) {
    segBlend += dt * (look.reise ? 0.07 : mixv(0.24, 0.12, idle));   // Reise: ~14 s sanftes Überblenden
    if (segBlend >= 1.0) { segA = segB; segBlend = 0.0; isMorphingSeg = false; }
  }
  // Im Idle wechseln die Spiegelachsen gelegentlich ganz ruhig
  if (idle > 0.9 && !isMorphingSeg && look.idleT > 13.9) startMorph([4, 6, 8, 10]);

  kickPill.classList.toggle('kick-hit', brain && sKick > 0.45 && idle < 0.5);
  melPill.classList.toggle('mel-hit', !!brain && M.vox > 0.4 && idle < 0.5);
  clapPill.classList.toggle('clap-hit', brain && sClap > 0.45 && idle < 0.5);

  // Tonart -> Farbe (langsam und stabil)
  if (brain && brain.keyKnown) {
    const targetHue = FIFTHS_POS[brain.key.root] / 12.0;
    let hueDiff = targetHue - harmonicHue;
    if (hueDiff > 0.5) hueDiff -= 1.0;
    if (hueDiff < -0.5) hueDiff += 1.0;
    harmonicHue = (harmonicHue + hueDiff * kf(look.reise ? 8 : 1.2) + 1.0) % 1.0;   // neue Tonart: Reise = langsamer Farbübergang
    harmonicWarmth += ((brain.key.mode === 'Maj' ? 1.0 : 0.0) - harmonicWarmth) * kf(look.reise ? 8 : 1.2);
  }

  // Wachhund (1 Hz, Desktop-App): Spotify spielt, aber seit 6 s kommt kein Ton an -> Aufnahme hängt, neu verbinden
  if (now - lastWatch > 1000) {
    lastWatch = now;
    if (IS_ELECTRON && isConnected) {
      const since = now - lastReconnectAt;
      if (sp.healthy && sp.isPlaying && silentFor > 6 && since > 20000) scheduleReconnect(0, 'Spotify spielt, aber kein Ton');
      else if (!sp.healthy && silentFor > 90 && since > 120000) scheduleReconnect(0, 'lange Stille');
    }
    if (rec && rec.active) recBtn.textContent = `⏺ ${Math.floor(rec.seconds / 60)}:${String(Math.floor(rec.seconds % 60)).padStart(2, '0')}`;
    if (brain && Math.floor(now / 1000) % 10 === 0 && brain.loudRef > 0.004) LS.set('kal.loudRef', brain.loudRef.toFixed(5));
  }

  // HUD (10 Hz)
  if (now - lastHud > 100) {
    lastHud = now;
    if (brain) {
      bpmLabel.textContent = brain.bpm ? `${brain.bpm.toFixed(1)} BPM` : '-- BPM';
      keyBadge.textContent = brain.keyKnown ? `${NOTE_NAMES[brain.key.root]} ${brain.key.mode}` : '--';
      stateLabel.textContent = idle > 0.5 ? 'Ruhe' : brain.state;
      tensionBar.style.width = `${Math.round(Math.min(1, brain.tension) * 100)}%`;
      confLabel.textContent = brain.bpm ? `Lock ${Math.round(brain.tempoConf * 100)}%` : 'Lock --';
      melPill.textContent = sMelConf > 0.25 && brain.melNote > 0 ? `♪ ${NOTE_NAMES[brain.melNote % 12]}${Math.floor(brain.melNote / 12) - 1}` : '♪ –';
    }
    if (now > notifyUntil) {
      const dirTag = isHoverPaused ? ' • Schwebt' : '';
      const recTag = rec ? ' • ● REC' : '';
      statsEl.style.color = '';
      if (!brain) statsEl.textContent = (IS_ELECTRON ? 'Warte auf Systemton …' : 'Bereit • Spotify-Tab Audio teilen') + recTag;
      else if (idle > 0.5) statsEl.textContent = `Ruhe-Modus • wartet auf Musik${paused ? ' (Spotify pausiert)' : ''}${recTag}`;
      else if (appMode === 'road') statsEl.textContent = `Roadtrip • ${RT_ZONES[RT.curZone()]}${RT.S.curTown ? ' (' + RT.S.curTown[0] + ')' : ''} • ${Math.round(fpsAvg)} fps${perfTag()}${dirTag}${recTag}`;
      else if (appMode === 'sea') statsEl.textContent = `Stürmische See • ${SEA.set.ship ? 'Kutter' : 'Brigg'} • ${SEA.set.style ? '1-Bit' : 'Pixel'}${SEA.frozen ? ' • ❄' : ''} • ${Math.round(fpsAvg)} fps${perfTag()}${dirTag}${recTag}`;
      else if (appMode === 'ski') statsEl.textContent = `Skipiste • ${SKI.set.route ? 'frei' : 'Regenbogen'} • ${SKI.skiers} Fahrer${SKI.grooming ? ' • 🚜' : ''} • ${Math.round(fpsAvg)} fps${perfTag()}${dirTag}${recTag}`;
      else if (appMode === 'gif') statsEl.textContent = `GIF-Party • ${DANCE.ok ? DANCE.slots.filter(d => d.ready && !d.leaving).length : 0} tanzen • ${DANCE.lib.length} GIFs • ${Math.round(fpsAvg)} fps${perfTag()}${dirTag}${recTag}`;
      else if (appMode === 'ascii') statsEl.textContent = `ASCII-Cover • ${ASC_MODES[ASC.shaderMode()]} • ${Math.round(fpsAvg)} fps${perfTag()}${dirTag}${recTag}`;
      else statsEl.textContent = `${look.name} • ${WORLD_NAMES[look.worldMix > 0 ? look.worldNext : look.world]} • ${segA} Achsen • ${Math.round(fpsAvg)} fps${perfTag()}${dirTag}${recTag}`;
    }
  }
  if (scopeOn) drawScope();

  // Farben
  if (activePreset === 'harmonic' || (activePreset === 'cover' && !coverPalette)) {
    const h1 = (harmonicHue + journey * 0.012 + look.hueJitter + 1.0) % 1.0;
    const h2 = (h1 + look.C.spread + harmonicWarmth * 0.10) % 1.0;
    const h3 = (h1 + 0.58 - harmonicWarmth * 0.08) % 1.0;
    targetCol1 = hslToRgb(h1, 0.78, 0.48 + harmonicWarmth * 0.06);
    targetCol2 = hslToRgb(h2, 0.85, 0.52 + harmonicWarmth * 0.08);
    targetCol3 = hslToRgb(h3, 0.92, 0.58 + harmonicWarmth * 0.08);
  }

  // Retro-Stimmung tönt die automatischen Farbwelten (Harmonic/Cover) in Richtung Magenta/Cyan/Violett
  const rk = (activePreset === 'harmonic' || activePreset === 'cover') ? look.retro * 0.55 : 0;
  const ck = kf(0.33);
  for (let i = 0; i < 3; i++) {
    currCol1[i] += (mixv(targetCol1[i], RETRO_COLS[0][i], rk) - currCol1[i]) * ck;
    currCol2[i] += (mixv(targetCol2[i], RETRO_COLS[1][i], rk) - currCol2[i]) * ck;
    currCol3[i] += (mixv(targetCol3[i], RETRO_COLS[2][i], rk) - currCol3[i]) * ck;
  }

  // Puls im Takt (z. B. Rücklichter): phasenstarr am erkannten Schlag, Taktbeginn heller.
  // Ohne sicheren Takt: ruhiges Atmen statt falschem Blinken.
  {
    const B = brain;
    let target;
    if (B && B.P && B.nextBeat > 0 && B.tempoConf > 0.3 && !B.silent) {
      const frac = clamp01(1 - (B.nextBeat - B.n) / B.P);
      const acc = B.barStep === 0 ? 1 : 0.72;
      target = acc * Math.exp(-frac * 3.2);
      beatLock += (1 - beatLock) * kf(1.5);
    } else { target = 0.35 + 0.25 * Math.sin(now / 1000 * 1.3); beatLock += (0 - beatLock) * kf(1.5); }
    beatPulse = target;
  }
  const snap = {
    t: now, travel, rotation, kick: sKick, clap: sClap, bass: sBass, mid: sMid, high: sHigh, energy: sEnergy,
    journey, formScale: sFormScale, archMix: sArchMix, segA, segB, segBlend,
    drop: M.drop * react * (look.reise ? 0.35 : 1), tension: M.tension, reise: look.reise,
    warp: warpSm, clarity: look.clarity, spag: (look.world === 0 || look.worldNext === 0) ? look.spag : 0, beat: beatPulse,
    asym: look.asym, poly: look.poly, ring: look.ring,
    sog: sogEff, glow: parseFloat(glowSlider.value), melody: melAmt, mel: Math.min(1, M.vox * 1.2) * react,
    worldA: look.world, worldB: look.worldNext, worldMix: look.worldMix, worldSoft: look.worldSoft,
    bright: parseFloat(brightSlider.value) * (FILTER.mode === 2 ? 1 : modeFade), sat: parseFloat(satSlider.value),
    neon: look.neon, neonProg: look.neonProg, neonMode: look.neonMode, neonA: look.neonA, neonB: look.neonB,
    flower: look.flower, flowerType: look.flowerType, flowerMode: look.flowerMode,
    flowerProg: look.flowerProg, flowerJag: look.flowerJag, retro: look.retro * 0.85,
    col1: currCol1.slice(), col2: currCol2.slice(), col3: currCol3.slice()
  };

  // Vorblick-Modus: Bild um die Audio-Verzögerung zurückhalten (Live = sofort)
  let frame = snap;
  const delayMs = getDelayMs();
  if (delayMs > 0) {
    visualQueue.push(snap);
    const target = now - delayMs;
    while (visualQueue.length > 2 && visualQueue[1].t <= target) visualQueue.shift();
    frame = visualQueue[0];
  } else if (visualQueue.length) visualQueue.length = 0;

  gl.useProgram(program);
  gl.uniform2f(U.resolution, canvas.width, canvas.height);
  gl.uniform1f(U.q, PERF.cur().q);                              // Detailstufe (Light: weniger Rechenschritte)
  gl.uniform1f(U.travel, frame.travel);
  gl.uniform1f(U.rotation, frame.rotation);
  gl.uniform1f(U.kick, frame.kick);
  gl.uniform1f(U.clap, frame.clap);
  gl.uniform1f(U.bass, frame.bass);
  gl.uniform1f(U.mid, frame.mid);
  gl.uniform1f(U.high, frame.high);
  gl.uniform1f(U.energy, frame.energy);
  gl.uniform1f(U.journey, frame.journey);
  gl.uniform1f(U.formScale, frame.formScale);
  gl.uniform1f(U.archMix, frame.archMix);
  gl.uniform1f(U.segA, frame.segA);
  gl.uniform1f(U.segB, frame.segB);
  gl.uniform1f(U.segBlend, frame.segBlend);
  gl.uniform1f(U.drop, frame.drop);
  gl.uniform1f(U.tension, frame.tension);
  gl.uniform1f(U.warp, frame.warp);
  gl.uniform1f(U.clarity, frame.clarity);
  gl.uniform1f(U.spag, frame.spag || 0);
  gl.uniform1f(U.beat, frame.beat || 0);
  gl.uniform1f(U.asym, frame.asym);
  gl.uniform1f(U.poly, frame.poly);
  gl.uniform1f(U.ring, frame.ring);
  gl.uniform1f(U.worldA, frame.worldA);
  gl.uniform1f(U.worldB, frame.worldB);
  gl.uniform1f(U.worldMix, frame.worldMix);
  gl.uniform1f(U.worldSoft, frame.worldSoft);
  gl.uniform1f(U.melody, frame.melody);
  gl.uniform1f(U.mel, frame.mel);
  gl.uniform1f(U.neon, frame.neon);
  gl.uniform1f(U.neonProg, frame.neonProg);
  gl.uniform1f(U.neonMode, frame.neonMode);
  gl.uniform1f(U.neonA, frame.neonA);
  gl.uniform1f(U.neonB, frame.neonB);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, iconTex); gl.uniform1i(U.icons, 3);
  gl.uniform1f(U.sog, frame.sog);
  gl.uniform1f(U.flower, frame.flower);
  gl.uniform1f(U.flowerType, frame.flowerType);
  gl.uniform1f(U.flowerMode, frame.flowerMode);
  gl.uniform1f(U.flowerProg, frame.flowerProg);
  gl.uniform1f(U.flowerJag, frame.flowerJag);
  gl.uniform1f(U.retro, frame.retro);
  gl.uniform3fv(U.col1, frame.col1);
  gl.uniform3fv(U.col2, frame.col2);
  gl.uniform3fv(U.col3, frame.col3);

  // Bild des aktiven Modus in die Szene zeichnen (die Nachbearbeitung – Bloom, Helligkeit – ist für alle gleich)
  if (appMode === 'road' && RT.ok) {
    RT.render(post.w, post.h, frame.beat || 0, [frame.col1, frame.col2, frame.col3], post.scene);
    frame.w3 = 1;                                                // keine Nachzieh-Spuren/Drehung (Schrift bleibt scharf)
  } else if (appMode === 'ascii' && ASC.ok) {
    ASC.render(post.scene, frame.beat || 0, 1);
    frame.w3 = 1;
  } else if (appMode === 'sea' && SEA.ok) {
    SEA.render(post.scene, 1);
    frame.w3 = 1;
  } else if (appMode === 'ski' && SKI.ok) {
    SKI.render(post.scene, 1);
    frame.w3 = 1;
  } else if (appMode === 'gif' && DANCE.ok) {
    let bgTex = null;
    if (DANCE.set.bg === 1) {                                    // Kaleidoskop gedimmt als Hintergrund
      if (!DANCE.bgT || DANCE.bgT.w !== post.w || DANCE.bgT.h !== post.h) {
        if (DANCE.bgT) { gl.deleteTexture(DANCE.bgT.tex); gl.deleteFramebuffer(DANCE.bgT.fb); }
        gl.activeTexture(gl.TEXTURE14); DANCE.bgT = makeTarget(post.w, post.h);   // freie Einheit, sonst landet das Ziel auf der Symbol-Textur
      }
      gl.useProgram(program); drawTo(DANCE.bgT); bgTex = DANCE.bgT.tex;
    }
    DANCE.render(post.scene, [frame.col1, frame.col2, frame.col3], frame.energy || 0, 1, bgTex);
    frame.w3 = 1;
  } else {
    frame.w3 = 0;
    drawTo(post.scene);                                          // Kaleidoskop-Shader (Uniforms oben gesetzt)
  }
  runPost(frame, dt);
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
