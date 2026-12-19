// Kaleidoskop – Einstellungen, Presets, Speichern
// --- EINSTELLUNGEN (bleiben über Neustarts erhalten) ---
const rotSlider = document.getElementById('rotSlider'), wandelSlider = document.getElementById('wandelSlider');
const warpSlider = document.getElementById('warpSlider'), geoSlider = document.getElementById('geoSlider');
const brightSlider = document.getElementById('brightSlider'), satSlider = document.getElementById('satSlider');
const chapSlider = document.getElementById('chapSlider');
const pct = (v) => Math.round(v * 100) + ' %';
// Regler: Zahl zeigt den Wert, grün = Standard. Doppelklick auf Regler oder Zahl = zurück auf Standard.
const SLIDERS = [
  { el: speedSlider, id: 'speed', def: 0.85, fmt: (v) => pct(v / 0.85) },
  { el: reactSlider, id: 'react', def: 0.45, fmt: pct },
  { el: glowSlider, id: 'glow', def: 0.4, fmt: pct },
  { el: sogSlider, id: 'sog', def: 1, fmt: pct },
  { el: warpSlider, id: 'warp', def: 0.35, fmt: pct, on: (v) => { look.warpAmt = v; look.fastT = 5; } },
  { el: geoSlider, id: 'geo', def: 0.4, fmt: pct, on: (v) => { look.geo = v; look.fastT = 5; } },
  { el: wandelSlider, id: 'wandel', def: 0.8, fmt: pct },
  { el: rotSlider, id: 'rot', def: 1, fmt: pct },
  { el: brightSlider, id: 'bright', def: 1, fmt: pct },
  { el: satSlider, id: 'sat', def: 1, fmt: pct },
  { el: chapSlider, id: 'chap', def: 110, fmt: (v) => v >= 60 ? (v / 60).toFixed(v % 60 ? 1 : 0).replace('.', ',') + ' min' : v + ' s', on: (v) => {
    look.chapLen = v;
    if (look.chapDur > v * 1.25) look.chapDur = v;                 // kürzer gestellt -> wirkt sofort
    if (look.chapT > look.chapDur) look.chapReady = true;
  } },
];
for (const S of SLIDERS) S.val = document.getElementById(S.id + 'Val');
function showVal(S) {
  const v = +S.el.value;
  S.val.textContent = S.fmt(v);
  S.val.classList.toggle('std', Math.abs(v - S.def) < 1e-6);
  S.val.title = 'Standard: ' + S.fmt(S.def) + ' (Doppelklick)';
  if (S.on) S.on(v);
}
function setSeg(id, v) { document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('active', String(b.dataset.v) === String(v))); }
function setXf(v) { xfadeSec = v; xfSlider.value = v; xfLabel.textContent = `Spotify-Crossfade ${v} s`; }
function setStyle(v) { look.style = v; setSeg('styleToggle', v); }

// Checkbox-Raster: Welten, Blüten, Symmetrie
function buildChecks(containerId, names, state, onChange) {
  const box = document.getElementById(containerId);
  box.innerHTML = '';
  names.forEach((name, i) => {
    const lab = document.createElement('label'); lab.className = 'chk';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!state(i);
    cb.addEventListener('change', () => { onChange(i, cb.checked, cb); saveSettings(); });
    lab.appendChild(cb); lab.appendChild(document.createTextNode(name));
    box.appendChild(lab);
  });
}
function refreshChecks() {
  buildChecks('worldChecks', WORLD_NAMES, (i) => look.worldsOn[i], (i, on, cb) => {
    look.worldsOn[i] = on;
    if (!look.worldsOn.some((v, j) => v && j !== 3)) { look.worldsOn[i] = true; cb.checked = true; notify('Mindestens eine Welt muss aktiv bleiben.', 2500); }
  });
  const wl = document.querySelectorAll('#worldChecks label'); if (wl[3]) wl[3].style.display = 'none';   // Welt 3 = eigener Modus (Roadtrip)
  buildChecks('flowerChecks', FLOWER_NAMES, (i) => look.flowersOn[i], (i, on) => {
    look.flowersOn[i] = on;
    if (!on && look.fl && look.fl.type === i) look.fl.dur = Math.min(look.fl.dur, look.fl.t + 2);   // laufende Blüte sanft ausblenden
  });
  buildChecks('symChecks', SYM_ALL.map(String), (i) => symOn[SYM_ALL[i]], (i, on, cb) => {
    symOn[SYM_ALL[i]] = on;
    if (!SYM_ALL.some(n => symOn[n])) { symOn[SYM_ALL[i]] = true; cb.checked = true; }
  });
}

// Alle Einstellungen als Schnappschuss (für Speichern, Presets und eigene Plätze)
function snapshot() {
  return {
    style: look.style, sliders: Object.fromEntries(SLIDERS.map(S => [S.id, +S.el.value])),
    mode: modeNext || appMode, ascii: { mode: ASC.mode, cs: ASC.cs, col: ASC.col, dens: ASC.dens, rot: ASC.rot }, gif: DANCE.getSet(), sea: SEA.getSet(), ski: SKI.getSet(), filter: FILTER.mode,
    flowers: look.flowerSetting, retro: look.retroSetting, worlds: look.worldSetting, spag: look.spagSetting, roadTempo: RT.tempo, roadEv: RT.evSetting,
    worldsOn: look.worldsOn.slice(), flowersOn: look.flowersOn.slice(), symOn: { ...symOn }
  };
}
function applySnapshot(sn) {
  for (const S of SLIDERS) { S.el.value = sn.sliders && sn.sliders[S.id] !== undefined ? sn.sliders[S.id] : S.def; }
  setStyle(sn.style || 'reise');
  look.flowerSetting = sn.flowers !== undefined ? sn.flowers : 1; setSeg('flowerToggle', look.flowerSetting);
  look.retroSetting = sn.retro !== undefined ? sn.retro : 1; setSeg('retroToggle', look.retroSetting);
  look.worldSetting = sn.worlds !== undefined ? sn.worlds : 1; setSeg('worldToggle', look.worldSetting);
  look.spagSetting = sn.spag !== undefined ? sn.spag : 1; setSeg('spagToggle', look.spagSetting);
  RT.tempo = sn.roadTempo || 1; setSeg('roadTempoToggle', RT.tempo);
  RT.evSetting = sn.roadEv !== undefined ? sn.roadEv : 1; setSeg('roadEvToggle', RT.evSetting);
  look.worldsOn = (sn.worldsOn && sn.worldsOn.some(Boolean)) ? sn.worldsOn.slice() : [true, true, true, true, true, true];
  const onlyRoad = !look.worldsOn.some((v, j) => v && j !== 3);              // alte Einstellung „nur Synthwave“ -> Roadtrip-Modus
  if (onlyRoad) look.worldsOn = [true, true, false, false, false, false];
  look.worldsOn[3] = false;
  applyAscii(sn.ascii); DANCE.applySet(sn.gif); SEA.applySet(sn.sea); SKI.applySet(sn.ski); filterSet(sn.filter || 0);
  setMode(sn.mode || (onlyRoad ? 'road' : 'kaleido'), !!sn.instant);
  look.flowersOn = sn.flowersOn ? sn.flowersOn.slice() : new Array(9).fill(true);
  for (const n of SYM_ALL) symOn[n] = sn.symOn ? !!sn.symOn[n] : true;
  if (!SYM_ALL.some(n => symOn[n])) for (const n of SYM_ALL) symOn[n] = true;
  for (const S of SLIDERS) showVal(S);
  refreshChecks();
  look.fastT = 5;                                       // neue Werte zügig sichtbar machen
  if (look.fl && !look.flowersOn[look.fl.type]) look.fl.dur = Math.min(look.fl.dur, look.fl.t + 2);
  if (look.chapDur > look.chapLen * 1.25) look.chapDur = look.chapLen;
}
let cfgPresetActive = '';
function applyAscii(a) {
  a = a || {};
  ASC.mode = a.mode !== undefined ? a.mode : 0; ASC.col = a.col !== undefined ? a.col : 0;
  ASC.dens = a.dens !== undefined ? a.dens : 2; ASC.rot = a.rot !== undefined ? a.rot : 1;
  if ((a.cs || 0) !== ASC.cs) ASC.setCharset(a.cs || 0);
  ascRefreshUI();
}
function saveSettings() {
  LS.set('kal.settings', JSON.stringify({ v: 26, xf: xfadeSec, preset: activePreset, cfgPreset: cfgPresetActive, ...snapshot() }));
}
// Fertige Presets: alles, was hier fehlt, steht auf Standard
const ALL6 = [true, true, true, true, true, true];
const CFG_PRESETS = [
  { id: 'chill', name: '🌿 Chill-Reise', tip: 'Tunnel & Fraktal, sanfte Pulse, lange Kapitel', s: { style: 'reise',
    sliders: { speed: 0.75, react: 0.3, glow: 0.5, warp: 0.3, geo: 0.2, wandel: 0.65, rot: 0.8, chap: 150 },
    worldsOn: [true, true, false, false, false, false], flowers: 1, retro: 1 } },
  { id: 'fraktal', name: '🌀 Fraktal-Traum', tip: 'Nur Fraktal, sehr langsam, viel Nachglühen', s: { style: 'reise',
    sliders: { speed: 0.6, react: 0.25, glow: 0.6, warp: 0.25, geo: 0.15, wandel: 0.55, rot: 0.7, chap: 180, sat: 1.05 },
    worldsOn: [false, true, false, false, false, false], flowers: 1, retro: 1 } },
  { id: 'tiefe', name: '🌌 Tiefenflug', tip: 'Tunnel, Fraktal, Höhle, Hyperraum', s: { style: 'reise',
    sliders: { speed: 0.9, react: 0.35, glow: 0.5, warp: 0.3, geo: 0.25, wandel: 0.7, rot: 0.8, chap: 120, sog: 1.1 },
    worldsOn: [true, true, false, false, true, true], flowers: 1, retro: 1 } },
  { id: 'v8', name: '🏛 Klassisch', tip: 'Wie die erste Version: nur Tunnel, organisch, keine Blüten', s: { style: 'reise',
    sliders: { speed: 0.85, react: 0.5, glow: 0.2, warp: 0.45, geo: 0, wandel: 1, rot: 1, chap: 120 },
    worldsOn: [true, false, false, false, false, false], flowers: 0, retro: 0 } },
  { id: 'synth', name: '🌴 Synthwave', tip: 'Nur der Synthwave-Roadtrip: Strand, Wüste, Stadt, Brücke und seltene Ereignisse', s: { style: 'reise',
    sliders: { speed: 0.85, react: 0.4, glow: 0.45, warp: 0.3, geo: 0.3, wandel: 0.8, chap: 110 },
    worldsOn: [true, true, false, false, false, false], flowers: 0, retro: 2, mode: 'road' } },
  { id: 'party', name: '⚡ Party', tip: 'Lebendig, alle Welten, kräftige Beats', s: { style: 'lebendig',
    sliders: { speed: 1.05, react: 0.9, glow: 0.35, warp: 0.5, geo: 0.5, wandel: 1.1, rot: 1.1, chap: 80, sog: 1.2 },
    worldsOn: ALL6, flowers: 2, retro: 1, worlds: 2 } },
];
function markCfgPreset(id) {
  cfgPresetActive = id || '';
  document.querySelectorAll('#cfgPresets .preset-btn').forEach(b => b.classList.toggle('active', b.dataset.id === cfgPresetActive));
}
function loadUserSlots() { try { return JSON.parse(LS.get('kal.userPresets') || '{}'); } catch (e) { return {}; } }
let userSlot = 1;
function refreshSlots() {
  const u = loadUserSlots();
  document.querySelectorAll('#userSlots button').forEach(b => {
    b.classList.toggle('filled', !!u[b.dataset.v]);
    b.classList.toggle('active', +b.dataset.v === userSlot);
  });
}
for (const S of SLIDERS) {
  S.el.addEventListener('input', () => showVal(S));
  S.el.addEventListener('change', saveSettings);
  const reset = () => { S.el.value = S.def; showVal(S); saveSettings(); };
  S.el.addEventListener('dblclick', (e) => { e.stopPropagation(); reset(); });
  S.val.addEventListener('dblclick', (e) => { e.stopPropagation(); reset(); });
  showVal(S);
}
resetBtn.addEventListener('click', () => {
  for (const S of SLIDERS) { S.el.value = S.def; showVal(S); }
  look.flowerSetting = 1; setSeg('flowerToggle', 1);
  look.retroSetting = 1; setSeg('retroToggle', 1);
  look.worldSetting = 1; setSeg('worldToggle', 1);
  look.spagSetting = 1; setSeg('spagToggle', 1);
  RT.tempo = 1; setSeg('roadTempoToggle', 1); RT.evSetting = 1; setSeg('roadEvToggle', 1);
  applyAscii(null); DANCE.applySet(null); SEA.applySet(null); SKI.applySet(null); filterSet(0); setMode('kaleido');
  setStyle('reise');
  look.worldsOn.fill(true); look.worldsOn[3] = false; look.flowersOn.fill(true); for (const n of SYM_ALL) symOn[n] = true;
  refreshChecks(); look.fastT = 5; markCfgPreset('');
  saveSettings();
});
(() => {
  const box = document.getElementById('cfgPresets');
  for (const P of CFG_PRESETS) {
    const b = document.createElement('button'); b.className = 'preset-btn'; b.dataset.id = P.id; b.textContent = P.name; b.title = P.tip;
    b.addEventListener('click', () => { applySnapshot(P.s); markCfgPreset(P.id); saveSettings(); notify('Preset: ' + P.name.replace(/^\S+\s/, ''), 2000); });
    box.appendChild(b);
  }
  document.querySelectorAll('#userSlots button').forEach(b => b.addEventListener('click', () => {
    userSlot = +b.dataset.v;
    const u = loadUserSlots();
    if (u[userSlot]) { applySnapshot(u[userSlot]); markCfgPreset(''); saveSettings(); notify('Eigenes Preset ' + userSlot + ' geladen', 2000); }
    else { u[userSlot] = snapshot(); LS.set('kal.userPresets', JSON.stringify(u)); notify('Aktuelle Einstellungen in Platz ' + userSlot + ' gespeichert', 2000); }
    refreshSlots();
  }));
  document.getElementById('slotSave').addEventListener('click', () => {
    const u = loadUserSlots(); u[userSlot] = snapshot(); LS.set('kal.userPresets', JSON.stringify(u));
    notify('Platz ' + userSlot + ' überschrieben', 2000); refreshSlots();
  });
  refreshSlots();
  // Jede eigene Änderung im Fenster hebt die Preset-Markierung auf
  settingsEl.addEventListener('input', (e) => { if (!e.target.closest('#userSlots')) markCfgPreset(''); });
  settingsEl.addEventListener('click', (e) => { if (e.target.closest('.seg-toggle') && !e.target.closest('#userSlots')) markCfgPreset(''); });
})();
document.querySelectorAll('#styleToggle button').forEach(b => b.addEventListener('click', () => { setStyle(b.dataset.v); saveSettings(); }));
document.querySelectorAll('#worldToggle button').forEach(b => b.addEventListener('click', () => { look.worldSetting = +b.dataset.v; setSeg('worldToggle', look.worldSetting); saveSettings(); }));
document.querySelectorAll('#flowerToggle button').forEach(b => b.addEventListener('click', () => { look.flowerSetting = +b.dataset.v; setSeg('flowerToggle', look.flowerSetting); saveSettings(); }));
document.querySelectorAll('#retroToggle button').forEach(b => b.addEventListener('click', () => { look.retroSetting = +b.dataset.v; setSeg('retroToggle', look.retroSetting); saveSettings(); }));
document.querySelectorAll('#roadTempoToggle button').forEach(b => b.addEventListener('click', () => { RT.tempo = +b.dataset.v; setSeg('roadTempoToggle', RT.tempo); saveSettings(); }));
document.querySelectorAll('#roadEvToggle button').forEach(b => b.addEventListener('click', () => { RT.evSetting = +b.dataset.v; setSeg('roadEvToggle', RT.evSetting); saveSettings(); }));
(() => {
  const ta = document.getElementById('ownAds');
  if (!RT.ownAds.length) { try { RT.ownAds = JSON.parse(LS.get('kal.ownAds') || '[]'); } catch (e) {} }
  ta.value = RT.ownAds.map(a => a[0] + (a[1] ? ' | ' + a[1] : '')).join('\n');
  document.getElementById('ownAdsApply').addEventListener('click', () => {
    RT.setOwnAds(ta.value);
    notify(RT.ownAds.length + ' eigene Werbetafeln gespeichert', 2000);
    if (RT.ok && appMode === 'road' && RT.ownAds.length) { const ad = RT.ownAds[RT.ownAds.length - 1]; RT.S.g = null; RT.startGround(11, true); RT.setRows([[13, ad[0]], [14, ad[1]]]); RT.S.adText = ad[0] + ' / ' + ad[1]; }
  });
})();
document.querySelectorAll('#spagToggle button').forEach(b => b.addEventListener('click', () => {
  look.spagSetting = +b.dataset.v; setSeg('spagToggle', look.spagSetting); saveSettings();
  if (look.spagSetting > 0 && !look.sp) look.spagWait = Math.min(look.spagWait, 20);       // bald zeigen, wie es aussieht
}));
document.getElementById('setBtn').addEventListener('click', () => toggleSettings());
document.getElementById('setBtn2').addEventListener('click', () => toggleSettings());
xfSlider.addEventListener('input', () => { setXf(+xfSlider.value); saveSettings(); });
presetBtns.forEach(b => b.addEventListener('click', () => setTimeout(saveSettings, 0)));
(() => {
  let st = null; try { st = JSON.parse(LS.get('kal.settings') || 'null'); } catch (e) {}
  if (st && st.v >= 16) {
    if (st.cfgPreset) setTimeout(() => markCfgPreset(st.cfgPreset), 0);
    for (const S of SLIDERS) if (st.sliders && st.sliders[S.id] !== undefined) S.el.value = st.sliders[S.id];
    if (st.style) setStyle(st.style);
    if (Array.isArray(st.worldsOn) && st.worldsOn.length === 6 && st.worldsOn.some(Boolean)) look.worldsOn = st.worldsOn.slice();
    if (Array.isArray(st.flowersOn) && st.flowersOn.length === 9) look.flowersOn = st.flowersOn.slice();
    if (st.symOn && SYM_ALL.some(n => st.symOn[n])) for (const n of SYM_ALL) symOn[n] = !!st.symOn[n];
  } else if (st) {                                     // ältere Version: nur Tempo & Sog übernehmen, Rest = neue entspannte Standards
    if (st.speed) speedSlider.value = st.speed;
    if (st.sog !== undefined) sogSlider.value = st.sog;
  }
  if (st) {
    if (st.xf !== undefined) setXf(st.xf);
    if (st.worlds !== undefined) { look.worldSetting = st.worlds; setSeg('worldToggle', st.worlds); }
    if (st.flowers !== undefined) { look.flowerSetting = st.flowers; setSeg('flowerToggle', st.flowers); }
    if (st.retro !== undefined) { look.retroSetting = st.retro; setSeg('retroToggle', st.retro); }
    if (st.spag !== undefined) { look.spagSetting = st.spag; setSeg('spagToggle', st.spag); }
    if (st.roadTempo) { RT.tempo = st.roadTempo; setSeg('roadTempoToggle', st.roadTempo); }
    if (st.roadEv !== undefined) { RT.evSetting = st.roadEv; setSeg('roadEvToggle', st.roadEv); }
    applyAscii(st.ascii); DANCE.applySet(st.gif); SEA.applySet(st.sea); SKI.applySet(st.ski); filterSet(st.filter || 0);
    const onlyRoad = !look.worldsOn.some((v, j) => v && j !== 3);             // Umzug alter Einstellungen
    if (onlyRoad) look.worldsOn = [true, true, false, false, false, false];
    look.worldsOn[3] = false;
    setMode(st.mode || (onlyRoad ? 'road' : 'kaleido'), true);
    if (st.preset && st.preset !== 'custom') document.querySelector(`.preset-btn[data-preset="${st.preset}"]`)?.click();
  }
  for (const S of SLIDERS) showVal(S);
  refreshChecks();
})();

const iconTex = buildIconAtlas();

// Manuelles Tap-Tempo
let tapTimes = [];
function handleTap() {
  const now = performance.now();
  if (tapTimes.length > 0 && now - tapTimes[tapTimes.length - 1] > 2000) tapTimes = [];
  tapTimes.push(now);
  if (tapTimes.length > 6) tapTimes.shift();
  if (tapTimes.length >= 2 && brain) {
    let sum = 0;
    for (let i = 1; i < tapTimes.length; i++) sum += (tapTimes[i] - tapTimes[i - 1]);
    const bpm = Math.max(65, Math.min(180, 60000 / (sum / (tapTimes.length - 1))));
    brain.tap(bpm, now);
    if (rec) rec.event('tap', +bpm.toFixed(2));
  }
}
tapBtn.addEventListener('click', handleTap);

// --- Scope (Analyse sichtbar machen) ---
function drawScope() {
  const c = scopeCtx, W = scopeCv.width, H = scopeCv.height;
  c.clearRect(0, 0, W, H);
  if (!brain) return;
  const B = brain, hist = B.hist, win = Math.min(B.HL - 40, Math.floor(6 * B.rate)), n = B.n;
  for (let i = 0; i < win; i++) {
    const h = n - win + 1 + i; if (h <= 0) continue;
    const idx = h % B.HL, x = (i / win) * W, m = hist.m[idx];
    if (m & 1) { c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x, 0, 1.5, H); }
    if (m & 2) { c.fillStyle = 'rgba(255,94,156,0.9)'; c.fillRect(x, 0, 3, H); }
    if (m & 4) { c.fillStyle = 'rgba(138,92,246,0.8)'; c.fillRect(x, 0, 2, H); }
    const k = hist.k[idx], s = hist.s[idx], hh = hist.h[idx];
    if (k > 0) { c.fillStyle = '#1DB954'; c.fillRect(x, H - k * H * 0.85, 2, k * H * 0.85); }
    if (s > 0) { c.fillStyle = '#00d4ff'; c.fillRect(x, H * 0.5 - s * H * 0.4, 2, s * H * 0.4); }
    if (hh > 0) { c.fillStyle = '#fff'; c.fillRect(x, 3, 2, 3 + hh * 5); }
  }
  c.strokeStyle = '#f59e0b'; c.lineWidth = 2; c.beginPath();
  for (let i = 0; i < win; i++) {
    const h = n - win + 1 + i; if (h <= 0) continue;
    const x = (i / win) * W, y = H - 4 - hist.t[h % B.HL] * (H - 10);
    i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
  }
  c.stroke();
}
