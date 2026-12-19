// Kaleidoskop – Grafik-Kern: Canvas, WebGL, Bedienung/Tasten, Geschmacks-Notizen, Nachbearbeitung (Bloom, Spuren)
// ============================================================================
// App
// ============================================================================
const canvas = document.getElementById('glcanvas');
const GL_OPTS = { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' };
const gl = canvas.getContext('webgl2', GL_OPTS) || canvas.getContext('webgl', GL_OPTS);
const IS_GL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
const ui = document.getElementById('ui');
const startBtn = document.getElementById('startBtn');
const tapBtn = document.getElementById('tapBtn');
const scopeBtn = document.getElementById('scopeBtn');
const recBtn = document.getElementById('recBtn');
const scopeCv = document.getElementById('scope');
const scopeCtx = scopeCv.getContext('2d');
const statsEl = document.getElementById('stats');
const bpmLabel = document.getElementById('bpmLabel');
const meterBadge = document.getElementById('meterBadge');
const keyBadge = document.getElementById('keyBadge');
const dotsContainer = document.getElementById('dotsContainer');
const kickPill = document.getElementById('kickPill');
const clapPill = document.getElementById('clapPill');
const stateLabel = document.getElementById('stateLabel');
const tensionBar = document.getElementById('tensionBar');
const confLabel = document.getElementById('confLabel');
const speedSlider = document.getElementById('speedSlider');
const reactSlider = document.getElementById('reactSlider');
const syncSlider = document.getElementById('syncSlider');
const syncRow = document.getElementById('syncRow');
const syncLabel = document.getElementById('syncLabel');
const lookaheadHint = document.getElementById('lookaheadHint');
const spBtn = document.getElementById('spBtn');
const spCover = document.getElementById('spCover');
const spTitle = document.getElementById('spTitle');
const spArtist = document.getElementById('spArtist');
const spSetup = document.getElementById('spSetup');
const spClientId = document.getElementById('spClientId');
const spHint = document.getElementById('spHint');
const sogSlider = document.getElementById('sogSlider');
const xfSlider = document.getElementById('xfSlider');
const xfLabel = document.getElementById('xfLabel');

const glowSlider = document.getElementById('glowSlider');
const melPill = document.getElementById('melPill');
const resetBtn = document.getElementById('resetBtn');

// --- FARBWELTEN & HARMONIC KEY SHIFTING ---
const presets = {
  cosmic: { c1: '#6b2cf5', c2: '#00d4ff', c3: '#ff5e9c' },
  sunset: { c1: '#ff512f', c2: '#f09819', c3: '#ffd200' },
  ocean:  { c1: '#0f9b8e', c2: '#1e3c72', c3: '#7ef9ff' },
  neon:   { c1: '#ff007f', c2: '#00f0ff', c3: '#a8ff00' }
};
const presetOrder = ['harmonic', 'cosmic', 'sunset', 'ocean', 'neon', 'cover'];

let activePreset = 'harmonic';
let targetCol1 = hexToRgb('#6b2cf5'), targetCol2 = hexToRgb('#00d4ff'), targetCol3 = hexToRgb('#ff5e9c');
let currCol1 = [...targetCol1], currCol2 = [...targetCol2], currCol3 = [...targetCol3];
let coverPalette = null;

const col1Input = document.getElementById('col1');
const col2Input = document.getElementById('col2');
const col3Input = document.getElementById('col3');
const presetBtns = document.querySelectorAll('.preset-btn');

function hexToRgb(hex) {
  const num = parseInt(hex.slice(1), 16);
  return [(num >> 16 & 255) / 255, (num >> 8 & 255) / 255, (num & 255) / 255];
}
function rgbToHex(rgb) {
  return '#' + rgb.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
}
function hslToRgb(h, s, l) { return palHsl(h, s, l); }
function applyColors(c1, c2, c3, presetName = 'custom') {
  activePreset = presetName;
  presetBtns.forEach(b => b.classList.toggle('active', b.dataset.preset === presetName));
  targetCol1 = c1; targetCol2 = c2; targetCol3 = c3;
  col1Input.value = rgbToHex(c1); col2Input.value = rgbToHex(c2); col3Input.value = rgbToHex(c3);
}
presetBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.preset;
    if (key === 'harmonic' || key === 'cover') {
      activePreset = key;
      presetBtns.forEach(b => b.classList.toggle('active', b === btn));
      if (key === 'cover') {
        if (coverPalette) applyColors(coverPalette.c1, coverPalette.c2, coverPalette.c3, 'cover');
        else if (!sp.connected) notify('Cover-Farben brauchen die Spotify-Verbindung – bis dahin bleiben die aktuellen Farben.');
      }
    } else if (presets[key]) {
      const p = presets[key];
      applyColors(hexToRgb(p.c1), hexToRgb(p.c2), hexToRgb(p.c3), key);
    }
  });
});
[col1Input, col2Input, col3Input].forEach((inp, idx) => {
  inp.addEventListener('input', () => {
    activePreset = 'custom';
    presetBtns.forEach(b => b.classList.remove('active'));
    if (idx === 0) targetCol1 = hexToRgb(inp.value);
    if (idx === 1) targetCol2 = hexToRgb(inp.value);
    if (idx === 2) targetCol3 = hexToRgb(inp.value);
  });
});

// --- AUTO-HIDE HUD, KIOSK & SHORTCUTS ---
let hideTimer, isConnected = false, isInteractingUI = false, isHoverPaused = false;
const settingsEl = document.getElementById('settings');
for (const el of [ui, settingsEl]) {
  el.addEventListener('mouseenter', () => { isInteractingUI = true; clearTimeout(hideTimer); });
  el.addEventListener('mouseleave', () => { isInteractingUI = false; scheduleHide(); });
}
function toggleSettings(force) {
  const open = force !== undefined ? force : !settingsEl.classList.contains('open');
  settingsEl.classList.toggle('open', open);
  if (open) showUI();
}
function scheduleHide() {
  clearTimeout(hideTimer);
  if (isConnected && !isInteractingUI && document.activeElement !== spClientId) {
    hideTimer = setTimeout(() => { ui.classList.add('hidden'); document.body.classList.add('hud-hidden'); document.body.style.cursor = 'none'; }, 4000);
  }
}
// Vollbild erkennen: Browser-Fullscreen ODER App-Fenster (Electron/Kiosk) in Bildschirmgröße
function isFull() {
  return !!document.fullscreenElement || (window.innerWidth >= screen.width - 1 && window.innerHeight >= screen.height - 1);
}
function applyKiosk() {
  const f = isFull();
  document.body.classList.toggle('kiosk', f);
  if (f) { clearTimeout(hideTimer); ui.classList.add('hidden'); }
  else showUI();
}
function showUI() {
  if (isFull()) return;                          // im Vollbild bleibt alles verborgen
  ui.classList.remove('hidden'); document.body.classList.remove('hud-hidden'); document.body.style.cursor = 'default'; scheduleHide();
}
// Meldungen nur im Fenster-Modus; im Vollbild erscheint nie etwas (Fehler gehen in die Konsole)
let notifyUntil = 0;
function notify(msg, ms = 6000) {
  console.warn(msg);
  if (isFull()) return;
  notifyUntil = performance.now() + ms;
  statsEl.textContent = msg; statsEl.style.color = '#fca5a5'; showUI();
}
window.addEventListener('mousemove', showUI);
window.addEventListener('dblclick', (e) => { if ((ui.contains(e.target) || settingsEl.contains(e.target)) && !isFull()) return; toggleFullscreen(); });
document.addEventListener('fullscreenchange', applyKiosk);
window.addEventListener('resize', applyKiosk);
applyKiosk();
function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen();
  else document.exitFullscreen();
}
let scopeOn = false;
function toggleScope() {
  scopeOn = !scopeOn;
  scopeCv.style.display = scopeOn ? 'block' : 'none';
  scopeBtn.classList.toggle('on', scopeOn);
}
scopeBtn.addEventListener('click', toggleScope);
// Slider geben den Fokus nach dem Loslassen ab, damit Tastenkürzel weiter funktionieren
document.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('change', () => r.blur()));
window.addEventListener('keydown', (e) => {
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && ae.type === 'text'))) return;
  const k = e.key.toLowerCase();
  if (k === 't') handleTap();
  if (k === 'f') toggleFullscreen();
  if (k === 'd') toggleScope();
  if (k === 'e') toggleSettings();
  if (k === 'n') onNewSong('manual');
  if (k === 'r') toggleRec();
  if (k === 'm') addMarker('miss');
  if (k === 'x') addMarker('false');
  if (k === 'l') tasteNote('gefällt');
  if (k === 'k') tasteNote('stört');
  if (k === 'o') nextMode();                                          // Modus wechseln: Kaleidoskop → Roadtrip → ASCII
  if (k === 'w' && appMode === 'kaleido') {                          // Test: nächste Welt, bleibt 90 s
    if (look.worldMix > 0) { look.world = look.worldNext; look.worldMix = 0; }
    let nw = (look.world + 1) % WORLD_NAMES.length;
    if (nw === 3) nw = 4;                                            // Welt 3 ist jetzt der Roadtrip-Modus
    look.manualT = look.t + 90; look.worldT = 0; look.startWorld(nw, 2.0);
    notify('Welt: ' + WORLD_NAMES[nw], 2000);
  }
  if (k === 'b') {
    if (appMode === 'road' && RT.ok) notify('Roadtrip: ' + RT.randomNow(), 1800);     // im Roadtrip: sofort etwas am Straßenrand
    else if (appMode === 'gif' && DANCE.ok) { DANCE.swapOne(); notify('Tänzerwechsel', 1400); }
    else if (appMode === 'sea' && SEA.ok) SEA.bolt();
    else if (appMode === 'ski' && SKI.ok) { SKI.fireworks(); notify('🎆 Feuerwerk', 1400); }
    else if (appMode === 'kaleido') { look.fl = null; look.flCool = 0; look.nn = null; if (look.maybeFlower('phrase', 10)) notify('Blüte: ' + FLOWER_NAMES[look.flowerType], 2000); }
  }
  if (k === ' ') { e.preventDefault(); isHoverPaused = !isHoverPaused;
    if (appMode === 'road') notify(isHoverPaused ? '⏸ Angehalten – Leertaste: weiterfahren' : '▶ Weiter geht’s', 1600);
    if (appMode === 'gif') notify(isHoverPaused ? '🧊 Freeze! – Leertaste: weitertanzen' : '💃 Weiter geht’s', 1600);
    if (appMode === 'sea') notify(isHoverPaused ? '❄ Zeit angehalten – Leertaste: weiter' : '▶ Weiter geht’s', 1600);
    if (appMode === 'ski') notify(isHoverPaused ? '⏸ Piste angehalten – Leertaste: weiter' : '▶ Weiter geht’s', 1600); }
  if (['1', '2', '3', '4', '5', '6'].includes(k)) {
    const target = presetOrder[parseInt(k) - 1];
    document.querySelector(`.preset-btn[data-preset="${target}"]`)?.click();
    showUI();
  }
});

// --- GESCHMACKS-NOTIZEN: L = gefällt, K = stört. So lernen wir gemeinsam, was dir gefällt. ---
function tasteLoad() { try { return JSON.parse(LS.get('kal.taste') || '[]'); } catch (e) { return []; } }
function tasteRefresh() { const el = document.getElementById('tasteInfo'); if (el) el.textContent = 'Geschmacks-Notizen: ' + tasteLoad().length; }
function tasteNote(kind) {
  const list = tasteLoad(), tr = (typeof sp !== 'undefined' && sp.track) || {};
  const W = look.worldMix > 0.5 ? look.worldNext : look.world;
  list.push({
    zeit: new Date().toISOString(), wertung: kind, version: appVersionLabel(APP_VERSION), modus: APP_MODE_NAMES[appMode],
    welt: WORLD_NAMES[W], uebergang: look.worldMix > 0 ? WORLD_NAMES[look.world] + ' → ' + WORLD_NAMES[look.worldNext] : '',
    stil: look.style, song: tr.name || '', kuenstler: tr.artists || '', jahr: tr.year || '',
    bpm: brain && brain.bpm ? Math.round(brain.bpm) : 0,
    bluete: look.flower > 0.05 ? FLOWER_NAMES[look.flowerType] : '', neon: +look.neon.toFixed(2),
    faeden: +look.spag.toFixed(2), verzerrung: +look.warp.toFixed(2), geometrie: +look.clarity.toFixed(2), achsen: segA,
    farben: activePreset, einstellungen: snapshot().sliders,
    roadtrip: appMode === 'road' && RT.ok ? RT.describe() : null,
    ascii: appMode === 'ascii' && ASC.ok ? ASC.describe() : null,
    gifParty: appMode === 'gif' && DANCE.ok ? DANCE.describe() : null,
    see: appMode === 'sea' && SEA.ok ? SEA.describe() : null,
    skipiste: appMode === 'ski' && SKI.ok ? SKI.describe() : null,
    leistung: PERF.describe(), filter: FILTER.mode ? 'CCTV' : '', aufloesung: Math.round(renderScale * 100) + '%'
  });
  LS.set('kal.taste', JSON.stringify(list.slice(-500)));
  tasteRefresh();
  notify((kind === 'gefällt' ? '♥ gemerkt: gefällt' : '✕ gemerkt: stört') + ' (' + WORLD_NAMES[W] + ')', 1800);
}
document.getElementById('tasteExport').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(tasteLoad(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'kaleidoskop-geschmack-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
tasteRefresh();

// --- BILDSCHIRM WACH HALTEN (Browser; in der Desktop-App zusätzlich powerSaveBlocker) ---
let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) { /* nicht erlaubt / nicht unterstützt */ }
}
document.addEventListener('visibilitychange', keepAwake);
window.addEventListener('pointerdown', keepAwake, { once: true });

// --- WEBGL SETUP ---
function createShader(type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
  return s;
}
function makeProgram(vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, createShader(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, createShader(gl.FRAGMENT_SHADER, fsSrc));
  gl.bindAttribLocation(p, 0, 'position');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
  return p;
}
const program = makeProgram(KALEIDO_VS, KALEIDO_FS);
gl.useProgram(program);
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

// --- POST-PROCESSING: Nachzieh-Spuren (Feedback), Bloom (2 Stufen), Farbsaum beim Drop ---
const VS_POST = `attribute vec2 position; varying vec2 v_uv;
void main() { v_uv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }`;
const PH = 'precision highp float; varying vec2 v_uv;\n';
const POST = {
  // Vorheriges Bild etwas zur Mitte gezoomt und mitgedreht -> Spuren strömen mit dem Tunnel nach außen
  feedback: makeProgram(VS_POST, PH + `uniform sampler2D p_scene, p_prev; uniform float p_decay, p_zoom, p_rot, p_aspect;
    void main() {
      vec3 s = texture2D(p_scene, v_uv).rgb;
      vec2 q = (v_uv - 0.5) * vec2(p_aspect, 1.0);
      float c = cos(p_rot), sn = sin(p_rot);
      q = vec2(c * q.x - sn * q.y, sn * q.x + c * q.y) * p_zoom;
      vec2 uv2 = q / vec2(p_aspect, 1.0) + 0.5;
      vec3 pr = texture2D(p_prev, uv2).rgb * p_decay;
      gl_FragColor = vec4(max(s, pr), 1.0);
    }`),
  bright: makeProgram(VS_POST, PH + `uniform sampler2D p_tex; uniform vec2 p_texel; uniform float p_thr;
    void main() {
      vec3 c = (texture2D(p_tex, v_uv + p_texel * vec2(-1.0, -1.0)).rgb + texture2D(p_tex, v_uv + p_texel * vec2(1.0, -1.0)).rgb
              + texture2D(p_tex, v_uv + p_texel * vec2(-1.0, 1.0)).rgb + texture2D(p_tex, v_uv + p_texel * vec2(1.0, 1.0)).rgb) * 0.25;
      float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * (max(l - p_thr, 0.0) / max(l, 0.0001)), 1.0);
    }`),
  blur: makeProgram(VS_POST, PH + `uniform sampler2D p_tex; uniform vec2 p_dir;
    void main() {
      vec3 c = texture2D(p_tex, v_uv).rgb * 0.2270270;
      c += (texture2D(p_tex, v_uv + p_dir * 1.3846154).rgb + texture2D(p_tex, v_uv - p_dir * 1.3846154).rgb) * 0.3162162;
      c += (texture2D(p_tex, v_uv + p_dir * 3.2307692).rgb + texture2D(p_tex, v_uv - p_dir * 3.2307692).rgb) * 0.0702703;
      gl_FragColor = vec4(c, 1.0);
    }`),
  final: makeProgram(VS_POST, PH + `uniform sampler2D p_img, p_b1, p_b2; uniform float p_bloom, p_ca, p_soft, p_bright, p_sat, p_cctv, p_time, p_crt, p_tv, p_lines, p_bit; uniform vec2 p_res; uniform vec3 p_bitDark, p_bitLight;
    float bay2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float bay8(vec2 a){ return bay2(0.25 * a) * 0.0625 + bay2(0.5 * a) * 0.25 + bay2(a); }
    float lumAt(vec2 q){ vec3 x = texture2D(p_img, q).rgb + texture2D(p_b1, q).rgb * p_bloom * 0.6; x = x / (1.0 + x); return dot(x, vec3(0.3, 0.55, 0.15)) * p_bright; }
    float hh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = v_uv;
      if (p_cctv > 0.5) {                                          // CCTV: Weitwinkel-Linse + ab und zu Bildstörung in einzelnen Zeilen
        vec2 cc = uv - 0.5; uv = 0.5 + cc * (1.0 + dot(cc, cc) * 0.22) * 0.93;
        float band = floor(uv.y * 90.0), gl0 = step(0.985, hh(vec2(band, floor(p_time * 7.0))));
        uv.x += gl0 * (hh(vec2(band, p_time)) - 0.5) * 0.02;
      }
      float tvY = 1.0, tvX = 1.0;
      if (p_crt > 0.5) {                                           // Röhre: stark gewölbte Scheibe
        vec2 cc = uv - 0.5; cc *= 1.0 + dot(cc, cc) * vec2(0.30, 0.42); uv = 0.5 + cc * 0.965;
        tvY = smoothstep(0.22, 1.0, p_tv); tvX = smoothstep(0.0, 0.25, p_tv);   // Ein/Aus: erst zur Linie, dann zum Punkt
        uv.y = 0.5 + (uv.y - 0.5) / max(tvY, 0.004); uv.x = 0.5 + (uv.x - 0.5) / max(tvX, 0.004);
      }
      vec2 d = uv - 0.5;
      vec3 c;
      if (p_ca > 0.00001) { c.r = texture2D(p_img, uv - d * p_ca).r; c.g = texture2D(p_img, uv).g; c.b = texture2D(p_img, uv + d * p_ca).b; }
      else c = texture2D(p_img, uv).rgb;
      c += (texture2D(p_b1, uv).rgb * 0.9 + texture2D(p_b2, uv).rgb * 1.2) * p_bloom;
      vec3 soft = mix(c, 0.8 + 0.2 * (1.0 - exp(-(c - 0.8) * 5.0)), step(0.8, c));   // helle Stellen weich abfangen
      c = mix(clamp(c, 0.0, 1.0), soft, p_soft);
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      c = max(mix(vec3(lum), c, p_sat), 0.0) * p_bright;                // Sättigung & Helligkeit (Einstellungen)
      if (p_cctv > 0.5) {
        vec3 px = vec3(1.0 / p_res, 0.0);                              // etwas weich, wie eine billige Kamera
        vec3 bl = (texture2D(p_img, uv + px.xz).rgb + texture2D(p_img, uv - px.xz).rgb + texture2D(p_img, uv + px.zy).rgb + texture2D(p_img, uv - px.zy).rgb) * 0.25;
        c = mix(c, max(mix(vec3(dot(bl, vec3(0.299, 0.587, 0.114))), bl, p_sat), 0.0) * p_bright, 0.45);
        float y = dot(c, vec3(0.299, 0.587, 0.114));
        y = pow(clamp(y * 1.15, 0.0, 1.0), 0.85);                        // flach und leicht überstrahlt
        c = mix(vec3(y) * vec3(0.86, 1.0, 0.9), c, 0.14);              // fast schwarzweiß, grünlicher Stich, ein Hauch Farbe bleibt
        c *= 0.86 + 0.14 * step(0.5, fract(gl_FragCoord.y * 0.5));       // Zeilen
        c += (hh(gl_FragCoord.xy + fract(p_time) * 100.0) - 0.5) * 0.11; // Rauschen
        c *= 1.0 + 0.06 * exp(-pow(fract(uv.y - p_time * 0.06) - 0.5, 2.0) * 60.0);   // langsam wandernder heller Balken
        vec2 vg = uv - 0.5; c *= 1.0 - 1.1 * dot(vg, vg);               // starke Vignette
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) c = vec3(0.0);
      }
      if (p_crt > 0.5) {
        c += min(texture2D(p_b1, uv).rgb, vec3(1.5)) * 0.3 * p_bright;                // Leuchtschicht strahlt über (Halation)
        float sh = 0.8 / p_res.x;                                       // Strahlen nicht ganz deckungsgleich
        float r0 = texture2D(p_img, uv).r, b0 = texture2D(p_img, uv).b;
        c.r += clamp(texture2D(p_img, uv + vec2(sh, 0.0)).r - r0, -0.25, 0.25) * 0.5 * p_bright;   // nur die Verschiebung, nicht die Helligkeit
        c.b += clamp(texture2D(p_img, uv - vec2(sh, 0.0)).b - b0, -0.25, 0.25) * 0.5 * p_bright;
        c = max(c, 0.0);
        float lum = clamp(dot(c, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
        float f = fract(uv.y * p_lines) - 0.5, w = mix(0.17, 0.36, lum);   // Zeilen: helle Zeilen werden dicker
        c *= exp(-f * f / (2.0 * w * w)) * 1.95;
        float pxl = p_res.y / p_lines;                                  // Lochmaske nur, wenn genug Pixel da sind (sonst Moiré)
        if (pxl >= 3.0) { float ph = fract(uv.x * p_res.x / pxl) * 3.0; vec3 msk = vec3(step(ph, 1.0), step(1.0, ph) * step(ph, 2.0), step(2.0, ph)); c *= mix(vec3(0.78), vec3(1.2), msk); }
        c *= 0.985 + 0.015 * sin(p_time * 113.0);                       // leichtes Flimmern
        c *= 1.0 + 0.035 * exp(-pow(fract(uv.y + p_time * 0.11) - 0.5, 2.0) * 90.0);   // Bildwechsel-Balken
        c *= vec3(1.02, 1.0, 0.96);                                     // warmer Phosphor
        if (tvY < 0.999) c = c * (1.0 + (1.0 - tvY) * 2.2) + (1.0 - tvY) * 0.15 * step(tvX, 0.999);   // beim Ein-/Ausschalten heller Strich
        vec2 q = abs(uv - 0.5) - 0.5 + 0.035; float corner = length(max(q, 0.0)) - 0.035;   // runde Ecken
        c *= smoothstep(0.004, -0.004, corner);
        vec2 vg = uv - 0.5; c *= 1.0 - 0.75 * dot(vg, vg);
        c += vec3(0.035) * smoothstep(0.45, 0.0, length(v_uv - vec2(0.27, 0.78))) * step(corner, 0.0);   // Spiegelung auf der Scheibe
      }
      if (p_bit > 0.5) {                                           // 1-Bit: zwei Farben, Raster-Schattierung, Umrisse (Hommage an den Obra-Dinn-Look)
        float rowsV = min(p_res.y, 360.0); vec2 vres = vec2(floor(rowsV * p_res.x / p_res.y), rowsV);
        vec2 cell = floor(v_uv * vres), cuv = (cell + 0.5) / vres, d1 = 1.0 / vres;
        float l0 = lumAt(cuv), lx = lumAt(cuv + vec2(d1.x, 0.0)), ly = lumAt(cuv + vec2(0.0, d1.y)), lx2 = lumAt(cuv - vec2(d1.x, 0.0)), ly2 = lumAt(cuv - vec2(0.0, d1.y));
        float edge = step(0.16, max(abs(lx - lx2), abs(ly - ly2)) - 0.04 * l0);
        float on = step(bay8(cell), pow(l0, 0.8) * 1.35 - 0.04) * (1.0 - edge);
        c = mix(p_bitDark, p_bitLight, on);
      }
      float dn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(c + (dn - 0.5) / 255.0, 1.0);    // Dithering gegen Banding auf dem 4K-TV
    }`),
};
const PU = {};
for (const [k, prog] of Object.entries(POST)) {
  PU[k] = {};
  for (const n of ['p_scene', 'p_prev', 'p_decay', 'p_zoom', 'p_rot', 'p_aspect', 'p_tex', 'p_texel', 'p_thr', 'p_dir', 'p_img', 'p_b1', 'p_b2', 'p_bloom', 'p_ca', 'p_soft', 'p_bright', 'p_sat', 'p_cctv', 'p_time', 'p_res', 'p_crt', 'p_tv', 'p_lines', 'p_bit', 'p_bitDark', 'p_bitLight'])
    PU[k][n] = gl.getUniformLocation(prog, n);
}
// Render-Ziele: HDR (16 Bit Fließkomma), wenn die Grafikkarte es kann, sonst 8 Bit
let TEXFMT = { internal: gl.RGBA, format: gl.RGBA, type: gl.UNSIGNED_BYTE, hdr: false };
if (IS_GL2 && gl.getExtension('EXT_color_buffer_float')) TEXFMT = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, hdr: true };
else if (!IS_GL2) {
  const hf = gl.getExtension('OES_texture_half_float'), cb = gl.getExtension('EXT_color_buffer_half_float'), lin = gl.getExtension('OES_texture_half_float_linear');
  if (hf && cb && lin) TEXFMT = { internal: gl.RGBA, format: gl.RGBA, type: hf.HALF_FLOAT_OES, hdr: true };
}
function makeTarget(w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, TEXFMT.internal, w, h, 0, TEXFMT.format, TEXFMT.type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fb, w, h, ok };
}
const post = { w: 0, h: 0, cur: 0, lastTravel: null, lastRot: null, list: [] };
function ensureTargets(w, h) {
  if (post.w === w && post.h === h) return;
  for (const t of post.list) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
  const mk = (a, b) => { const t = makeTarget(a, b); post.list.push(t); return t; };
  post.list = [];
  post.scene = mk(w, h);
  if (!post.scene.ok && TEXFMT.hdr) {                               // HDR nicht renderbar -> 8 Bit
    TEXFMT = { internal: gl.RGBA, format: gl.RGBA, type: gl.UNSIGNED_BYTE, hdr: false };
    post.w = 0; ensureTargets(w, h); return;
  }
  post.fb = [mk(w, h), mk(w, h)];
  const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2), ew = Math.max(1, w >> 3), eh = Math.max(1, h >> 3);
  post.q1 = [mk(qw, qh), mk(qw, qh)]; post.q2 = [mk(ew, eh), mk(ew, eh)];
  post.w = w; post.h = h;
}
function bindTex(unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); }
function drawTo(t) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
  gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}
function runPost(frame, dt) {
  const g = frame.glow, cur = post.fb[post.cur], prev = post.fb[1 - post.cur];
  const dTr = post.lastTravel === null ? 0 : Math.max(0, Math.min(0.05, frame.travel - post.lastTravel));
  const dRot = post.lastRot === null ? 0 : Math.max(-0.05, Math.min(0.05, frame.rotation - post.lastRot));
  post.lastTravel = frame.travel; post.lastRot = frame.rotation;
  // 1) Nachzieh-Spuren
  let P = POST.feedback, U2 = PU.feedback;
  gl.useProgram(P);
  bindTex(0, post.scene.tex, U2.p_scene); bindTex(1, prev.tex, U2.p_prev);
  const decay = g <= 0.001 ? 0 : Math.pow(0.55 + 0.37 * g, dt * 60) * (1 - 0.85 * (frame.w3 || 0));
  gl.uniform1f(U2.p_decay, decay);
  gl.uniform1f(U2.p_zoom, 1 - Math.min(0.02, 0.8 * dTr) - 0.0012 * g);
  gl.uniform1f(U2.p_rot, dRot * (1 - (frame.w3 || 0)));
  gl.uniform1f(U2.p_aspect, canvas.width / canvas.height);
  drawTo(cur);
  // 2) Bloom in zwei Stufen (1/4 und 1/8 Auflösung)
  const bloom = g * 0.6;
  if (bloom > 0.002) {
    gl.useProgram(POST.bright);
    bindTex(0, cur.tex, PU.bright.p_tex); gl.uniform2f(PU.bright.p_texel, 1 / cur.w, 1 / cur.h); gl.uniform1f(PU.bright.p_thr, 0.5);
    drawTo(post.q1[0]);
    gl.useProgram(POST.blur);
    bindTex(0, post.q1[0].tex, PU.blur.p_tex); gl.uniform2f(PU.blur.p_dir, 1 / post.q1[0].w, 0); drawTo(post.q1[1]);
    bindTex(0, post.q1[1].tex, PU.blur.p_tex); gl.uniform2f(PU.blur.p_dir, 0, 1 / post.q1[0].h); drawTo(post.q1[0]);
    if (PERF.cur().bloom2) {                                     // Light: nur eine Glow-Stufe
      gl.useProgram(POST.bright);
      bindTex(0, post.q1[0].tex, PU.bright.p_tex); gl.uniform2f(PU.bright.p_texel, 1 / post.q1[0].w, 1 / post.q1[0].h); gl.uniform1f(PU.bright.p_thr, 0.0);
      drawTo(post.q2[0]);
      gl.useProgram(POST.blur);
      bindTex(0, post.q2[0].tex, PU.blur.p_tex); gl.uniform2f(PU.blur.p_dir, 1 / post.q2[0].w, 0); drawTo(post.q2[1]);
      bindTex(0, post.q2[1].tex, PU.blur.p_tex); gl.uniform2f(PU.blur.p_dir, 0, 1 / post.q2[0].h); drawTo(post.q2[0]);
    }
  }
  const b2 = PERF.cur().bloom2;
  // 3) Ausgabe: Bloom dazu, Farbsaum beim Drop, weiches Abfangen, Dithering
  gl.useProgram(POST.final);
  bindTex(0, cur.tex, PU.final.p_img); bindTex(1, post.q1[0].tex, PU.final.p_b1); bindTex(2, (b2 ? post.q2[0] : post.q1[0]).tex, PU.final.p_b2);
  gl.uniform1f(PU.final.p_bloom, bloom > 0.002 ? bloom * (b2 ? 1 : 0.6) : 0);
  gl.uniform1f(PU.final.p_cctv, FILTER.mode === 1 ? 1 : 0);
  gl.uniform1f(PU.final.p_crt, FILTER.mode === 2 ? 1 : 0);
  gl.uniform1f(PU.final.p_bit, FILTER.mode === 3 ? 1 : 0);
  gl.uniform3fv(PU.final.p_bitDark, FILTER_BIT[0]); gl.uniform3fv(PU.final.p_bitLight, FILTER_BIT[1]);
  gl.uniform1f(PU.final.p_tv, Math.min(typeof modeFade === 'number' ? modeFade : 1, FILTER.tvOn()));
  gl.uniform1f(PU.final.p_lines, Math.max(150, Math.min(300, canvas.height / 3))); gl.uniform1f(PU.final.p_time, performance.now() / 1000 % 1000);
  gl.uniform2f(PU.final.p_res, canvas.width, canvas.height);
  gl.uniform1f(PU.final.p_ca, frame.reise ? 0 : frame.drop * 0.012 * Math.min(1, g * 3));   // Reise: kein Farbsaum
  gl.uniform1f(PU.final.p_soft, Math.min(1, g * 3));
  gl.uniform1f(PU.final.p_bright, frame.bright);
  gl.uniform1f(PU.final.p_sat, frame.sat);
  drawTo(null);
  post.cur = 1 - post.cur;
}

// Uniform-Adressen des Kaleidoskop-Shaders
const U = {};
['q','resolution','travel','rotation','kick','clap','bass','mid','high','energy','journey','formScale','archMix',
 'segA','segB','segBlend','drop','tension','warp','clarity','spag','beat','asym','poly','ring',
 'sog','flower','flowerType','flowerMode','flowerProg','flowerJag','retro','worldA','worldB','worldMix','worldSoft','melody','mel','neon','neonProg','neonMode','neonA','neonB','icons','col1','col2','col3'].forEach(n => U[n] = gl.getUniformLocation(program, 'u_' + n));

// Adaptive Auflösung: nur absenken, wenn die GPU den Shader nicht mehr in Echtzeit schafft
let renderScale = 1.0, dtAvg = 1 / 60, slowTime = 0;
