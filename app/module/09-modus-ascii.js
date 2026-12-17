// Kaleidoskop – Modus ASCII-Cover: das Spotify-Cover als drehender 3D-Körper aus Zeichen.
// Objekt auf ruhigem Hintergrund -> freigestellt, mit Dicke (3D-Objekt). Vollflächiges Bild -> Token (dicke Karte, runde Ecken).
// Zwei Durchgänge: (1) 3D-Szene im Zeichenraster (ein Strahl pro Zeichen), (2) Zeichen aus einem Glyphen-Atlas zeichnen.
// ==== ASCII START
const ASC_CHARSETS = [
  { name: 'ASCII klassisch', chars: " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$", font: '"Consolas", "DejaVu Sans Mono", "Courier New", monospace' },
  { name: 'ASCII grob', chars: ' .:-=+*#%@', font: '"Consolas", "DejaVu Sans Mono", "Courier New", monospace' },
  { name: 'Blöcke', chars: ' ·░▒▓█', font: '"Consolas", "DejaVu Sans Mono", monospace' },
  { name: 'Katakana', chars: ' ･ｰｨｯｼﾂｿﾝｸｹｱｦｲｳｴｵｶｷｺｻｽｾﾀﾁﾃﾄﾅﾆﾇﾈﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜ', font: '"MS Gothic", "Yu Gothic", "Noto Sans CJK JP", monospace' },
  { name: 'Binär', chars: ' .01', font: '"Consolas", "DejaVu Sans Mono", monospace' },
];
const ASC_GW = 32, ASC_GH = 48;
const ASC_MODES = ['Automatisch', '3D-Objekt', 'Token', 'Welle', 'Relief'];
const ASC_MODE_SHADER = { 1: 0, 2: 2, 3: 3, 4: 1 };                 // Menüeintrag -> Körper im Shader
const ASC_DENS = [64, 84, 110, 140];                                  // Zeichenzeilen auf dem Bildschirm
const ASC_ROT = [0.25, 0.45, 0.8, 0];                                 // Drehtempo (rad/s): langsam, normal, schnell, aus
function ascBuildGlyphs(set) {
  const chars = [...set.chars];
  const meas = document.createElement('canvas'); meas.width = ASC_GW; meas.height = ASC_GH;
  const mc = meas.getContext('2d', { willReadFrequently: true });
  const ink = chars.map(ch => {
    mc.fillStyle = '#000'; mc.fillRect(0, 0, ASC_GW, ASC_GH); mc.fillStyle = '#fff';
    mc.font = `${ASC_GH * 0.78}px ${set.font}`; mc.textAlign = 'center'; mc.textBaseline = 'middle'; mc.fillText(ch, ASC_GW / 2, ASC_GH / 2 + 2);
    const d = mc.getImageData(0, 0, ASC_GW, ASC_GH).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i];
    return [ch, s];
  }).sort((a, b) => a[1] - b[1]);
  const c2 = document.createElement('canvas'); c2.width = ASC_GW * ink.length; c2.height = ASC_GH;
  const c = c2.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, c2.width, ASC_GH); c.fillStyle = '#fff';
  c.font = `${ASC_GH * 0.78}px ${set.font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  ink.forEach(([ch], i) => c.fillText(ch, i * ASC_GW + ASC_GW / 2, ASC_GH / 2 + 2));
  return { canvas: c2, n: ink.length };
}

function ascAnalyze(src) {
  const S = 256, c2 = document.createElement('canvas'); c2.width = c2.height = S;
  const c = c2.getContext('2d', { willReadFrequently: true }); c.drawImage(src, 0, 0, S, S);
  const d = c.getImageData(0, 0, S, S).data;
  const px = (x, y) => { const i = (y * S + x) * 4; return [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; };
  // Randfarbe und wie einheitlich der Rand ist
  const border = []; for (let i = 0; i < S; i += 2) { border.push(px(i, 0), px(i, S - 1), px(0, i), px(S - 1, i), px(i, 3), px(i, S - 4), px(3, i), px(S - 4, i)); }
  const med = [0, 1, 2].map(k => border.map(b => b[k]).sort((a, b) => a - b)[border.length >> 1]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const nearBg = border.filter(b => dist(b, med) < 0.12).length / border.length;
  // Flutfüllung vom Rand: nur zusammenhängender Hintergrund wird entfernt (dunkle Stellen im Objekt bleiben)
  const bg = new Uint8Array(S * S), stack = [], thr = 0.16;
  for (let i = 0; i < S; i++) stack.push([i, 0], [i, S - 1], [0, i], [S - 1, i]);
  while (stack.length) {
    const [x, y] = stack.pop(); if (x < 0 || y < 0 || x >= S || y >= S) continue;
    const k = y * S + x; if (bg[k]) continue;
    if (dist(px(x, y), med) > thr) continue;
    bg[k] = 1; stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  let fg = 0, x0 = S, x1 = 0, y0 = S, y1 = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (!bg[y * S + x]) { fg++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  // Ausschnitt um das Objekt (Cover-Koordinaten -1..1, y nach oben), mit etwas Rand
  const fit = fg ? [((x0 + x1) / 2 / S) * 2 - 1, 1 - ((y0 + y1) / 2 / S) * 2, Math.min(1, Math.max(x1 - x0, y1 - y0) / S * 1.1)] : [0, 0, 1];
  const cover = fg / (S * S);
  const objectLike = nearBg > 0.8 && cover > 0.06 && cover < 0.8;
  // Maske (R = weich, B = hart) und Höhe aus Helligkeit (G, weichgezeichnet)
  const m = document.createElement('canvas'); m.width = m.height = S; const mc = m.getContext('2d');
  const img = mc.createImageData(S, S);
  for (let k = 0; k < S * S; k++) {
    const i = k * 4, l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    img.data[i] = bg[k] ? 0 : 255; img.data[i + 1] = l; img.data[i + 2] = bg[k] ? 0 : 255; img.data[i + 3] = 255;
  }
  mc.putImageData(img, 0, 0);
  const soft = document.createElement('canvas'); soft.width = soft.height = S; const sc = soft.getContext('2d');
  sc.filter = 'blur(1.2px)'; sc.drawImage(m, 0, 0); sc.filter = 'none';
  const out = document.createElement('canvas'); out.width = out.height = S; const oc = out.getContext('2d');
  const a = sc.getImageData(0, 0, S, S).data, b = mc.getImageData(0, 0, S, S).data, o = oc.createImageData(S, S);
  for (let i = 0; i < a.length; i += 4) { o.data[i] = a[i]; o.data[i + 1] = a[i + 1]; o.data[i + 2] = b[i + 2]; o.data[i + 3] = 255; }
  oc.putImageData(o, 0, 0);
  return { mask: out, objectLike, cover, nearBg, bgCol: med, fit };
}


const ASC_FS_SCENE = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D u_cover, u_mask;
uniform vec2 u_grid, u_aspect;
uniform float u_mode, u_ang, u_tilt, u_t;
uniform vec3 u_fit;                                  // Ausschnitt: Mitte (x, y) und halbe Größe im Cover
mat3 rotY(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
vec2 FIT(vec2 xy){ return u_fit.xy + clamp(xy, -1.0, 1.0) * u_fit.z; }
vec4 M(vec2 xy){ return texture(u_mask, FIT(xy) * 0.5 + 0.5); }
// Körper: Objekt = herausgelöste Form mit Dicke; Relief = Höhenfeld aus Helligkeit; Karte = dünne Platte
float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// Körper (u_mode): 0 Objekt = freigestellte Form als fester Block, 1 Relief, 2 Token = dicke Karte mit runden Ecken, 3 Welle
float body(vec3 p){
  float box = max(abs(p.x), abs(p.y)) - 1.0;
  if (u_mode < 0.5){
    vec4 m = M(p.xy);
    float side = (0.5 - m.r) * 0.035 / max(u_fit.z, 0.2);        // Abstand zur Umrisslinie (aus der weichen Kante)
    return max(max(side, abs(p.z) - 0.17), box);
  } else if (u_mode < 1.5){
    float h = 0.03 + 0.42 * M(p.xy).g;
    return max(max(p.z - h, -p.z - 0.05), box);
  } else if (u_mode < 2.5){
    return max(sdRound(p.xy, vec2(1.0), 0.14), abs(p.z) - 0.075);
  }
  float w = 0.13 * sin(p.x * 2.3 + u_t * 0.7) * cos(p.y * 1.7 - u_t * 0.45) + 0.07 * sin((p.x + p.y) * 3.1 - u_t * 0.9);
  w *= 0.6 + 0.4 * smoothstep(-1.0, 1.0, p.x);
  return max((abs(p.z - w) - 0.025) * 0.6, box);
}
void main(){
  vec2 uv = (gl_FragCoord.xy / u_grid) * 2.0 - 1.0;
  uv *= u_aspect;
  vec3 ro = vec3(0.0, 0.0, 2.15), rd = normalize(vec3(uv * 0.62, -1.0));
  mat3 R = rotY(u_ang) * rotX(u_tilt);            // Objekt -> Welt
  mat3 Ri = transpose(R);
  vec3 o3 = Ri * ro, d3 = Ri * rd;
  // Schnitt mit dem Begrenzungsquader
  vec3 bmax = vec3(1.0, 1.0, 0.6), inv = 1.0 / d3;
  vec3 t0 = (-bmax - o3) * inv, t1 = (bmax - o3) * inv;
  vec3 tmn = min(t0, t1), tmx = max(t0, t1);
  float tn = max(max(tmn.x, tmn.y), tmn.z), tf = min(min(tmx.x, tmx.y), tmx.z);
  if (tf < max(tn, 0.0)){ o = vec4(0.0); return; }
  float t = max(tn, 0.0), dt = (tf - t) / 200.0;
  bool hit = false;
  for (int i = 0; i < 200; i++){ if (body(o3 + d3 * t) < 0.0){ hit = true; break; } t += dt; }
  if (!hit){ o = vec4(0.0); return; }
  float a = t - dt, b = t;                          // verfeinern
  for (int i = 0; i < 6; i++){ float m = 0.5 * (a + b); if (body(o3 + d3 * m) < 0.0) b = m; else a = m; }
  vec3 p = o3 + d3 * b;
  vec2 e = vec2(0.004, 0.0);
  vec3 n = normalize(vec3(body(p + e.xyy) - body(p - e.xyy), body(p + e.yxy) - body(p - e.yxy), body(p + e.yyx) - body(p - e.yyx)));
  vec3 L = Ri * normalize(vec3(-0.5, 0.6, 0.65)), V = normalize(-d3);
  float dif = max(dot(n, L), 0.0), rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  float spec = pow(max(dot(reflect(-L, n), V), 0.0), 18.0);                  // wandernder Glanz: zeigt die Drehrichtung
  vec3 cov = texture(u_cover, FIT(p.xy) * 0.5 + 0.5).rgb;
  float lc = dot(cov, vec3(0.2126, 0.7152, 0.0722));
  vec3 avg = textureLod(u_cover, vec2(0.5), 10.0).rgb;
  float flatShape = (u_mode > 0.5 && u_mode < 1.5 || u_mode > 2.5) ? 1.0 : 0.0;
  float face = flatShape > 0.5 ? 1.0 : smoothstep(0.6, 0.92, abs(n.z));
  bool back = flatShape < 0.5 && n.z < 0.0;
  // Vorderseite: das Cover. Rückseite: einfarbig und dunkler (sonst wirkt eine Drehung wie Hin-und-her-Pendeln)
  float lumFace, lumSide;
  vec3 colFace, colSide;
  if (!back){
    lumFace = mix(lc, lc * (0.4 + 0.8 * dif), flatShape > 0.5 ? 0.8 : 0.35) + 0.1 + 0.5 * spec;
    colFace = cov * (0.75 + 0.55 * dif) + 0.04 + spec * 0.5;
  } else {
    float eng = smoothstep(0.25, 0.75, lc);                                   // Cover nur als leichte Prägung
    lumFace = 0.08 + 0.22 * dif + 0.12 * eng + 0.4 * spec;
    colFace = mix(avg, vec3(dot(avg, vec3(0.33))), 0.5) * (0.35 + 0.6 * dif) + spec * 0.4;
  }
  lumSide = 0.14 + 0.78 * dif + 0.2 * rim + 0.4 * spec;
  colSide = mix(avg, cov, 0.35) * (0.3 + 0.95 * dif) + rim * 0.15 + spec * 0.4;
  o = vec4(mix(colSide, colFace, face), clamp(mix(lumSide, lumFace, face), 0.04, 1.0));
}`;
const ASC_FS_GLYPH = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D u_scene, u_old, u_glyphs;
uniform vec2 u_cell, u_grid;
uniform float u_n, u_colorMode, u_trans, u_t, u_beat, u_fade;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float glyph(float gi, vec2 f){ return texture(u_glyphs, vec2((gi + clamp(f.x, 0.02, 0.98)) / u_n, f.y)).r; }
void main(){
  vec2 cell = floor(gl_FragCoord.xy / u_cell), f = fract(gl_FragCoord.xy / u_cell);
  if (cell.x >= u_grid.x || cell.y >= u_grid.y){ o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec4 s = texelFetch(u_scene, ivec2(cell), 0);
  float head = -1.0;
  if (u_trans < 1.0){                                   // Zeichenregen: je Spalte läuft eine Front von oben nach unten
    float delay = h21(vec2(cell.x, 7.0)) * 0.45;
    float pc = clamp((u_trans - delay) / 0.55, 0.0, 1.0);
    head = u_grid.y * (1.0 - pc);
    if (cell.y < head) s = texelFetch(u_old, ivec2(cell), 0);
  }
  float lum = s.a;
  float gi = floor(clamp(lum, 0.0, 0.999) * (u_n - 1.0) + 0.5);
  if (lum > 0.0 && h21(cell + floor(u_t * 10.0)) < 0.012 * u_beat) gi = 1.0 + floor(h21(cell + 3.1) * (u_n - 1.0));   // Takt: einzelne Zeichen flackern
  vec3 c = s.rgb;
  if (u_colorMode > 0.5 && u_colorMode < 1.5) c = vec3(0.35, 1.0, 0.55) * (0.35 + 0.9 * lum);       // Terminal-Grün
  else if (u_colorMode > 1.5) c = mix(vec3(1.0, 0.25, 0.75), vec3(0.25, 0.9, 1.0), cell.y / u_grid.y) * (0.35 + 0.9 * lum);  // Neon-Verlauf
  else c = s.rgb * 1.45 + 0.06;
  float g = lum > 0.0 ? glyph(gi, f) : 0.0;
  vec3 col = c * g + c * lum * 0.10 * step(0.001, lum);              // leichter Schimmer der Zelle (wie ein Röhrenbildschirm)
  // Hintergrund: ganz leise Punkte, damit es wie ein Bildschirm voller Zeichen wirkt
  if (lum <= 0.0) col += vec3(0.08, 0.12, 0.16) * glyph(1.0, f) * step(0.82, h21(cell)) * 0.6;
  // Regenfront mit leuchtendem Kopf und Spur zufälliger Zeichen
  if (head >= 0.0 && cell.y >= head - 0.5 && cell.y < head + 9.0 && head > 0.0){
    float k = (cell.y - head) / 9.0;
    float rg = floor(h21(cell + floor(u_t * 14.0)) * (u_n - 1.0)) + 1.0;
    col = mix(col, vec3(0.75, 1.0, 0.85) * (1.0 - k) * 1.3, (1.0 - k) * glyph(rg, f));
  }
  o = vec4(col * u_fade, 1.0);
}`;

const ASC = window.ASC = {
  ok: false, mode: 0, cs: 0, col: 0, dens: 2, rot: 1,
  t: 0, ang: 0, trans: 1, cur: null, old: null, glyphs: null, tNew: null, tOld: null, pendingUrl: undefined, lastUrl: null, loading: false,
  init() {
    if (this.ok || !IS_GL2) return this.ok;
    const VS = '#version 300 es\nin vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
    this.pScene = makeProgram(VS, ASC_FS_SCENE); this.pGlyph = makeProgram(VS, ASC_FS_GLYPH);
    if (!gl.getProgramParameter(this.pScene, gl.LINK_STATUS) || !gl.getProgramParameter(this.pGlyph, gl.LINK_STATUS)) return false;
    this.u = (p, n) => (p.__u || (p.__u = {}))[n] || (p.__u[n] = gl.getUniformLocation(p, n));
    this.setGlyphs();
    this.ok = true;
    this.useFallback();                                                  // bis das Cover geladen ist
    if (this.pendingUrl !== undefined) this.setCoverUrl(this.pendingUrl);
    return true;
  },
  tex(src, mip) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  },
  grid(w, h) {                                                           // kleines Ziel: ein Pixel = ein Zeichen
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { tex: t, fb, w, h };
  },
  setGlyphs() {
    const g = ascBuildGlyphs(ASC_CHARSETS[this.cs]);
    if (this.glyphs) gl.deleteTexture(this.glyphs.t);
    this.glyphs = { t: this.tex(g.canvas, false), n: g.n };
  },
  setCharset(i) { this.cs = i; if (this.ok) this.setGlyphs(); },
  // Cover setzen (mit Zeichenregen, wenn schon eins da war)
  setCanvas(cv2, name) {
    const a = ascAnalyze(cv2);
    const next = { name, a, cover: this.tex(cv2, true), mask: this.tex(a.mask, false) };
    if (this.cur) {
      if (this.old) { gl.deleteTexture(this.old.cover); gl.deleteTexture(this.old.mask); }
      this.old = this.cur; this.trans = 0;
    }
    this.cur = next;
  },
  // Ohne Cover: Songtitel bzw. „KALEIDOSKOP“ als Schriftzug (wird zum 3D-Objekt)
  useFallback(title, artist) {
    const S = 512, c2 = document.createElement('canvas'); c2.width = c2.height = S; const c = c2.getContext('2d');
    c.fillStyle = '#060608'; c.fillRect(0, 0, S, S); c.textAlign = 'center'; c.textBaseline = 'middle';
    const lines = title ? [title, artist || ''] : ['KALEIDO', 'SKOP'];
    lines.forEach((t, i) => {
      if (!t) return;
      let fs = i === 0 ? 120 : 70; c.font = `900 ${fs}px "Arial Black", Impact, sans-serif`;
      while (c.measureText(t).width > 470 && fs > 20) { fs -= 4; c.font = `900 ${fs}px "Arial Black", Impact, sans-serif`; }
      const g = c.createLinearGradient(0, 150, 0, 380); g.addColorStop(0, '#ff5fc8'); g.addColorStop(1, '#55e6ff');
      c.fillStyle = i === 0 ? g : '#e8e8f0'; c.fillText(t, S / 2, i === 0 ? 220 : 340);
    });
    this.setCanvas(c2, title ? 'Schriftzug' : 'Platzhalter');
  },
  setCoverUrl(url, title, artist) {
    if (!this.ok) { this.pendingUrl = url; this.pendingTitle = [title, artist]; return; }
    if (url === this.lastUrl && this.cur) return;
    this.lastUrl = url; this.pendingUrl = undefined;
    if (!url) { this.useFallback(title || (this.pendingTitle && this.pendingTitle[0]), artist || (this.pendingTitle && this.pendingTitle[1])); return; }
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (this.lastUrl !== url) return;
      const c2 = document.createElement('canvas'); c2.width = c2.height = 512;
      const s = Math.min(img.width, img.height);
      c2.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 512, 512);
      try { this.setCanvas(c2, 'Cover'); } catch (e) { this.useFallback(title, artist); }   // ohne Freigabe (CORS) bleibt der Schriftzug
    };
    img.onerror = () => this.useFallback(title, artist);
    img.src = url;
  },
  shaderMode() { return this.mode === 0 ? (this.cur && this.cur.a.objectLike ? 1 : 2) : this.mode; },
  describe() { return { darstellung: ASC_MODES[this.shaderMode()], erkannt: this.cur ? (this.cur.a.objectLike ? 'Objekt' : 'vollflächig') : '' }; },
  step(dt, paused) {
    if (!paused) { this.t += dt; this.ang += dt * ASC_ROT[this.rot]; }
    if (this.trans < 1) this.trans = Math.min(1, this.trans + dt / 2.6);
  },
  angles(m) {
    if (m === 4) return [0.55 * Math.sin(this.t * 0.13), 0.62 + 0.08 * Math.sin(this.t * 0.09)];   // Relief: über die Landschaft schwenken
    if (m === 3) return [0.38 * Math.sin(this.ang * 0.6), 0.12 + 0.1 * Math.sin(this.t * 0.17)];    // Welle: sanft hin und her
    return [this.ang, 0.2];                                                                            // Objekt/Token: volle Drehung
  },
  renderScene(tg, c, cols, rows, cellW, cellH) {
    const m = this.mode === 0 ? (c.a.objectLike ? 1 : 2) : this.mode, [a, tilt] = this.angles(m), p = this.pScene, u = (n) => this.u(p, n);
    gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb); gl.viewport(0, 0, cols, rows);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, c.cover); gl.uniform1i(u('u_cover'), 7);
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, c.mask); gl.uniform1i(u('u_mask'), 8);
    gl.uniform2f(u('u_grid'), cols, rows);
    const ar = (cols * cellW) / (rows * cellH);
    gl.uniform2f(u('u_aspect'), ar > 1 ? ar : 1, ar > 1 ? 1 : 1 / ar);
    gl.uniform1f(u('u_mode'), ASC_MODE_SHADER[m]); gl.uniform1f(u('u_ang'), a); gl.uniform1f(u('u_tilt'), tilt); gl.uniform1f(u('u_t'), this.t);
    const f = m === 1 ? c.a.fit : [0, 0, 1]; gl.uniform3f(u('u_fit'), f[0], f[1], f[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  },
  // zeichnet das ASCII-Bild in das Ziel dst (Bildschirmgröße)
  render(dst, beat, fade) {
    if (!this.cur) return;
    const rows = ASC_DENS[Math.min(this.dens, PERF.cur().asciiMax)], cellH = Math.max(4, Math.floor(dst.h / rows)), cellW = Math.max(3, Math.round(cellH * 0.6));
    const cols = Math.floor(dst.w / cellW);
    if (!this.tNew || this.tNew.w !== cols || this.tNew.h !== rows) {
      for (const t of [this.tNew, this.tOld]) if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
      this.tNew = this.grid(cols, rows); this.tOld = this.grid(cols, rows);
    }
    this.renderScene(this.tNew, this.cur, cols, rows, cellW, cellH);
    if (this.trans < 1 && this.old) this.renderScene(this.tOld, this.old, cols, rows, cellW, cellH);
    const p = this.pGlyph, u = (n) => this.u(p, n);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, this.tNew.tex); gl.uniform1i(u('u_scene'), 7);
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.tOld.tex); gl.uniform1i(u('u_old'), 8);
    gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, this.glyphs.t); gl.uniform1i(u('u_glyphs'), 9);
    gl.uniform2f(u('u_cell'), cellW, cellH); gl.uniform2f(u('u_grid'), cols, rows);
    gl.uniform1f(u('u_n'), this.glyphs.n); gl.uniform1f(u('u_colorMode'), this.col);
    gl.uniform1f(u('u_trans'), this.old ? this.trans : 1); gl.uniform1f(u('u_t'), this.t);
    gl.uniform1f(u('u_beat'), beat); gl.uniform1f(u('u_fade'), fade === undefined ? 1 : fade);
    drawTo(dst);
  },
};
// ==== ASCII END
