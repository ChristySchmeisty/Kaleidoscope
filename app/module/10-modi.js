// Kaleidoskop – Modi: Kaleidoskop, Synthwave-Roadtrip, ASCII-Cover, GIF-Party, Stürmische See, Skipiste. Umschalten mit Taste O oder oben in den Einstellungen.
// Kein automatischer Wechsel. Roadtrip und ASCII brauchen WebGL2 (fast jeder Rechner); ohne bleibt das Kaleidoskop.
const APP_MODES = ['kaleido', 'road', 'ascii', 'gif', 'sea', 'ski'];
const APP_MODE_NAMES = { kaleido: 'Kaleidoskop', road: 'Synthwave-Roadtrip', ascii: 'ASCII-Cover', gif: 'GIF-Party', sea: 'Stürmische See', ski: 'Skipiste' };
let appMode = 'kaleido', modeNext = null, modeFade = 1;
function modeAvailable(m) { return m === 'kaleido' || !!IS_GL2; }
function modeReady(m) {                                      // Shader erst beim ersten Gebrauch bauen (schnellerer Start)
  if (m === 'road') { if (!RT.ok) RT.init(); return RT.ok; }
  if (m === 'ascii') { if (!ASC.ok) ASC.init(); return ASC.ok; }
  if (m === 'gif') { if (!DANCE.ok) DANCE.init(); return DANCE.ok; }
  if (m === 'sea') { if (!SEA.ok) SEA.init(); return SEA.ok; }
  if (m === 'ski') { if (!SKI.ok) SKI.init(); return SKI.ok; }
  return true;
}
function applyModeUI(m) {
  document.querySelectorAll('#settings [data-mode]').forEach(el => { el.style.display = el.dataset.mode.split(' ').includes(m) ? '' : 'none'; });
  document.querySelectorAll('#modeToggle button').forEach(b => {
    b.classList.toggle('active', b.dataset.v === m);
    b.disabled = !modeAvailable(b.dataset.v);
  });
  const ge = document.getElementById('gifEmpty');
  if (ge) ge.style.display = (m === 'gif' && window.DANCE && DANCE.ok && !DANCE.lib.length) ? '' : 'none';
}
function setMode(m, instant) {
  if (!APP_MODES.includes(m) || !modeAvailable(m) || !modeReady(m)) m = 'kaleido';
  applyModeUI(m);
  if (m === (modeNext || appMode)) return;
  if (instant) { appMode = m; modeNext = null; modeFade = 1; return; }
  modeNext = m;                                              // kurz abblenden, umschalten, wieder aufblenden
}
function nextMode() {
  const avail = APP_MODES.filter(modeAvailable);
  const cur = modeNext || appMode;
  const m = avail[(avail.indexOf(cur) + 1) % avail.length];
  setMode(m); notify('Modus: ' + APP_MODE_NAMES[m], 1800);
  if (typeof saveSettings === 'function') saveSettings();
}
function stepModeFade(dt) {
  if (modeNext) { modeFade -= dt / 0.45; if (modeFade <= 0) { appMode = modeNext; modeNext = null; modeFade = 0; } }
  else if (modeFade < 1) modeFade = Math.min(1, modeFade + dt / 0.7);
}
document.querySelectorAll('#modeToggle button').forEach(b => b.addEventListener('click', () => { setMode(b.dataset.v); saveSettings(); }));

// ASCII-Einstellungen
function ascSetSeg(id, v) { document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('active', String(b.dataset.v) === String(v))); }
function ascRefreshUI() { ascSetSeg('ascModeToggle', ASC.mode); ascSetSeg('ascCsToggle', ASC.cs); ascSetSeg('ascColToggle', ASC.col); ascSetSeg('ascDensToggle', ASC.dens); ascSetSeg('ascRotToggle', ASC.rot); }
[['ascModeToggle', (v) => { ASC.mode = v; }], ['ascCsToggle', (v) => ASC.setCharset(v)], ['ascColToggle', (v) => { ASC.col = v; }],
 ['ascDensToggle', (v) => { ASC.dens = v; }], ['ascRotToggle', (v) => { ASC.rot = v; }]].forEach(([id, fn]) =>
  document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { fn(+b.dataset.v); ascRefreshUI(); saveSettings(); })));
ascRefreshUI();
applyModeUI('kaleido');
