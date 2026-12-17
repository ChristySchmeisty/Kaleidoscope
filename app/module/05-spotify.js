// Kaleidoskop – Spotify-Anbindung (PKCE), „gerade läuft“
// ============================================================================
// Spotify-Client (Authorization Code mit PKCE, kein Client-Secret nötig)
// Liest nur "gerade läuft": Titel, Cover, Fortschritt, Play/Pause.
// ============================================================================
const SP_SCOPES = 'user-read-currently-playing user-read-playback-state';
const SP_ELECTRON_REDIRECT = 'http://127.0.0.1:8888/callback';
const IS_ELECTRON = !!(window.kaleido && window.kaleido.isElectron);
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
};
function randStr(n) {
  const a = new Uint8Array(n); crypto.getRandomValues(a);
  const cs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(a, x => cs[x % cs.length]).join('');
}
async function sha256b64url(s) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

class SpotifyClient {
  constructor() {
    this.clientId = LS.get('kal.sp.clientId') || '';
    try { this.tok = JSON.parse(LS.get('kal.sp.token') || 'null'); } catch (e) { this.tok = null; }
    this.track = null; this.isPlaying = null; this.status = 'aus';
    this.onTrack = () => {}; this.onPlayState = () => {}; this.onStatus = () => {};
    this.timer = null; this.backoffUntil = 0; this.lastPollOk = 0;
  }
  get connected() { return !!(this.tok && this.tok.refresh); }
  get healthy() { return this.connected && Date.now() - this.lastPollOk < 15000; }
  redirectUri() {
    if (IS_ELECTRON) return SP_ELECTRON_REDIRECT;
    if (location.protocol === 'http:' || location.protocol === 'https:') return location.origin + location.pathname;
    return null;
  }
  setClientId(id) { this.clientId = id.trim(); LS.set('kal.sp.clientId', this.clientId || null); }
  setStatus(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  setPlaying(p) { if (p !== this.isPlaying) { this.isPlaying = p; this.onPlayState(p); } }

  async login() {
    const redirect = this.redirectUri();
    if (!this.clientId) throw new Error('Bitte zuerst die Client-ID eintragen.');
    if (!redirect) throw new Error('Spotify-Login geht nur in der Desktop-App oder über http://127.0.0.1:PORT.');
    const verifier = randStr(64), state = randStr(16);
    LS.set('kal.sp.pkce', JSON.stringify({ verifier, state, redirect }));
    const url = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
      response_type: 'code', client_id: this.clientId, scope: SP_SCOPES, redirect_uri: redirect,
      code_challenge_method: 'S256', code_challenge: await sha256b64url(verifier), state
    });
    if (IS_ELECTRON) await this.finishLogin(await window.kaleido.spotifyAuth(url, redirect));
    else location.assign(url);
  }
  async finishLogin(urlStr) {
    const u = new URL(urlStr), code = u.searchParams.get('code'), state = u.searchParams.get('state'), err = u.searchParams.get('error');
    let p = null; try { p = JSON.parse(LS.get('kal.sp.pkce') || 'null'); } catch (e) {}
    LS.set('kal.sp.pkce', null);
    if (err) throw new Error('Spotify hat abgelehnt: ' + err);
    if (!p || !code || state !== p.state) throw new Error('Login ungültig – bitte erneut verbinden.');
    await this.tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: p.redirect, client_id: this.clientId, code_verifier: p.verifier });
    this.start();
  }
  async tokenRequest(params) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (j.error === 'invalid_grant' || j.error === 'invalid_client') this.logout();
      throw new Error('Token: ' + (j.error_description || j.error || r.status));
    }
    this.tok = { access: j.access_token, refresh: j.refresh_token || (this.tok && this.tok.refresh), exp: Date.now() + (j.expires_in - 60) * 1000 };
    LS.set('kal.sp.token', JSON.stringify(this.tok));
  }
  async ensureToken() {
    if (!this.tok) throw new Error('nicht verbunden');
    if (Date.now() > this.tok.exp) await this.tokenRequest({ grant_type: 'refresh_token', refresh_token: this.tok.refresh, client_id: this.clientId });
  }
  logout() { this.stop(); this.tok = null; LS.set('kal.sp.token', null); this.track = null; this.setPlaying(null); this.setStatus('aus'); }
  start() { this.stop(); this.setStatus('verbinde …'); this.loop(); }
  stop() { clearTimeout(this.timer); this.timer = null; }
  async loop() {
    let delay = 3000;
    try { delay = await this.poll(); }
    catch (e) { console.warn('Spotify:', e); if (this.tok) this.setStatus('Fehler: ' + e.message); delay = 10000; }
    if (this.tok) this.timer = setTimeout(() => this.loop(), delay);
  }
  // Genres eines Künstlers (für die Retro-Erkennung); nicht jede App bekommt dieses Feld – dann leer
  async genres(artistId) {
    this.genreCache = this.genreCache || new Map();
    if (this.genreCache.has(artistId)) return this.genreCache.get(artistId);
    await this.ensureToken();
    const r = await fetch('https://api.spotify.com/v1/artists/' + encodeURIComponent(artistId), { headers: { Authorization: 'Bearer ' + this.tok.access } });
    const g = r.ok ? ((await r.json()).genres || []) : [];
    this.genreCache.set(artistId, g);
    return g;
  }
  async fetchNow() {
    return fetch('https://api.spotify.com/v1/me/player/currently-playing?additional_types=episode',
      { headers: { Authorization: 'Bearer ' + this.tok.access } });
  }
  async poll() {
    if (Date.now() < this.backoffUntil) return this.backoffUntil - Date.now();
    await this.ensureToken();
    const t0 = performance.now();
    let r = await this.fetchNow();
    if (r.status === 401) { this.tok.exp = 0; await this.ensureToken(); r = await this.fetchNow(); }
    if (r.status === 429) { const ra = Math.max(2, +(r.headers.get('Retry-After') || 5)); this.backoffUntil = Date.now() + ra * 1000; return ra * 1000; }
    if (r.status === 204) { this.lastPollOk = Date.now(); this.setStatus('verbunden'); this.setPlaying(false); return 4000; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const rtt = performance.now() - t0;
    this.lastPollOk = Date.now(); this.setStatus('verbunden');
    this.setPlaying(!!j.is_playing);
    const it = j.item;
    if (!it) return 4000;                                         // Werbung o. ä.
    const imgs = (it.album && it.album.images) || it.images || [];
    const img = imgs.slice().sort((a, b) => (a.width || 0) - (b.width || 0)).find(i => (i.width || 0) >= 200) || imgs[0];
    const tr = {
      id: it.id || it.uri || it.name, name: it.name,
      artists: (it.artists || []).map(a => a.name).join(', ') || (it.show && it.show.name) || '',
      coverUrl: img ? img.url : null, durationMs: it.duration_ms || 0,
      year: parseInt(((it.album && it.album.release_date) || '').slice(0, 4), 10) || 0,
      artistId: (it.artists && it.artists[0] && it.artists[0].id) || null,
      progressMs: (j.progress_ms || 0) + (j.is_playing ? rtt / 2 : 0), at: performance.now()
    };
    const prev = this.track; this.track = tr;
    let isNew = !!prev && prev.id !== tr.id;
    if (prev && !isNew && j.is_playing) {                          // gleicher Titel von vorn (Repeat / zurückgespult)
      const expected = prev.progressMs + (tr.at - prev.at);
      if (tr.progressMs < 6000 && expected - tr.progressMs > 8000) isNew = true;
    }
    this.onTrack(tr, { first: !prev, isNew });
    const left = tr.durationMs - tr.progressMs;
    return (j.is_playing && left < 6000) ? Math.max(500, Math.min(1500, left)) : 2500;   // kurz vor Songende öfter fragen
  }
}
