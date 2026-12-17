// Kaleidoskop – Kalibrier-Aufnahme (Taste R)
// ============================================================================
// ==== RECORDER START ========================================================
// Kalibrier-Aufnahme: speichert die Roh-Features jedes Hops (10,7 ms) plus Ereignisse und Marker.
// Mit tools/replay.js lässt sich die Analyse später offline exakt nachrechnen und nachjustieren.
// ============================================================================
class Recorder {
  constructor(sr, hop, maxMin = 25) {
    this.sr = sr; this.hop = hop;
    this.maxHops = Math.round(maxMin * 60 * sr / hop);
    this.stride = 0; this.feat = null; this.count = 0;
    this.chroma = []; this.events = []; this.markers = []; this.tracks = [];
    this.startedAt = new Date().toISOString(); this.active = true; this.full = false; this.settings = {};
  }
  get hopNow() { return Math.max(0, this.count - 1); }
  get seconds() { return this.count * this.hop / this.sr; }
  addFeature(f, c, m) {
    if (!this.active) return;
    if (this.count >= this.maxHops) { this.active = false; this.full = true; return; }
    if (!this.feat) { this.stride = f.length; this.feat = new Float32Array(4096 * this.stride); }
    const S = this.stride;
    if ((this.count + 1) * S > this.feat.length) { const nf = new Float32Array(this.feat.length * 2); nf.set(this.feat); this.feat = nf; }
    const o = this.count * S;
    this.feat.set(f.subarray(0, S), o); this.feat[o] = this.count;   // eigene, lückenlose Hop-Nummer
    if (c) { const row = new Float32Array(15); row[0] = this.count; row.set(c, 1); if (m) { row[13] = m[0]; row[14] = m[1]; } this.chroma.push(row); }
    this.count++;
  }
  event(type, extra) { if (this.active) this.events.push(extra === undefined ? [this.hopNow, type] : [this.hopNow, type, extra]); }
  marker(kind) { if (this.active) this.markers.push([this.hopNow, kind]); }
  track(t) { if (this.active) this.tracks.push([this.hopNow, t.id, t.name, t.artists, Math.round(t.progressMs || 0)]); }
  build(extra = {}) {
    const ch = new Float32Array(this.chroma.length * 15);
    this.chroma.forEach((r, i) => ch.set(r, i * 15));
    const S = this.stride || 13;
    return {
      format: 'kaleido-rec', version: 2, app: 'v13',
      sampleRate: this.sr, hop: this.hop, startedAt: this.startedAt, durationSec: +this.seconds.toFixed(2),
      featureLayout: 'hop, flux[kick,low,mid,snap,hat], level[kick,low,mid,snap,hat], loud, centroidHz, harmRatio, melodyFlux',
      markerNote: 'Marker werden mit menschlicher Reaktionszeit gesetzt (typisch 0,2-0,6 s zu spät).',
      features: { count: this.count, stride: S, b64: this.count ? Recorder.enc(this.feat.subarray(0, this.count * S)) : '' },
      chroma: { count: this.chroma.length, stride: 15, layout: 'hop, chroma[12], melodyMidi, melodyConf', b64: Recorder.enc(ch) },
      events: this.events, markers: this.markers, tracks: this.tracks,
      settings: this.settings, ...extra
    };
  }
  static enc(f32) {
    const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  static dec(b64) {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Float32Array(u8.buffer);
  }
}
// ==== RECORDER END ==========================================================
