// Kaleidoskop – Audio-Eingang, Songwechsel, Spotify-Anzeige, Kalibrierung
// --- AUDIO-PIPELINE ---
const workletSrc = `${FFT}\n${FeatureExtractor}\n` + `
class FeatProc extends AudioWorkletProcessor {
  constructor() { super(); this.fx = new FeatureExtractor(sampleRate); this.mono = new Float32Array(128); }
  process(inputs) {
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const L = inp[0], R = inp[1] || L, n = L.length;
    if (this.mono.length !== n) this.mono = new Float32Array(n);
    for (let i = 0; i < n; i++) this.mono[i] = 0.5 * (L[i] + R[i]);
    this.fx.pushBlock(this.mono, (r) => this.port.postMessage(r));
    return true;
  }
}
registerProcessor('feat-proc', FeatProc);`;

let audioCtx = null, audioStream = null, delayNode, outputGainNode, brain = null;
let lookaheadSec = 0, syncOffsetMs = 0, clockOff = null;
const HOP = 512;

function getDelayMs() {
  if (lookaheadSec <= 0 || !audioCtx) return 0;
  const lat = (audioCtx.outputLatency || audioCtx.baseLatency || 0) * 1000;
  return Math.max(0, lookaheadSec * 1000 + lat + syncOffsetMs);
}

// In der Desktop-App wird der Systemton abgegriffen -> verzögerte Wiedergabe würde sich selbst aufnehmen
if (IS_ELECTRON) document.getElementById('lookaheadToggle').closest('.lookahead-row').style.display = 'none';
document.querySelectorAll('#lookaheadToggle button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#lookaheadToggle button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    lookaheadSec = parseFloat(btn.dataset.delay);
    lookaheadHint.classList.toggle('visible', lookaheadSec > 0);
    syncRow.style.display = lookaheadSec > 0 ? 'flex' : 'none';
    visualQueue.length = 0;
    if (delayNode && outputGainNode && audioCtx) {
      delayNode.delayTime.setTargetAtTime(Math.max(0.01, lookaheadSec), audioCtx.currentTime, 0.05);
      outputGainNode.gain.setTargetAtTime(lookaheadSec > 0 ? 1.0 : 0.0, audioCtx.currentTime, 0.05);
    }
  });
});
syncSlider.addEventListener('input', () => {
  syncOffsetMs = parseFloat(syncSlider.value);
  syncLabel.textContent = `Sync-Feintuning ${syncOffsetMs > 0 ? '+' : ''}${syncOffsetMs} ms`;
});

// UI-Ereignisse (Punkte) werden im Vorblick-Modus ebenfalls verzögert, damit sie zum gehörten Ton passen
let uiMeter = 4, dotElements = [];
function rebuildDots(meter) {
  dotsContainer.innerHTML = ''; dotElements = []; uiMeter = meter;
  for (let i = 0; i < meter; i++) {
    const d = document.createElement('div');
    let cls = 'dot';
    if (i === 0) cls += ' downbeat';
    else if (meter === 4 && (i === 1 || i === 3)) cls += ' backbeat';
    d.className = cls;
    dotsContainer.appendChild(d); dotElements.push(d);
  }
  meterBadge.textContent = meter === 6 ? '6/8' : `${meter}/4`;
}
rebuildDots(4);

// --- Segment-Morphing (Spiegelachsen): an Musik-Ereignisse gekoppelt ---
let segA = 8.0, segB = 6.0, segBlend = 0.0, isMorphingSeg = false, pendingMorph = null;
const SYM_ALL = [4, 6, 8, 10, 12];
const symOn = { 4: true, 6: true, 8: true, 10: true, 12: true };
function startMorph(pool) {
  const allowed = SYM_ALL.filter(n => symOn[n]);
  let cand = pool.filter(s => s !== segA && symOn[s]);
  if (!cand.length) cand = allowed.filter(s => s !== segA);
  if (!cand.length) return;
  segB = cand[Math.floor(Math.random() * cand.length)];
  segBlend = 0.0; isMorphingSeg = true;
}
function requestMorph(pool, immediate) {
  if (immediate && !isMorphingSeg) startMorph(pool); else pendingMorph = pool;
}

// Visuelle Zustände
let travel = 0, travelVel = 0, rotation = 0, journey = 0;
let beatPulse = 0, beatLock = 0;
let sBass = 0, sMid = 0, sHigh = 0, sEnergy = 0, sKick = 0, sClap = 0, sFormScale = 0.78, sArchMix = 0.45;
let harmonicHue = 0.72, harmonicWarmth = 0.5;
let idle = 1, silentFor = 0;                     // Idle: ruhige Eigenanimation, solange keine Musik läuft
const visualQueue = [];
const look = new Look();
let lastMeter = 4;

// Spiegelachsen-Pool je Anlass, abgeleitet vom Song-Charakter
function poolFor(kind) {
  const P = look.C.pool;
  let out;
  if (kind === 'drop') out = P.filter(s => s >= 8);
  else if (kind === 'break') out = P.filter(s => s <= 6);
  else out = sFormScale < 0.78 ? P.filter(s => s <= 8) : P.filter(s => s >= 6);
  if (!out.length) out = kind === 'drop' ? [8, 10, 12] : kind === 'break' ? [4, 6] : P;
  return out;
}

// --- SONGWECHSEL (Stille, Spotify oder manuell) ---
let lastNewSong = { t: -1e9, src: '' };
let xfadeSec = 0;
function onNewSong(src) {
  const now = performance.now();
  // Stille-Reset und Spotify-Meldung kommen oft kurz hintereinander -> nur einmal reagieren
  if (now - lastNewSong.t < 5000 && lastNewSong.src !== src) return;
  lastNewSong = { t: now, src };
  if (rec) rec.event('newSong', src);
  if (window.SKI) SKI.newSong();                                 // Skipiste: Pistenraupe walzt die Spuren glatt
  if (src === 'silence' || !brain) { look.newSong(); return; }   // bei 'silence' hat das Brain schon zurückgesetzt
  // Spotify mit Crossfade: Tempo & Charakter werden neu bestimmt, sobald der neue Song dominiert (-> cb.retune)
  brain.songChange(src === 'spotify' ? xfadeSec : 0);
}

function setupBrain() {
  brain = new Brain(audioCtx.sampleRate, HOP);
  brain.autoReset = !sp.healthy;
  brain.loudRef = parseFloat(LS.get('kal.loudRef')) || 0;        // typische Lautheit der letzten Sitzung
  brain.cb.beat = (step, meter) => {
    if (rec) rec.event('beat', step);
    if (meter !== lastMeter) { lastMeter = meter; look.onMeter(); if (rec) rec.event('meter', meter); }
    const fn = () => {
      if (meter !== uiMeter) rebuildDots(meter);
      dotElements.forEach((d, i) => d.classList.toggle('active', i === step));
    };
    const d = getDelayMs(); d > 0 ? setTimeout(fn, d) : fn();
    if (step === 0 && pendingMorph && !isMorphingSeg) { startMorph(pendingMorph); pendingMorph = null; }
  };
  brain.cb.retune = () => { look.newSong(); if (rec) rec.event('retune'); };
  // Reise: Spiegelachsen wechseln nur zu Kapitelbeginn (look.wantMorph, im Render-Loop). Lebendig: bei Ereignissen.
  brain.cb.lift = (s) => { look.onLift(); if (!look.reise) requestMorph(poolFor('drop'), true); if (rec) rec.event('lift', +s.toFixed(2)); };
  brain.cb.phrase = () => {
    look.onMusicPhrase();
    if (!look.reise && !isMorphingSeg && !pendingMorph) startMorph(poolFor('phrase'));
  };
  brain.cb.drop = (s) => {
    look.onDrop(); if (!look.reise) requestMorph(poolFor('drop'), true); if (rec) rec.event('drop', +s.toFixed(2));
  };
  brain.cb.breakStart = () => { look.onBreak(); if (!look.reise) requestMorph(poolFor('break'), false); if (rec) rec.event('break'); };
  brain.cb.section = (s) => { look.onSection(); if (!look.reise) requestMorph(poolFor('phrase'), false); if (rec) rec.event('section', +s.toFixed(2)); };
  brain.cb.silence = () => {
    clockOff = null;
    if (rec) rec.event('silence');
    if (brain.autoReset) onNewSong('silence');                    // ohne Spotify: Stille = vermutlich neuer Song
  };
}

let lastRecState = '', lastRecBpmT = 0;
function onFeature(d) {
  if (!brain) return;
  const f = d.f;
  const audioMs = f[0] * brain.hs * 1000;
  const arrival = performance.now();
  const off = arrival - audioMs;
  // Uhr-Abgleich Audio -> Bildschirm: frühester Eintreffzeitpunkt = beste Schätzung, minimale Drift-Korrektur
  if (clockOff === null || off < clockOff) clockOff = off; else clockOff += 0.002;
  if (rec && rec.active) rec.addFeature(f, d.c, d.m);                  // vor update(), damit Ereignisse diesem Hop zugeordnet werden
  brain.update(f, clockOff + audioMs);
  if (d.c) brain.pushChroma(d.c);
  if (d.m) brain.pushMelody(d.m);
  if (rec) {
    if (rec.active) {
      if (brain.lastEv[0] === brain.n) rec.event('kick');
      if (brain.lastEv[2] === brain.n) rec.event('clap');
      if (brain.state !== lastRecState) { lastRecState = brain.state; rec.event('state', brain.state); }
      if (arrival - lastRecBpmT > 5000) { lastRecBpmT = arrival; rec.event('bpm', +brain.bpm.toFixed(2)); }
    } else if (rec.full) finishRec('Aufnahme-Limit erreicht – gespeichert.');
  }
}

// --- AUDIO VERBINDEN / TRENNEN / AUTOMATISCH NEU VERBINDEN ---
let connecting = false, reconnectTimer = null, lastReconnectAt = -1e9, reconnectTries = 0;

async function connectAudio() {
  if (isConnected || connecting) return;
  connecting = true;
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    stream.getVideoTracks().forEach(t => t.stop());
    if (!stream.getAudioTracks().length) {
      notify("Kein Audio erhalten – beim Teilen den Tab wählen und 'Tab-Audio teilen' aktivieren.");
      return;
    }
    audioStream = stream;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    await audioCtx.resume();
    const url = URL.createObjectURL(new Blob([workletSrc], { type: 'application/javascript' }));
    await audioCtx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);

    const src = audioCtx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(audioCtx, 'feat-proc', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    setupBrain();
    node.port.onmessage = (e) => onFeature(e.data);
    const mute = audioCtx.createGain(); mute.gain.value = 0;
    src.connect(node); node.connect(mute); mute.connect(audioCtx.destination);
    if (window.SKI) SKI.attach(audioCtx, src);                    // Skipiste: eigene Notenerkennung (rechnet nur, wenn der Modus läuft)

    // Optionaler Verzögerungs-Pfad für den Vorblick-Modus
    delayNode = audioCtx.createDelay(10.0);
    delayNode.delayTime.value = Math.max(0.01, lookaheadSec);
    outputGainNode = audioCtx.createGain();
    outputGainNode.gain.value = lookaheadSec > 0 ? 1.0 : 0.0;
    src.connect(delayNode); delayNode.connect(outputGainNode); outputGainNode.connect(audioCtx.destination);

    const ctx = audioCtx;
    stream.getAudioTracks()[0].addEventListener('ended', () => { if (ctx === audioCtx) onAudioLost('Audioquelle beendet'); });
    audioCtx.addEventListener('statechange', () => {
      if (ctx !== audioCtx || ctx.state === 'running' || ctx.state === 'closed') return;
      ctx.resume().catch(() => {}).finally(() => { if (ctx === audioCtx && ctx.state !== 'running') onAudioLost('Audio angehalten'); });
    });
    startBtn.textContent = '✅ Verbunden';
    isConnected = true; clockOff = null; silentFor = 0; reconnectTries = 0;
    keepAwake();
    scheduleHide();
  } catch (e) {
    console.error(e);
    if (IS_ELECTRON) scheduleReconnect(Math.min(30000, 5000 * (++reconnectTries)), 'Verbindungsfehler');
    else notify("Verbindung fehlgeschlagen: " + (e && e.message ? e.message : e) + " – Spotify-Tab wählen, 'Tab-Audio teilen' aktivieren (Chrome/Edge).");
  } finally {
    connecting = false;
  }
}

function disconnectAudio() {
  if (rec) finishRec('Audio getrennt – Aufnahme gespeichert.');
  if (audioStream) audioStream.getTracks().forEach(t => t.stop());
  const ctx = audioCtx;
  audioCtx = null; audioStream = null; brain = null; isConnected = false; clockOff = null;
  if (window.SKI) SKI.detach();
  if (ctx) ctx.close().catch(() => {});
  startBtn.textContent = '🎵 Reise starten';
}

function onAudioLost(reason) {
  console.warn('Audio verloren:', reason);
  disconnectAudio();
  if (IS_ELECTRON) scheduleReconnect(1500, reason);
  else notify('Audio-Verbindung getrennt – bitte „Reise starten“ erneut klicken.');
}

// Desktop-App: Neuverbinden läuft über den Hauptprozess (braucht eine simulierte Nutzergeste)
function scheduleReconnect(ms, reason) {
  if (!IS_ELECTRON) return;
  const minGap = 8000, since = performance.now() - lastReconnectAt;
  if (since < minGap) ms = Math.max(ms, minGap - since);
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    lastReconnectAt = performance.now();
    console.warn('Verbinde Audio neu:', reason);
    window.kaleido.requestReconnect();
  }, ms);
}
window.kaleidoReconnect = async () => { if (isConnected) disconnectAudio(); await connectAudio(); };
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener('devicechange', () => { if (IS_ELECTRON && isConnected) scheduleReconnect(2000, 'Audiogerät gewechselt'); });
}

startBtn.addEventListener('click', () => { if (!isConnected) connectAudio(); });

// --- KALIBRIER-AUFNAHME ---
let rec = null;
function toggleRec() {
  if (rec) { finishRec('Aufnahme gespeichert.'); return; }
  if (!isConnected || !audioCtx) { notify('Erst „Reise starten“, dann aufnehmen.'); return; }
  rec = new Recorder(audioCtx.sampleRate, HOP);
  rec.settings = { react: +reactSlider.value, speed: +speedSlider.value, sog: +sogSlider.value, glow: +glowSlider.value, worlds: look.worldSetting, crossfade: xfadeSec, lookahead: lookaheadSec,
                   preset: activePreset, flowers: look.flowerSetting, retro: look.retroSetting, spotify: sp.healthy, electron: IS_ELECTRON };
  if (sp.track) rec.track(sp.track);
  lastRecState = ''; lastRecBpmT = 0;
  recBtn.classList.add('rec');
  notify('⏺ Aufnahme läuft – M = hier fehlte eine Reaktion, X = falsche Reaktion, R = stoppen', 5000);
}
function finishRec(msg) {
  const r = rec; rec = null;
  recBtn.classList.remove('rec'); recBtn.textContent = '⏺';
  if (!r || r.count < 50) return;
  const data = r.build({ tracksSeen: r.tracks.length });
  const stamp = r.startedAt.replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
  const first = r.tracks[0] ? '-' + String(r.tracks[0][2] || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40).replace(/\s+/g, '_') : '';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `kaleido-aufnahme-${stamp}${first}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  notify(`${msg} (${Math.round(r.seconds)} s, ${r.markers.length} Marker)`, 5000);
}
function addMarker(kind) {
  if (!rec) return;
  rec.marker(kind);
  notify(kind === 'miss' ? '📍 Marker: hier fehlte eine Reaktion' : '📍 Marker: falsche Reaktion', 1500);
}
recBtn.addEventListener('click', toggleRec);

// --- SPOTIFY ---
const sp = new SpotifyClient();
function spRefreshUI() {
  const redirect = sp.redirectUri();
  const ok = sp.connected;
  spSetup.style.display = ok ? 'none' : 'block';
  spBtn.textContent = ok ? 'Trennen' : 'Verbinden';
  spClientId.value = sp.clientId;
  if (!redirect) spHint.innerHTML = 'Spotify-Login funktioniert in der Desktop-App oder wenn die Seite über <code>http://127.0.0.1:PORT</code> läuft.';
  else spHint.innerHTML = `App auf developer.spotify.com anlegen (Web API), als Redirect-URI eintragen: <code>${redirect}</code>`;
  if (!ok) { spTitle.textContent = 'Nicht verbunden'; spArtist.textContent = 'Titel, Cover-Farben & sichere Songwechsel'; spCover.removeAttribute('src'); }
}
sp.onStatus = (s) => {
  if (!sp.track) { spTitle.textContent = s === 'aus' ? 'Nicht verbunden' : 'Spotify ' + s; }
  if (s.startsWith('Fehler')) spArtist.textContent = s;
  if (brain) brain.autoReset = !sp.healthy;
  spRefreshUI();
};
sp.onPlayState = (p) => { if (rec) rec.event('play', p ? 1 : 0); };
const RETRO_GENRE = /synthwave|retrowave|outrun|darksynth|new ?wave|italo|synth-?pop|city pop|vaporwave|chillwave|nu disco|electro.?funk|freestyle|hi-nrg|80s|eighties/i;
async function updateRetroMeta(tr) {
  let m = 0;
  const y = tr.year;
  if (y >= 1978 && y <= 1991) m += 0.55;
  else if ((y >= 1974 && y < 1978) || (y > 1991 && y <= 1995)) m += 0.25;
  let genres = [];
  try { if (tr.artistId) genres = await sp.genres(tr.artistId); } catch (e) { /* Genres nicht verfügbar */ }
  if (genres.some(g => RETRO_GENRE.test(g))) m += 0.6;
  if (genres.some(g => /classical|orchestra|opera|baroque|soundtrack|score/i.test(g))) m = 0;   // Klassik nie mit Neon
  if (sp.track === tr) look.retroMeta = Math.min(1, m);
}
sp.onTrack = async (tr, info) => {
  spTitle.textContent = tr.name || '–';
  spArtist.textContent = (tr.artists || '') + (tr.year ? ' · ' + tr.year : '');
  if (info.isNew || info.first) updateRetroMeta(tr);
  if (tr.coverUrl && spCover.getAttribute('src') !== tr.coverUrl) spCover.src = tr.coverUrl;
  if (brain) brain.autoReset = false;
  if (info.isNew) onNewSong('spotify');
  if (info.isNew || info.first) {
    if (rec) rec.track(tr);
    ASC.setCoverUrl(tr.coverUrl || null, tr.name, tr.artists);           // ASCII-Modus: neues Cover (mit Zeichenregen)
    DANCE.onTrack();                                                       // GIF-Party: bei „Wechsel pro Song“ neue Tänzer
    coverPalette = tr.coverUrl ? await loadCoverPalette(tr.coverUrl) : null;
    if (sp.track !== tr) return;                                   // inzwischen schon der nächste Song
    if (coverPalette && activePreset === 'cover') applyColors(coverPalette.c1, coverPalette.c2, coverPalette.c3, 'cover');
  }
};
async function loadCoverPalette(url) {
  try {
    const r = await fetch(url);
    const bmp = await createImageBitmap(await r.blob(), { resizeWidth: 48, resizeHeight: 48, resizeQuality: 'medium' });
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, 48, 48);
    return paletteFromPixels(ctx.getImageData(0, 0, 48, 48).data);
  } catch (e) { console.warn('Cover-Farben nicht lesbar:', e); return null; }
}
spClientId.addEventListener('change', () => sp.setClientId(spClientId.value));
spClientId.addEventListener('keydown', (e) => { if (e.key === 'Enter') spBtn.click(); });
spBtn.addEventListener('click', async () => {
  if (sp.connected) { sp.logout(); spRefreshUI(); return; }
  sp.setClientId(spClientId.value);
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    await sp.login();
  } catch (e) { notify(e.message || String(e)); }
});
// Rückkehr vom Spotify-Login im Browser (Seite über http://127.0.0.1 geöffnet)
(async () => {
  const q = new URLSearchParams(location.search);
  if (!IS_ELECTRON && (q.has('code') || q.has('error')) && q.has('state')) {
    try { await sp.finishLogin(location.href); } catch (e) { notify(e.message); }
    history.replaceState(null, '', location.pathname);
  } else if (sp.connected) sp.start();
  spRefreshUI();
})();
