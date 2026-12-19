// Kaleidoscope – app version. Single source of truth: the release tag (vX.Y.Z), package.json and the
// auto-updater all compare against this. Bump it with:  npm run bump -- 26.1.0
const APP_VERSION = '26.2.0';
function appVersionLabel(v) { const p = String(v).split('.'); return 'v' + (p[2] && p[2] !== '0' ? p.join('.') : p[1] && p[1] !== '0' ? p[0] + '.' + p[1] : p[0]); }
document.addEventListener('DOMContentLoaded', () => { const el = document.getElementById('ver'); if (el) el.textContent = appVersionLabel(APP_VERSION); });

// Updates (nur in der Desktop-App): Bereich in den Einstellungen – automatisch an/aus, „Jetzt prüfen“
document.addEventListener('DOMContentLoaded', async () => {
  const up = window.kaleido && window.kaleido.update;
  const anchor = document.getElementById('perfNote');
  if (!up || !anchor) return;
  const box = document.createElement('div');
  box.innerHTML = '<div class="section-label">Updates</div>' +
    '<div class="lookahead-row"><span>Automatisch</span><div class="seg-toggle" id="updAuto"><button data-v="1">An</button><button data-v="0">Aus</button></div></div>' +
    '<div style="display:flex;gap:6px;align-items:center;margin-top:4px"><button class="icon-btn" id="updCheck" style="padding:4px 10px">↻ Jetzt prüfen</button><span class="set-note" id="updNote" style="margin:0"></span></div>';
  anchor.after(box);
  const note = (t) => { document.getElementById('updNote').textContent = t; };
  const show = (i) => {
    document.querySelectorAll('#updAuto button').forEach(b => b.classList.toggle('active', (b.dataset.v === '1') === i.auto));
    note(i.repo ? `${appVersionLabel(i.version)} · Quelle: ${i.repo}` : `${appVersionLabel(i.version)} · keine Update-Quelle`);
  };
  try { show(await up.info()); } catch (e) {}
  document.querySelectorAll('#updAuto button').forEach(b => b.addEventListener('click', async () => show(await up.setAuto(b.dataset.v === '1'))));
  document.getElementById('updCheck').addEventListener('click', async () => {
    note('prüfe …');
    try { const r = await up.check(); note(r.message || r.status); } catch (e) { note('Fehler: ' + (e && e.message || e)); }
  });
});
