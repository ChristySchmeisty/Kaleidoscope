// Kaleidoskop – Leistung: Voll / Mittel / Light (+ Auto) und Bild-Filter (CCTV, Röhre, 1-Bit).
// Die Stufe wird pro Rechner gemerkt (erkannt an der Grafikkarte). So können die übrigen Einstellungen im portablen
// Ordner mitwandern, und trotzdem läuft der starke PC voll und der Laptop light.
const PERF_LEVELS = {
  //          Detail  Auflösung min/max   fps-Deckel  2. Glow  GIF: Tänzer, Größe, Chaos   ASCII max. Dichte
  voll:   { name: 'Voll',   q: 1.0,  sMin: 0.75, sMax: 1.0,  cap: 0,  bloom2: true,  gifMax: 5, gifDim: 512, chaosMax: 40, asciiMax: 3 },
  mittel: { name: 'Mittel', q: 0.78, sMin: 0.5,  sMax: 0.85, cap: 0,  bloom2: true,  gifMax: 5, gifDim: 384, chaosMax: 24, asciiMax: 2 },
  light:  { name: 'Light',  q: 0.55, sMin: 0.3,  sMax: 0.62, cap: 30, bloom2: false, gifMax: 3, gifDim: 256, chaosMax: 15, asciiMax: 1 },
};
const PERF = {
  ready: false, choice: 'auto', level: 'voll', gpu: '', key: 'kal.perf', lastDown: 0,
  cur() { return PERF_LEVELS[this.level]; },
  detect() {
    this.ready = true;
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    } catch (e) { this.gpu = ''; }
    let h = 0; for (const c of this.gpu) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    this.key = 'kal.perf.' + h.toString(36);
    try { this.choice = LS.get(this.key) || 'auto'; } catch (e) { this.choice = 'auto'; }
    this.apply(true);
  },
  autoLevel() {
    const g = this.gpu;
    if (/SwiftShader|llvmpipe|Microsoft Basic|VideoCore|V3D|Mali|Adreno|PowerVR/i.test(g)) return 'light';
    if (/Intel/i.test(g)) return /Arc\b/i.test(g) ? 'mittel' : /Iris\s*Xe/i.test(g) ? 'mittel' : 'light';   // Intel HD/UHD = light
    if (/Radeon\(TM\) (Vega|Graphics)|Radeon Graphics|Vega \d+ Graphics|Radeon \d{3}M/i.test(g)) return 'mittel';   // AMD-Onboard
    return 'voll';
  },
  set(choice) { this.choice = choice; try { LS.set(this.key, choice); } catch (e) {} this.apply(); },
  apply(first) {
    this.level = this.choice === 'auto' ? this.autoLevel() : this.choice;
    const P = this.cur();
    renderScale = first ? P.sMax : Math.min(P.sMax, Math.max(this.scaleMin(), renderScale));
    dtAvg = P.cap ? 1 / P.cap : 1 / 60; slowTime = 0;
    perfRefreshUI();
  },
  scaleMin() { return this.cur().sMin * (FILTER.mode ? 0.8 : 1); },   // mit Filter darf es noch weicher werden
  describe() { return `${PERF_LEVELS[this.level].name}${this.choice === 'auto' ? ' (Auto)' : ''}`; },
};

// ---------- Bild-Filter ----------
// CCTV: Überwachungskamera-Look. Schwarzweiß mit leichtem Farbrest, Zeilen, Rauschen, Linse, Einblendung mit Uhrzeit.
// Versteckt nebenbei eine niedrige Auflösung – ideal für Light.
// Röhre: gewölbte Scheibe, Zeilen, Lochmaske, Überstrahlen. Moduswechsel = Fernseher aus und wieder an, oben rechts der Kanal.
const FILTER = { mode: 0, onT: 0, tvOn() { return this.mode === 2 ? Math.min(1, (performance.now() - this.onT) / 900) : 1; } };
const CCTV_CAMS = { kaleido: 'CAM 01 · LOBBY', road: 'CAM 02 · HIGHWAY', ascii: 'CAM 03 · SERVERRAUM', gif: 'CAM 04 · TANZFLÄCHE', sea: 'CAM 05 · AUSGUCK', ski: 'CAM 06 · GIPFEL' };
const FILTER_BIT = [[0.17, 0.13, 0.09], [0.94, 0.89, 0.78]];           // 1-Bit-Filter: dunkles Braun auf Papier
function filterSet(m) {
  if (m === 2 && FILTER.mode !== 2) { FILTER.onT = performance.now(); crtChannel(true); }   // Röhre schaltet sich ein
  FILTER.mode = m; perfRefreshUI(); cctvOsd(); if (PERF.ready) PERF.apply();
}
const CRT_CH = { kaleido: ['01', 'KALEIDOSKOP'], road: ['02', 'ROADTRIP'], ascii: ['03', 'ASCII'], gif: ['04', 'GIF-PARTY'], sea: ['05', 'SEE'], ski: ['06', 'PISTE'] };
let crtLastMode = null, crtHideT = 0;
function crtChannel(force) {
  let el = document.getElementById('crtOsd');
  if (!el) {
    el = document.createElement('div'); el.id = 'crtOsd';
    el.style.cssText = 'position:fixed;right:9vw;top:9vh;pointer-events:none;z-index:4;text-align:right;font:700 clamp(18px,4.4vh,64px)/1.1 "Consolas","Courier New",monospace;color:#8dff8d;text-shadow:0 0 6px #3f3,0 0 2px #000;letter-spacing:0.08em;transition:opacity .4s;opacity:0';
    document.body.appendChild(el);
  }
  const m = typeof appMode !== 'undefined' ? (modeNext || appMode) : 'kaleido', ch = CRT_CH[m] || CRT_CH.kaleido;
  el.innerHTML = `CH ${ch[0]}<div style="font-size:0.5em">${ch[1]}</div>`;
  el.style.opacity = FILTER.mode === 2 || force ? '1' : '0';
  crtHideT = performance.now() + 3200;
}
function cctvOsd() {
  let el = document.getElementById('cctvOsd');
  if (!el) {
    el = document.createElement('div'); el.id = 'cctvOsd';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;font:600 clamp(12px,2.2vh,30px)/1.3 "Consolas","Courier New",monospace;color:#f2f2f2;text-shadow:0 0 3px #000,0 0 1px #000;letter-spacing:0.06em;';
    el.innerHTML = '<div style="position:absolute;left:3.2vw;top:3.4vh" id="cctvCam"></div><div style="position:absolute;right:3.2vw;top:3.4vh"><span id="cctvRec" style="color:#ff3b3b">●</span> REC</div>' +
      '<div style="position:absolute;left:3.2vw;bottom:3.4vh" id="cctvInfo"></div><div style="position:absolute;right:3.2vw;bottom:3.4vh" id="cctvTime"></div>';
    document.body.appendChild(el);
  }
  el.style.display = FILTER.mode === 1 ? '' : 'none';
}
setInterval(() => {
  const m = typeof appMode !== 'undefined' ? (modeNext || appMode) : 'kaleido';
  if (FILTER.mode === 2 && m !== crtLastMode && crtLastMode !== null) crtChannel();          // Kanal wechseln wie am alten Fernseher
  crtLastMode = m;
  const co = document.getElementById('crtOsd'); if (co && (performance.now() > crtHideT || FILTER.mode !== 2)) co.style.opacity = '0';
  if (FILTER.mode !== 1) return;
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const t = document.getElementById('cctvTime'); if (t) t.textContent = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}  ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  const c = document.getElementById('cctvCam'); if (c) c.textContent = CCTV_CAMS[typeof appMode !== 'undefined' ? appMode : 'kaleido'] || 'CAM 01';
  const r = document.getElementById('cctvRec'); if (r) r.style.visibility = d.getSeconds() % 2 ? 'hidden' : 'visible';
  const i = document.getElementById('cctvInfo'); if (i) i.textContent = (typeof sp !== 'undefined' && sp.track && sp.track.name) ? '♪ ' + String(sp.track.name).toUpperCase().slice(0, 34) : '';
}, 250);

function perfRefreshUI() {
  document.querySelectorAll('#perfToggle button').forEach(b => b.classList.toggle('active', b.dataset.v === PERF.choice));
  document.querySelectorAll('#filterToggle button').forEach(b => b.classList.toggle('active', +b.dataset.v === FILTER.mode));
  const n = document.getElementById('perfNote');
  if (n && PERF.ready) n.textContent = `Läuft gerade: ${PERF.describe()}${PERF.gpu ? ' · ' + PERF.gpu.replace(/ANGLE \(|\)$|Direct3D11.*|vs_\d_\d.*|, /g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : ''}`;
}
document.addEventListener('DOMContentLoaded', () => {
  const ft = document.getElementById('filterToggle');                 // Knopf „Röhre“ ergänzen (ohne HTML-Änderung)
  if (ft && !ft.querySelector('[data-v="2"]')) { const b = document.createElement('button'); b.dataset.v = '2'; b.textContent = '📺 Röhre'; ft.appendChild(b); }
  if (ft && !ft.querySelector('[data-v="3"]')) { const b = document.createElement('button'); b.dataset.v = '3'; b.textContent = '◐ 1-Bit'; ft.appendChild(b); }
  document.querySelectorAll('#perfToggle button').forEach(b => b.addEventListener('click', () => { PERF.set(b.dataset.v); notify('Leistung: ' + PERF.describe(), 1500); }));
  document.querySelectorAll('#filterToggle button').forEach(b => b.addEventListener('click', () => { filterSet(+b.dataset.v); if (typeof saveSettings === 'function') saveSettings(); }));
});
