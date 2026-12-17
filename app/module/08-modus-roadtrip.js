// Kaleidoskop – Modus Synthwave-Roadtrip
// ==== ROADTRIP START
// SYNTHWAVE-ROADTRIP (Welt 3): Endlos-Fahrt durch Strand, Wüste, Stadt, Brücke und Wald – mit Tunneln, Ortsschildern und seltenen Ereignissen.
// Eigener Shader (WebGL2) rendert in ein Bild, das der Hauptshader als Welt 3 einblendet. Ohne WebGL2 bleibt die alte Fahrt.
// Textzeilen im Atlas: 0–12 Gebäude/Schilder, 13/14 Werbetafel, 15/16 Straßenschild, 17 Künstler, 18 Tofu, 19/20 Ortsschild,
// 21 Quelle Werbetafel, 22 Quelle Straßenschild, 23–27 Graffiti, 28–32 Graffiti-Quellen, 33/34 Tunnelname/-quelle, 35 Quelle Gebäude
const RT_ROWS = ['MOONLIGHT DINER', 'OPEN 24H', 'PALM MOTEL', 'ZIMMER FREI', 'TURBO GAS', 'SUPER 0,89', 'CHROME-DOKTOR', 'LUCKY 88', 'CLUB ARPEGGIO',
  'NOW PLAYING', 'ON TOUR', 'IN 2 MEILEN', 'CASINO', '', '', '', '', 'THE ARPEGGIOS', 'TOFU-LIEFERDIENST', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
  '東京', '夜行', 'ネオン', '未来', '', ''];   // 40/41 = Ortsausgang
const RT_KANJI = ['東京', '夜行', 'ネオン', '未来', '音楽', '夢', '加速', '記憶', '深夜', '電気', '星空', '旅'];   // Plakat-Schriftzeichen (Tokyo, Nachtfahrt, Neon, Zukunft, Musik, Traum …)
const RT_NR = Math.ceil(RT_ROWS.length / 2);
const RT_FS = `#version 300 es
precision highp float;
// SYNTHWAVE-ROADTRIP (Welt 3) – eigener Render-Durchgang, Ergebnis wird im Hauptshader als Welt 3 eingeblendet
out vec4 outCol;
uniform vec2 u_res;
uniform float u_t, u_z, u_beat;
uniform float u_zA, u_zB, u_zBound;              // Kulissen: 0 Strand, 1 Wüste, 2 Stadt, 3 Brücke – Grenze liegt fest in der Welt
uniform vec3 u_c1, u_c2, u_c3;                   // Cover-Farben (Neon, Fenster, Schilder)
uniform float u_gev, u_gW, u_gS, u_gV, u_gT, u_gL;   // Boden-Ereignis: Typ, Weltposition, Seite, Variante, Zeit, Länge (Palmenlücke)
uniform float u_sev, u_sT;                       // Himmels-Ereignis: Typ, Fortschritt 0..1
uniform float u_rain, u_flash, u_flashX;
uniform vec3 u_flashC;                           // Blitzfarbe (Cover)
uniform float u_storm, u_bolt, u_boltSeed;       // Gewitter: Stärke, sichtbarer Blitz, Form
uniform float u_tunA, u_tunB, u_inTun;           // Tunnel: Anfang/Ende (Welt), Kamera drin
uniform float u_townW, u_townOutW, u_adSrc, u_hSrc, u_bSrc;  // Ortseingang, Ortsausgang, Quellen-Schildchen
uniform float u_brake;                           // Bremslicht (Leertaste: anhalten)
uniform float u_q;                               // Detailstufe: 0,55 Light .. 1 Voll (kürzere Sicht, mehr Dunst, weniger Bäume)
uniform float u_forest;                          // Wald-Kulisse in Sicht         // Wetter
uniform sampler2D u_text, u_icons;
uniform float u_hW, u_hI, u_hA, u_hB, u_hS;      // Vorbote: Straßenschild (Weltposition, Symbol, Textzeilen, Seite)
#define PI 3.14159265
const float HZ = 0.12, CAMH = 1.8;
const float NR = ${RT_NR}.0, R_ADS = 13.0, R_ARTIST = 17.0, R_TOFU = 18.0;

float h11(float x){ return fract(sin(x * 127.1) * 43758.5453); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n11(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h11(i), h11(i + 1.0), f); }
float noise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; int n = u_q < 0.7 ? 3 : 5; for (int i = 0; i < 5; i++){ if (i >= n) break; s += a * noise2(p); p *= 2.03; a *= 0.5; } return s + (u_q < 0.7 ? 0.09 : 0.0); }
vec2 sdSegH(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return vec2(length(pa - ba * h), h); }
float sdSeg(vec2 p, vec2 a, vec2 b){ return sdSegH(p, a, b).x; }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdTrap(vec2 p, float w1, float w2, float h){ float t = clamp(p.y / h, 0.0, 1.0); return max((abs(p.x) - mix(w1, w2, t)) * 0.95, max(-p.y, p.y - h)); }

// Kulissen-Gewicht an einer Weltposition (feste Grenze in der Welt -> nichts ploppt, alles kommt vom Horizont)
float zw(float z, float wz){ float t = smoothstep(u_zBound, u_zBound + 45.0, wz);
  return (abs(u_zA - z) < 0.5 ? 1.0 - t : 0.0) + (abs(u_zB - z) < 0.5 ? t : 0.0); }
float zwFar(float z){ return zw(z, u_z + 170.0); }

// Text in einem Kasten (Mitte c, Breite w, Höhe h), Seitenverhältnis bleibt erhalten
float textBox(vec2 p, vec2 c, float w, float h, float row){
  float bw = min(w, h * 8.0), bh = bw / 8.0;
  vec2 q = (p - c) / vec2(bw, bh) + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
  float col = mod(row, 2.0), r = floor(row / 2.0);
  return texture(u_text, vec2((col + q.x) / 2.0, (NR - 1.0 - r + q.y) / NR)).r;
}
vec2 textRG(vec2 p, vec2 c, float w, float h, float row){   // Graffiti-Zeilen: R = Füllung, G = Kontur
  float bw = min(w, h * 8.0), bh = bw / 8.0;
  vec2 q = (p - c) / vec2(bw, bh) + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return vec2(0.0);
  float col = mod(row, 2.0), r = floor(row / 2.0);
  return texture(u_text, vec2((col + q.x) / 2.0, (NR - 1.0 - r + q.y) / NR)).rg;
}
float kanjiAt(vec2 q, float row){                          // mittleres Drittel einer Zeile (Plakat-Schriftzeichen), q 0..1
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
  float col = mod(row, 2.0), r = floor(row / 2.0);
  return texture(u_text, vec2((col + 0.34 + q.x * 0.32) / 2.0, (NR - 1.0 - r + q.y) / NR)).r;
}
float iconAt(vec2 q, float id){                 // q 0..1
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
  float cx = mod(id, 4.0), cy = floor(id / 4.0);
  return texture(u_icons, vec2((cx + q.x) / 4.0, (3.0 - cy + q.y) / 4.0)).r;
}
float fogK(float Z0){ float Z = Z0 / max(u_q, 0.5) * (u_q < 0.99 ? 1.15 : 1.0); return min(smoothstep(mix(30.0, 12.0, u_rain), mix(150.0, 90.0, u_rain), Z) * 0.82 + smoothstep(150.0, 240.0, Z) * 0.18 + 0.18 * u_rain * smoothstep(60.0, 90.0, Z), 1.0); }
vec3 fog(vec3 c, float Z0){ float Z = Z0 / max(u_q, 0.5) * (u_q < 0.99 ? 1.15 : 1.0); float k = smoothstep(mix(30.0, 12.0, u_rain), mix(150.0, 90.0, u_rain), Z) * 0.82 + smoothstep(150.0, 240.0, Z) * 0.18;
  return mix(c, mix(vec3(0.80, 0.28, 0.45), vec3(0.30, 0.20, 0.36), u_rain), min(k + 0.18 * u_rain * smoothstep(60.0, 90.0, Z), 1.0)); }

// =================== HIMMEL / HINTERGRUND ===================
vec3 backdrop(vec2 uv){
  float y = uv.y - HZ;
  vec3 top = vec3(0.10, 0.03, 0.24), mid = vec3(0.55, 0.12, 0.45), low = vec3(1.0, 0.42, 0.30);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.35, y));
  c = mix(c, top, smoothstep(0.30, 0.95, y));
  c = mix(c, vec3(0.16, 0.08, 0.22) + c * 0.25, u_rain * 0.75);
  vec2 sg = floor(uv * 90.0);
  c += step(0.992, h21(sg)) * smoothstep(0.45, 0.8, y) * (0.6 + 0.4 * sin(u_t * 2.0 + h21(sg + 7.0) * 30.0)) * 0.8 * (1.0 - u_rain);
  // Wolken
  if (y > 0.03){
    float band = fbm(vec2(uv.x * 1.3 + u_t * 0.012, y * 9.0 + 3.0));
    float cov = mix(0.55, 0.35, u_rain);
    float m = smoothstep(cov, cov + 0.23, band) * smoothstep(0.03, 0.12, y) * smoothstep(0.85, 0.35, y);
    vec3 lit = mix(vec3(0.95, 0.35, 0.55), vec3(0.35, 0.10, 0.40), smoothstep(0.1, 0.6, y));
    lit = mix(lit, vec3(0.20, 0.10, 0.25), u_rain * 0.7);
    lit += mix(vec3(0.85, 0.8, 1.0), u_flashC, 0.65) * u_flash * exp(-abs(uv.x - u_flashX) * 2.5) * 1.4;   // Wetterleuchten in den Wolken
    lit += u_flashC * u_storm * u_beat * 0.35;                                        // Wolken pulsieren im Takt
    c = mix(c, lit * (0.7 + 0.5 * band), m * 0.8);
  }
  c += mix(vec3(0.6, 0.55, 0.9), u_flashC, 0.6) * u_flash * exp(-abs(uv.x - u_flashX) * 1.8) * exp(-max(y, 0.0) * 4.0) * 0.35;
  // Sonne mit Streifen
  vec2 sc = vec2(0.0, HZ + 0.36); float R = 0.40;
  float d = length(uv - sc);
  float sunDim = 1.0 - max(u_rain, u_storm);        // bei Regen und Gewitter verschwindet die Sonne ganz
  c += vec3(1.0, 0.45, 0.35) * 0.45 * exp(-max(d - R, 0.0) * 5.0) * step(HZ, uv.y) * sunDim;
  float yy = (uv.y - sc.y) / R;
  vec3 sunCol = mix(vec3(1.0, 0.16, 0.50), vec3(1.0, 0.90, 0.30), smoothstep(-0.85, 0.75, yy)) * 1.2;
  float k = fract(yy * 7.0 + u_t * 0.08), gap = mix(0.06, 0.62, smoothstep(0.2, -1.0, yy)), aa = 2.0 / u_res.y / R * 7.0;
  float disk = smoothstep(R + 0.003, R - 0.003, d) * mix(1.0, smoothstep(gap - aa, gap + aa, k), step(yy, 0.2));
  c = mix(c, sunCol, disk * step(HZ, uv.y) * sunDim);
  // Mond hinter Regenwolken (nur bei Regen)
  if (u_rain > 0.01){
    vec2 mc = vec2(-0.85, HZ + 0.62);
    float dm = length(uv - mc), dm2 = length(uv - mc - vec2(0.045, 0.02));
    float moon = smoothstep(0.085, 0.080, dm) * smoothstep(0.075, 0.081, dm2);
    float veil = 0.55 + 0.45 * fbm(vec2(uv.x * 3.0 + u_t * 0.05, uv.y * 12.0));
    c += vec3(0.85, 0.85, 1.0) * moon * u_rain * veil + vec3(0.5, 0.45, 0.8) * exp(-dm * 9.0) * 0.25 * u_rain;
  }
  // sichtbarer Blitz: Zickzack von der Wolke zum Horizont
  if (u_bolt > 0.01 && uv.y > HZ){
    vec2 prev = vec2(u_flashX, HZ + 0.62);
    float dmin = 1e3;
    for (int i = 1; i <= 9; i++){
      float fi = float(i);
      vec2 cur = vec2(u_flashX + (h11(u_boltSeed + fi) - 0.5) * 0.09 * fi * 0.35 + (h11(u_boltSeed * 3.0 + fi) - 0.5) * 0.04, HZ + 0.62 - fi * 0.066);
      dmin = min(dmin, sdSeg(uv, prev, cur));
      prev = cur;
    }
    float px0 = 2.0 / u_res.y;
    c += vec3(1.0) * exp(-dmin / (px0 * 1.2)) * u_bolt * 1.2 + mix(vec3(0.8, 0.7, 1.0), u_flashC, 0.7) * exp(-dmin / (px0 * 9.0)) * u_bolt * 0.8;
  }
  // Berge (in der Wüste höher)
  if (uv.y >= HZ){
    float wM = 0.35 + 0.65 * zwFar(1.0) - 0.25 * zwFar(2.0) - 0.15 * zwFar(4.0);
    float h1 = HZ + (0.05 + 0.16 * (1.0 - abs(n11(uv.x * 2.2 + 3.0) * 2.0 - 1.0) * 0.5 - 0.25 * abs(n11(uv.x * 5.0 + 1.0) * 2.0 - 1.0)) * smoothstep(0.0, 0.9, abs(uv.x) + 0.25)) * wM;
    float h2 = HZ + (0.02 + 0.10 * (1.0 - abs(n11(uv.x * 3.5 + 11.0) * 2.0 - 1.0)) * smoothstep(0.1, 1.2, abs(uv.x) + 0.1)) * wM;
    if (uv.y < h1){
      vec3 m = mix(vec3(0.42, 0.12, 0.48), vec3(0.16, 0.04, 0.26), smoothstep(0.0, 1.0, (h1 - uv.y) / 0.2));
      m += vec3(1.0, 0.4, 0.6) * exp(-(h1 - uv.y) * 140.0) * 0.5 * sunDim;
      m += vec3(0.7, 0.6, 1.0) * u_flash * exp(-abs(uv.x - u_flashX) * 3.0) * 0.3;
      c = mix(c, m, smoothstep(0.0, 2.0 / u_res.y, h1 - uv.y));
    }
    if (uv.y < h2){
      vec3 m = mix(vec3(0.24, 0.06, 0.32), vec3(0.08, 0.02, 0.16), smoothstep(0.0, 0.1, h2 - uv.y));
      m += vec3(1.0, 0.3, 0.7) * exp(-(h2 - uv.y) * 220.0) * 0.6 * sunDim;
      c = mix(c, m, smoothstep(0.0, 2.0 / u_res.y, h2 - uv.y));
    }
    // Baumgrenze am Horizont (Wald)
    float wf = zwFar(4.0);
    if (wf > 0.01){
      float teeth = 1.0 - abs(fract(uv.x * 55.0 + n11(uv.x * 9.0) * 2.0) * 2.0 - 1.0);
      float tH = HZ + (0.012 + 0.03 * teeth * (0.6 + 0.4 * n11(uv.x * 23.0)) + 0.02 * n11(uv.x * 4.0)) * wf;
      if (uv.y < tH) c = mix(c, mix(vec3(0.20, 0.06, 0.26), vec3(0.08, 0.02, 0.12), smoothstep(tH, HZ, uv.y)), smoothstep(0.0, 2.0 / u_res.y, tH - uv.y));
    }
    // Skyline am Horizont (Stadt)
    float wc = zwFar(2.0);
    if (wc > 0.01){
      float cell = floor(uv.x * 16.0), f = fract(uv.x * 16.0);
      float H = 0.03 + 0.20 * pow(h11(cell + 3.0), 2.0) * smoothstep(1.7, 0.2, abs(uv.x));
      float top = HZ + H * wc;
      if (uv.y < top && f > 0.08 && f < 0.92){
        vec2 win = vec2(f * 6.0, (uv.y - HZ) * 180.0);
        float lit = step(0.55, h21(floor(win) + cell * 7.0)) * step(0.25, fract(win.x)) * step(0.3, fract(win.y));
        vec3 b = vec3(0.10, 0.03, 0.20) + lit * mix(u_c3, u_c2, h11(cell)) * 0.5 + u_c1 * exp(-(top - uv.y) * 300.0) * 0.6;
        c = mix(c, b, wc);
      }
    }
  }
  return c;
}

// =================== BODEN ===================
vec3 ground(vec2 uv, out float Z, out float X, out float wz){
  float dy = HZ - uv.y;
  Z = CAMH / max(dy, 1e-4); X = uv.x * Z; wz = Z + u_z;
  float wB = zw(0.0, wz), wD = zw(1.0, wz), wC = zw(2.0, wz), wR = zw(3.0, wz);
  vec3 c = vec3(0.035, 0.01, 0.07);
  float fwX = fwidth(X), fwZ = fwidth(wz);
  const float GX = 1.6, GZ = 2.0;
  float gx = abs(fract(X / GX + 0.5) - 0.5) * GX, gz = abs(fract(wz / GZ) - 0.5) * GZ;
  float lx = (exp(-gx / (fwX * 0.8 + 0.008)) + 0.35 * exp(-gx / (fwX * 4.0 + 0.03))) * smoothstep(GX * 0.45, GX * 0.12, fwX);
  float lz = (exp(-gz / (fwZ * 0.8 + 0.008)) + 0.35 * exp(-gz / (fwZ * 4.0 + 0.03))) * smoothstep(GZ * 0.45, GZ * 0.12, fwZ);
  vec3 gridCol = mix(vec3(1.0, 0.15, 0.65), vec3(0.55, 0.25, 1.0), smoothstep(6.0, 30.0, abs(X)));
  float gfade = smoothstep(140.0, 20.0, Z);
  c += gridCol * (lx + lz) * 0.75 * gfade * (1.0 - 0.5 * wC * step(6.0, abs(X)));
  float road = smoothstep(5.6 + fwX, 5.6 - fwX, abs(X));
  c = mix(c, vec3(0.03, 0.01, 0.06) + gridCol * (lx + lz) * 0.25 * gfade, road * 0.85);
  c += vec3(1.0, 0.25, 0.75) * exp(-abs(abs(X) - 5.6) / (fwX * 1.2 + 0.02)) * 1.1 * gfade;
  float fz = fract(wz / 3.0);
  c += vec3(0.75, 0.95, 1.0) * exp(-abs(abs(X) - 2.0) / (fwX * 1.2 + 0.02)) * smoothstep(0.52, 0.48, fz) * smoothstep(0.0, 0.04, fz) * 0.7 * gfade;
  // Wasser: Strand links, Brücke beidseitig
  float seaB = smoothstep(-10.5, -11.5, X + sin(wz * 0.3 + u_t) * 0.5) * wB;
  float seaR = smoothstep(6.4, 6.9, abs(X)) * wR;
  float sand = smoothstep(-7.0, -8.5, X) * wB;
  if (sand > 0.0) c = mix(c, vec3(0.42, 0.16, 0.30) + gridCol * (lx + lz) * 0.15, sand);
  float sea = max(seaB, seaR);
  if (sea > 0.0){
    float wave = sin(wz * 1.6 + u_t * 1.2 + sin(X * 0.4)) * 0.5 + 0.5;
    vec3 water = mix(vec3(0.16, 0.06, 0.34), vec3(0.55, 0.16, 0.50), smoothstep(10.0, 120.0, Z));
    water += vec3(1.0, 0.55, 0.45) * exp(-abs(uv.x) * 9.0) * smoothstep(0.35, 0.9, wave) * smoothstep(8.0, 60.0, Z) * 0.9 * (1.0 - 0.6 * u_rain);
    water += vec3(0.8, 0.3, 0.9) * exp(-abs(fract(wz * 0.25 + wave * 0.1) - 0.5) / (fwZ * 0.3 + 0.01)) * 0.08;
    c = mix(c, water, sea);
    c += vec3(0.9, 0.6, 1.0) * exp(-abs(X + 11.0 + sin(wz * 0.3 + u_t) * 0.5) / (fwX * 2.0 + 0.08)) * 0.5 * wB;   // Schaumkante
  }
  // Wald: dunkler Moosboden neben der Straße
  float wF = zw(4.0, wz);
  if (wF > 0.01 && abs(X) > 6.0) c = mix(c, c * 0.35 + vec3(0.05, 0.06, 0.09) * (0.7 + 0.6 * fbm(vec2(X * 0.1, wz * 0.08))), wF * 0.85);
  // Wüste: Sand-Töne
  if (wD > 0.01 && abs(X) > 6.0) c = mix(c, c * 0.6 + vec3(0.25, 0.08, 0.16) * (0.6 + 0.6 * fbm(vec2(X * 0.05, wz * 0.03))), wD * 0.5);
  // Stadt: Gehweg
  if (wC > 0.01){
    float walk = smoothstep(5.8, 6.0, abs(X)) * smoothstep(11.5, 11.0, abs(X));
    float tile = exp(-abs(fract(wz / 2.5) - 0.5) * 2.5 / (fwZ * 0.4 + 0.02)) * 0.2;
    c = mix(c, vec3(0.10, 0.04, 0.14) + tile * u_c2 * 0.4, walk * wC);
  }
  // Lichtkegel der Laternen (Brücke, Stadt)
  float wL = max(wR, wC);
  if (wL > 0.01){
    float dl = length(vec2(abs(X) - 4.6, (fract(wz / 24.0 + 0.5) - 0.5) * 24.0) * vec2(1.0, 0.7));
    c += mix(vec3(1.0, 0.75, 0.5), u_c3, wC) * exp(-dl * 0.55) * 0.3 * wL;
  }
  // Tankstellen-Licht unter dem Dach
  if (abs(u_gev - 6.0) < 0.5){
    float inside = smoothstep(6.0, 7.0, X * u_gS) * smoothstep(14.5, 13.5, X * u_gS) * smoothstep(u_gW - 1.0, u_gW + 1.0, wz) * smoothstep(u_gW + 15.0, u_gW + 13.0, wz);
    c += vec3(1.0, 0.85, 0.65) * inside * 0.35;
  }
  return fog(c, Z);
}

// =================== QUADER (Gebäude, Vordach) ===================
// Rückgabe: (u entlang/quer, Höhe, Tiefe Z, Fläche 1=Seite zur Straße / 2=Vorderseite)
vec4 boxHit(vec2 uv, float s, float xin, float xout, float zf, float depth, float y0, float y1){
  vec4 none = vec4(0.0, 0.0, 1e9, 0.0);
  if (sign(uv.x) != s) return none;
  float ax = max(abs(uv.x), 1e-4);
  float Zs = xin / ax;
  if (Zs > max(zf, 0.3) && Zs < zf + depth){
    float yb = HZ + (y0 - CAMH) / Zs, yt = HZ + (y1 - CAMH) / Zs;
    if (uv.y > yb && uv.y < yt) return vec4(Zs - zf, y0 + (uv.y - yb) / (yt - yb) * (y1 - y0), Zs, 1.0);
  }
  if (zf > 0.3 && ax > xin / zf && ax < xout / zf){
    float yb = HZ + (y0 - CAMH) / zf, yt = HZ + (y1 - CAMH) / zf;
    if (uv.y > yb && uv.y < yt) return vec4(ax * zf - xin, y0 + (uv.y - yb) / (yt - yb) * (y1 - y0), zf, 2.0);
  }
  return none;
}
// Fassaden. u: Meter entlang der Straße (Seite) bzw. quer (Vorderseite), h: Höhe, L: Länge, H: Höhe, s: Seite
vec3 facade(float kind, float face, float u, float h, float L, float H, float s){
  // Lesrichtung für Schrift: Seitenwand (zur Straße) und Stirnwand (zu uns) sind gespiegelt
  float tx = (face < 1.5 ? s > 0.0 : s < 0.0) ? L - u : u;
  vec3 c = vec3(0.07, 0.02, 0.13);
  float beat = u_beat;
  if (kind < 0.5){                              // Wolkenkratzer
    vec2 w = vec2(u / 0.9, h / 1.1);
    float lit = step(0.62, h21(floor(w) + floor(L * 3.0))) * step(0.35, fract(w.x)) * step(0.4, fract(w.y));
    c = mix(vec3(0.10, 0.03, 0.18), vec3(0.04, 0.01, 0.09), h / max(H, 1.0));
    c += lit * mix(u_c3, u_c1, h21(floor(w.yy) + L)) * 0.45;
    c += u_c1 * exp(-(H - h) * 4.0) * 0.7;
    if (face < 1.5) c += u_c2 * exp(-u * 3.0) * 0.6;
    return c;
  }
  float pu = 0.55 + 0.9 * beat;                  // Neon pulsiert im Takt
  if (kind < 1.5){                              // Diner: Chrom unten, große warme Fenster, Neonband
    c = vec3(0.22, 0.10, 0.26);
    float win = step(0.9, h) * step(h, 2.5) * step(0.25, fract(u / 2.2));
    c = mix(c, mix(vec3(1.0, 0.80, 0.55), u_c3, 0.25), win * 0.9);
    c += (u_c2 * exp(-abs(h - 2.85) * 12.0) * 1.2 + u_c1 * exp(-abs(h - 0.6) * 18.0) * 0.8) * pu;
  } else if (kind < 2.5){                       // Tankstellen-Shop
    float win = step(0.6, h) * step(h, 2.4) * step(0.15, fract(u / 3.0)) * step(fract(u / 3.0), 0.9);
    c = mix(vec3(0.16, 0.08, 0.20), vec3(1.0, 0.9, 0.75), win * 0.85);
    c += u_c1 * exp(-abs(h - 2.9) * 10.0) * pu;
  } else if (kind < 3.5){                       // Motel: Türen, Fenster, Laubengang-Neon
    float m = mod(u, 3.75);
    float door = step(0.4, m) * step(m, 1.3) * step(h, 2.2);
    float win = step(1.8, m) * step(m, 3.2) * step(1.0, h) * step(h, 2.1);
    float lit = step(0.4, h11(floor(u / 3.75) + 3.0));
    c = vec3(0.20, 0.07, 0.22);
    c = mix(c, vec3(0.05, 0.01, 0.08), door);
    c += door * u_c3 * exp(-length(vec2(m - 0.85, h - 1.9)) * 18.0) * 2.0;             // Zimmernummer
    c = mix(c, mix(vec3(1.0, 0.7, 0.45), u_c2, 0.4) * (0.35 + 0.65 * lit), win);
    c += (u_c1 * exp(-abs(h - 2.6) * 14.0) * 1.1 + u_c2 * exp(-(H - h) * 8.0) * 0.6) * pu;
  } else if (kind < 4.5){                       // Werkstatt: Rolltore, eines offen
    c = vec3(0.14, 0.05, 0.18);
    float gate = floor(u / 5.0), gu = mod(u, 5.0);
    float isGate = step(0.6, gu) * step(gu, 4.4) * step(h, 3.5);
    float open = step(0.5, abs(gate - 1.0) < 0.5 ? 1.0 : 0.0);
    vec3 slats = vec3(0.25, 0.12, 0.30) * (0.7 + 0.3 * step(0.5, fract(h * 4.0)));
    vec3 inside = vec3(1.0, 0.85, 0.6) * (0.55 + 0.25 * smoothstep(0.0, 3.0, h));
    c = mix(c, mix(slats, inside, open), isGate);
    c += u_c3 * textBox(vec2(tx, h), vec2(L * 0.5, 4.15), L * 0.85, 0.75, 6.0) * 1.6 * pu + u_c2 * exp(-(H - h) * 8.0) * 0.5 * pu;
  } else if (kind < 5.5){                       // Casino: Lauflichter, große Fenster, Riesenschrift
    c = mix(vec3(0.22, 0.04, 0.20), vec3(0.08, 0.02, 0.18), h / H);
    float win = step(0.8, h) * step(h, 3.0) * step(0.2, fract(u / 2.4));
    c = mix(c, vec3(1.0, 0.8, 0.5), win * 0.85);
    for (int r = 0; r < 3; r++){
      float hy = r == 0 ? 0.35 : (r == 1 ? 3.35 : H - 0.35);
      float id = floor(u / 0.6);
      float chase = step(0.5, fract(id / 4.0 - u_t * 1.5));
      float bulb = exp(-length(vec2(fract(u / 0.6) - 0.5, (h - hy) / 0.6)) * 9.0);
      c += mix(u_c2, vec3(1.0, 0.9, 0.6), 0.4) * bulb * (0.3 + 1.4 * chase) * pu;
    }
    float t = textBox(vec2(tx, h), vec2(L * 0.5, 6.0), L * 0.9, 3.2, 7.0);
    c += mix(u_c1, vec3(1.0), 0.25) * t * (1.3 + 0.8 * beat);
  } else {                                      // Nightclub: dunkel, Neonröhren im Takt
    c = vec3(0.04, 0.01, 0.07);
    float tube = exp(-abs(fract(u / 2.2) - 0.5) * 2.2 / 0.05) * step(0.4, h) * step(h, H - 0.4);
    float k = mod(floor(u / 2.2), 3.0);
    vec3 tc = k < 0.5 ? u_c1 : (k < 1.5 ? u_c2 : u_c3);
    c += tc * tube * (0.35 + 1.3 * beat);
    float door = step(8.0, u) * step(u, 10.0) * step(h, 2.4);
    c = mix(c, u_c2 * 0.9, door);
    float t = textBox(vec2(tx, h), vec2(L * 0.5, 4.6), L * 0.6, 1.8, 8.0);
    c += mix(u_c1, vec3(1.0), 0.3) * t * (0.8 + 1.2 * beat);
  }
  return c;
}

// =================== FIGUREN AM RAND ===================
float palm(vec2 p, float seed, float aa){
  float H = 5.0 + 2.5 * h11(seed), lean = (h11(seed + 1.0) - 0.5) * 1.6;
  if (p.y < -0.2 || p.y > H + 2.5 || abs(p.x - lean) > 4.2) return 0.0;
  float t = clamp(p.y / H, 0.0, 1.0), cx = lean * t * t;
  float w = mix(0.22, 0.11, t) * (1.0 + 0.12 * step(0.5, fract(p.y * 2.2)));
  float m = smoothstep(w + aa, w - aa, abs(p.x - cx)) * step(p.y, H) * step(0.0, p.y);
  vec2 top = vec2(lean, H);
  for (int i = 0; i < 11; i++){
    float fi = float(i);
    float ang = -0.35 + (fi + 0.5) / 11.0 * (PI + 0.7) + (h11(seed + fi) - 0.5) * 0.3;
    float L = 2.6 + 1.0 * h11(seed * 3.0 + fi);
    vec2 dir = vec2(cos(ang) * 1.15, sin(ang) * 0.8);
    float droop = 0.55 + 0.45 * h11(seed + fi * 7.0);
    vec2 prev = top;
    for (int j = 1; j <= 6; j++){
      float s = float(j) / 6.0;
      vec2 cur = top + (dir * s - vec2(0.0, droop * s * s)) * L;
      vec2 dh = sdSegH(p, prev, cur);
      float u = (float(j - 1) + dh.y) / 6.0;
      float ww = max(0.36 * sin(PI * min(u * 1.15 + 0.08, 1.0)) * (0.22 + 0.78 * pow(abs(sin(u * PI * 10.0 + fi)), 0.8)), 0.05 * (1.0 - u));
      m = max(m, smoothstep(ww + aa, ww - aa, dh.x));
      prev = cur;
    }
  }
  return max(m, smoothstep(0.42 + aa, 0.42 - aa, length(p - top - vec2(0.0, -0.1))));
}
float pine(vec2 p, float seed, float aa){
  float H = 7.0 + 6.0 * h11(seed), W = H * (0.24 + 0.06 * h11(seed + 3.0));
  if (p.y < -0.2 || p.y > H + 0.4 || abs(p.x) > W * 1.15) return 0.0;
  float d = sdBox(p - vec2(0.0, 0.5), vec2(0.18, 0.55));
  for (int i = 0; i < 4; i++){
    float fi = float(i);
    float y0 = 0.7 + fi * (H - 0.7) * 0.2, h = (H - 0.7) * (0.42 - fi * 0.04), w = W * (1.0 - fi * 0.2);
    vec2 q = p - vec2(0.0, y0);
    float ww = w * (1.0 + 0.10 * sin(q.y * 9.0 + seed));                       // fransige Äste
    d = min(d, max(-q.y, (abs(q.x) * h + ww * q.y - ww * h) / sqrt(h * h + ww * ww)));
  }
  return smoothstep(aa, -aa, d);
}
float cactus(vec2 p, float seed, float aa){
  float H = 3.0 + 2.0 * h11(seed);
  if (p.y < -0.1 || p.y > H + 0.5 || abs(p.x) > 2.0) return 0.0;
  float d = sdSeg(p, vec2(0.0, 0.0), vec2(0.0, H)) - 0.32;
  float a1 = 0.8 + 1.2 * h11(seed + 1.0), a2 = 1.2 + 1.2 * h11(seed + 2.0);
  d = min(d, min(sdSeg(p, vec2(0.0, a1), vec2(-0.9, a1)), sdSeg(p, vec2(-0.9, a1), vec2(-0.9, a1 + 1.3))) - 0.24);
  d = min(d, min(sdSeg(p, vec2(0.0, a2), vec2(0.8, a2)), sdSeg(p, vec2(0.8, a2), vec2(0.8, a2 + 1.0))) - 0.22);
  return smoothstep(aa, -aa, d);
}
// Laterne: Mast, Ausleger Richtung Straße, leuchtender Kopf
vec4 lamp(vec2 p, float s, float aa, vec3 lc){
  if (p.y < -0.1 || p.y > 7.6 || abs(p.x) > 3.0) return vec4(0.0);
  float d = min(sdSeg(p, vec2(0.0), vec2(0.0, 6.8)) - 0.09, sdSeg(p, vec2(0.0, 6.8), vec2(-s * 1.7, 7.1)) - 0.06);
  float head = sdBox(p - vec2(-s * 1.75, 7.0), vec2(0.35, 0.09));
  vec3 c = vec3(0.04, 0.01, 0.07);
  float m = smoothstep(aa, -aa, min(d, head));
  c = mix(c, lc * 2.0, smoothstep(aa, -aa, head));
  c += lc * exp(-max(head, 0.0) / 0.35) * 0.8;
  return vec4(c, max(m, exp(-max(head, 0.0) / 0.35) * 0.0));
}

// =================== FAHRZEUGE ===================
vec4 carRear(vec2 p, vec3 neon, float lights, float aa, float kind, float hazard){
  if (abs(p.x) > 1.6 || p.y < -0.3 || p.y > 2.9) return vec4(0.0);
  float dBody, dCab, dWheel;
  if (kind < 0.5){
    dBody = sdTrap(p - vec2(0.0, 0.18), 1.0, 0.94, 0.48);
    dCab  = sdTrap(p - vec2(0.0, 0.64), 0.68, 0.40, 0.34);
    dWheel = sdBox(vec2(abs(p.x) - 0.78, p.y - 0.17), vec2(0.17, 0.17)) - 0.03;
  } else {
    dBody = sdBox(p - vec2(0.0, 1.42), vec2(0.98, 1.10)) - 0.10;
    dCab = 1e3;
    dWheel = sdBox(vec2(abs(p.x) - 0.72, p.y - 0.18), vec2(0.17, 0.18)) - 0.03;
  }
  float dAll = min(min(dBody, dCab), dWheel);
  float fill = smoothstep(aa, -aa, dAll);
  if (fill < 0.001 && dAll > 0.25) return vec4(0.0);
  vec3 c = mix(vec3(0.05, 0.02, 0.10), vec3(0.14, 0.05, 0.22), smoothstep(0.1, 0.7, p.y));
  c = mix(c, vec3(0.02, 0.0, 0.03), smoothstep(aa, -aa, dWheel));
  c += neon * exp(-abs(min(dBody, dCab)) / (aa * 1.5 + 0.015)) * 0.9;
  if (kind < 0.5){
    c += vec3(1.0, 0.6, 0.8) * smoothstep(0.02, 0.0, abs(p.y - 0.66)) * smoothstep(-0.05, -0.2, dBody) * 0.4;
    float dWin = sdTrap(p - vec2(0.0, 0.70), 0.56, 0.36, 0.24);
    c = mix(c, mix(vec3(0.25, 0.08, 0.30), vec3(0.03, 0.0, 0.05), step(0.5, fract(p.y * 22.0))), smoothstep(aa, -aa, dWin));
    float dTL = sdBox(p - vec2(0.0, 0.47), vec2(0.90, 0.06));
    float tl = smoothstep(aa, -aa, dTL) * mix(0.35, 1.0, step(0.12, fract(p.x * 3.2 + 0.5)));
    vec3 red = vec3(1.0, 0.07, 0.22);
    c = mix(c, red * (0.4 + 1.6 * lights), tl);
    c += red * exp(-max(dTL, 0.0) / 0.10) * lights * 0.9;
    c = mix(c, vec3(0.01, 0.0, 0.02), smoothstep(aa, -aa, sdBox(p - vec2(0.0, 0.30), vec2(0.22, 0.06))));
  } else {
    // Bus-Heck: zweifarbig wie die Seite, zwei Fenster, Leitern, Koffer auf dem Dach
    c = mix(c, mix(u_c1 * 0.4 + vec3(0.03), mix(vec3(0.55, 0.45, 0.6), u_c2, 0.2), step(1.35, p.y)), smoothstep(aa, -aa, dBody));
    c += neon * exp(-abs(dBody) / (aa * 1.5 + 0.015)) * 0.7;
    float dW = sdBox(vec2(abs(p.x) - 0.47, p.y - 1.95), vec2(0.34, 0.28)) - 0.05;
    c = mix(c, mix(vec3(0.15, 0.06, 0.25), vec3(0.6, 0.35, 0.6), smoothstep(1.7, 2.2, p.y)), smoothstep(aa, -aa, dW));
    float dCase = sdBox(p - vec2(-0.3, 2.70), vec2(0.5, 0.12)) - 0.03;
    c = mix(c, vec3(0.08, 0.02, 0.12), smoothstep(aa, -aa, dCase));
    c += u_c2 * exp(-abs(dCase) / 0.02) * 0.6;
    float dL = sdBox(vec2(abs(p.x) - 0.82, p.y - 0.75), vec2(0.09, 0.16));
    c = mix(c, vec3(1.0, 0.1, 0.2) * (0.5 + lights), smoothstep(aa, -aa, dL));
    c += vec3(1.0, 0.1, 0.2) * exp(-max(dL, 0.0) / 0.12) * lights * 0.6;
    fill = max(fill, smoothstep(aa, -aa, dCase));
  }
  if (hazard > 0.0){
    float dH = sdBox(vec2(abs(p.x) - 0.95, p.y - 0.47), vec2(0.07, 0.07));
    vec3 amber = vec3(1.0, 0.55, 0.05);
    c = mix(c, amber * (0.3 + 1.5 * hazard), smoothstep(aa, -aa, dH));
    c += amber * exp(-max(dH, 0.0) / 0.25) * hazard * 1.2;
    fill = max(fill, exp(-max(dH, 0.0) / 0.25) * hazard);
  }
  return vec4(c, fill);
}
// Sichtbare Seitenwand eines Fahrzeugs auf der Nachbarspur (macht es räumlich)
vec4 vehSide(vec2 uv, float xc, float w, float Zr, float L, float H, float kind, vec3 neon, float row){
  float plane = xc < 0.0 ? xc + w * 0.5 : xc - w * 0.5;
  if (uv.x * plane <= 0.0) return vec4(0.0);
  float Z = plane / uv.x;
  if (Z < max(Zr, 0.4) || Z > Zr + L) return vec4(0.0);
  float yb = HZ - CAMH / Z, yt = HZ + (H - CAMH) / Z;
  if (uv.y < yb || uv.y > yt) return vec4(0.0);
  float u = Z - Zr, h = (uv.y - yb) / (yt - yb) * H;
  float aa = Z * 2.0 / u_res.y * 1.5;
  vec3 c; float a;
  float r = kind < 0.5 ? 0.32 : 0.42;
  float dWheel = min(length(vec2(u - (kind < 0.5 ? 0.7 : 1.0), h - r)), length(vec2(u - L + (kind < 0.5 ? 0.75 : 1.1), h - r))) - r;
  if (kind < 0.5){                               // Keil-Sportwagen: flacher Körper + Kabine
    float body = step(0.22, h) * step(h, 0.66);
    float cabTop = 0.66 + 0.32 * smoothstep(2.1, 1.5, u);
    float cab = step(0.66, h) * step(h, cabTop) * step(u, 2.1);
    a = max(max(body, cab), smoothstep(aa, -aa, dWheel));
    c = mix(vec3(0.06, 0.02, 0.12), vec3(0.16, 0.06, 0.25), smoothstep(0.2, 0.8, h));
    c = mix(c, vec3(0.22, 0.09, 0.32), cab * step(0.71, h) * step(h, cabTop - 0.05) * step(0.15, u) * step(u, 1.7));   // Seitenfenster
    c += neon * exp(-abs(h - 0.55) / 0.03) * 0.9 * body;                      // Seitenstreifen
    c += neon * exp(-abs(h - 0.66) / 0.02) * 0.4 * body;
    if (row >= 0.0) c = mix(c, vec3(1.0), textBox(vec2(u, h), vec2(L * 0.42, 0.42), L * 0.62, 0.2, row) * 0.95);
  } else {                                       // Band-Bus: zweifarbig, Fenster, Bandname
    float roofR = 0.45;
    float corner = length(max(vec2(u - (L - roofR), h - (H - roofR)), 0.0)) - roofR;
    a = max(step(0.35, h) * step(corner, 0.0), smoothstep(aa, -aa, dWheel));
    c = mix(u_c1 * 0.4 + vec3(0.04), mix(vec3(0.55, 0.45, 0.6), u_c2, 0.2), step(1.35, h));
    float win = step(1.62, h) * step(h, 2.25) * step(0.35, fract(u / 1.25)) * step(u, L - 0.3);
    c = mix(c, mix(vec3(0.15, 0.06, 0.25), vec3(0.6, 0.35, 0.6), smoothstep(1.62, 2.25, h)), win);
    c += neon * exp(-abs(h - 1.35) / 0.03) * 0.8;
    float t = textBox(vec2(u, h), vec2(L * 0.5, 0.85), L - 1.2, 0.55, R_ARTIST);
    float t2 = textBox(vec2(u, h), vec2(L * 0.5, 0.48), L * 0.45, 0.22, 10.0);
    c = mix(c, mix(u_c2, vec3(1.0), 0.3) * 1.6, max(t, t2 * 0.9));
  }
  c = mix(c, vec3(0.02, 0.0, 0.03), smoothstep(aa, -aa, dWheel));
  c += neon * exp(-abs(dWheel) / 0.03) * 0.3;
  return vec4(fog(c, Z), a);
}
vec4 vehTop(vec2 uv, float xc, float Zr, float L, float sc, vec3 neon){
  if (uv.y >= HZ || Zr < 0.4) return vec4(0.0);
  float dy = HZ - uv.y;
  float hr = 0.98 * sc, hd = 0.66 * sc, cab = 1.5 * sc;
  float Zr0 = (CAMH - hr) / dy, ur = Zr0 - Zr, xr = uv.x * Zr0 - xc;      // Dachebene
  float wr = mix(0.40, 0.50, clamp(ur / cab, 0.0, 1.0)) * sc;
  float e = Zr0 * 2.0 / u_res.y * 1.5;
  if (ur > 0.0 && ur < cab && abs(xr) < wr){
    vec3 c = mix(vec3(0.14, 0.06, 0.24), vec3(0.09, 0.03, 0.16), ur / cab);
    c += neon * exp(-(wr - abs(xr)) / (e + 0.02)) * 0.7 + neon * exp(-(cab - ur) / (e * 2.0 + 0.03)) * 0.3;
    return vec4(fog(c, Zr0), 1.0);
  }
  float Zd = (CAMH - hd) / dy, ud = Zd - Zr, xd = uv.x * Zd - xc;         // Kofferraum / Motorhaube
  float wd = 0.94 * sc;
  if (ud > 0.0 && ud < L && abs(xd) < wd){
    float inCab = step(ud, cab + 0.6 * sc) * step(abs(xd), 0.62 * sc);
    vec3 c = mix(vec3(0.10, 0.04, 0.18), vec3(0.06, 0.02, 0.12), ud / L);
    c = mix(c, vec3(0.22, 0.09, 0.32), inCab);                             // Scheiben rund um die Kabine
    c += neon * exp(-(wd - abs(xd)) / (e + 0.02)) * 0.8 + neon * exp(-(L - ud) / (e * 2.0 + 0.03)) * 0.4;
    c += vec3(1.0, 0.6, 0.8) * exp(-abs(xd) / (0.05 * sc)) * 0.06 * (1.0 - inCab);   // Glanz auf der Haube
    return vec4(fog(c, Zd), 1.0);
  }
  return vec4(0.0);
}
// Straßenschild (Vorbote): Symbol links, zwei Textzeilen rechts
vec3 roadSign(vec3 col, vec2 uv, float X, float Z, float icon, float rowA, float rowB, inout float Zp){
  if (Z < 0.4 || Z > Zp + 1.0) return col;
  vec2 p = (uv - vec2(X / Z, HZ - CAMH / Z)) * Z;
  float W = 7.6, H = 2.5, elev = 2.8;                                 // größer = besser lesbar im Vorbeifahren
  if (abs(p.x) > W || p.y < 0.0 || p.y > elev + H * 2.0) return col;
  float aa = Z * 2.0 / u_res.y;
  for (int i = 0; i < 2; i++){
    float d = abs(p.x - (i == 0 ? -2.6 : 2.6)) - 0.1;
    col = mix(col, fog(vec3(0.05, 0.01, 0.08), Z), smoothstep(aa, -aa, d) * step(p.y, elev));
  }
  vec2 c0 = vec2(0.0, elev + H * 0.5);
  float fr = sdBox(p - c0, vec2(W * 0.5, H * 0.5) - 0.15) - 0.15;
  float inside = smoothstep(aa, -aa, fr);
  vec2 iq = (p - vec2(-W * 0.5 + 0.15, elev + 0.1)) / (H - 0.2);
  float ic = iconAt(iq, icon);
  float t1 = textBox(p, vec2(H * 0.42, elev + H * (rowB < 0.0 ? 0.5 : 0.65)), W - H - 0.2, H * (rowB < 0.0 ? 0.62 : 0.46), rowA);
  float t2 = rowB < 0.0 ? 0.0 : textBox(p, vec2(H * 0.42, elev + H * 0.26), W - H - 0.4, H * 0.32, rowB);
  vec3 face = vec3(0.04, 0.02, 0.12) + mix(u_c1, vec3(1.0), 0.25) * ic * 1.3 + mix(u_c3, vec3(1.0), 0.6) * t1 * 1.5 + mix(u_c2, vec3(1.0), 0.35) * t2 * 1.3;
  col = mix(col, fog(face, Z), inside);
  return col + u_c2 * exp(-abs(fr) / (aa + 0.025)) * 0.9 * (1.0 - fogK(Z));
}
vec3 putCar(vec3 col, vec2 uv, float X, float Z, vec3 neon, float lights, float kind, float hazard, float under, float sc){
  if (Z < 0.4) return col;
  vec2 base = vec2(X / Z, HZ - CAMH / Z);
  vec2 p = (uv - base) * Z / sc;
  float aa = Z / sc * 2.0 / u_res.y;
  if (under > 0.0) col += neon * exp(-length(vec2(p.x / 1.3, p.y * 4.0)) * 2.2) * under * 0.9 * step(p.y, 0.25);
  vec4 c = carRear(p, neon, lights, aa, kind, hazard);
  c.rgb = fog(c.rgb, Z);
  return mix(col, c.rgb, clamp(c.a, 0.0, 1.0));
}

// =================== SCHILDER ===================
vec3 pole(vec3 col, vec2 uv, float X, float Z, float top, float wdt, inout float Zp){
  if (Z < 0.4 || Z > Zp) return col;
  vec2 p = (uv - vec2(X / Z, HZ - CAMH / Z)) * Z;
  float aa = Z * 2.0 / u_res.y;
  float m = smoothstep(wdt + aa, wdt - aa, abs(p.x)) * step(0.0, p.y) * step(p.y, top);
  if (m > 0.5) Zp = min(Zp, Z);
  return mix(col, fog(vec3(0.05, 0.01, 0.08), Z), m);
}
vec3 panel(vec3 col, vec2 uv, float X, float Z, float W, float H, float elev, float rowA, float rowB, vec3 neon, vec3 tcol, float flick, inout float Zp){
  if (Z < 0.4 || Z > Zp + 1.0) return col;
  vec2 p = (uv - vec2(X / Z, HZ - CAMH / Z)) * Z;
  if (abs(p.x) > W * 1.6 || p.y < elev - H || p.y > elev + H * 2.2) return col;    // nur in der Nähe des Schildes etwas tun
  float aa = Z * 2.0 / u_res.y;
  vec2 c0 = vec2(0.0, elev + H * 0.5);
  float frame = sdBox(p - c0, vec2(W * 0.5, H * 0.5));
  float inside = smoothstep(aa, -aa, frame);
  float t = rowB < 0.0 ? textBox(p, c0, W * 0.92, H * 0.8, rowA) : textBox(p, c0 + vec2(0.0, H * 0.18), W * 0.92, H * 0.48, rowA);
  float t2 = rowB < 0.0 ? 0.0 : textBox(p, c0 - vec2(0.0, H * 0.27), W * 0.8, H * 0.3, rowB);
  vec3 face = vec3(0.03, 0.0, 0.06) + mix(tcol, vec3(1.0), 0.3) * t * 1.5 * flick + mix(neon, vec3(1.0), 0.3) * t2 * 1.3 * flick;
  vec3 glow = neon * exp(-abs(frame) / (aa + 0.03)) * 0.9 + neon * exp(-length((p - c0) / vec2(W, H)) * 2.5) * 0.12 * flick;
  col = mix(col, fog(face, Z), inside);
  if (inside > 0.5) Zp = min(Zp, Z);
  return col + glow * (1.0 - fogK(Z));
}
// Ortsschild im Neon-Stil: dunkles Glas, doppelte Leuchtkante, Ortsname + „Kreis: Quelle“
vec3 townSign(vec3 col, vec2 uv, float X, float Z, float rA, float rB, float leave, inout float Zp){
  if (Z < 0.4 || Z > Zp + 1.0) return col;
  vec2 p = (uv - vec2(X / Z, HZ - CAMH / Z)) * Z;
  float W = 5.4, H = 2.2, elev = 2.0;
  if (abs(p.x) > W * 1.2 || p.y < 0.0 || p.y > elev + H * 1.8) return col;
  float aa = Z * 2.0 / u_res.y;
  for (int i = 0; i < 2; i++){
    float d = abs(p.x - (i == 0 ? -1.7 : 1.7)) - 0.08;
    col = mix(col, fog(vec3(0.05, 0.01, 0.08), Z), smoothstep(aa, -aa, d) * step(p.y, elev));
  }
  vec2 c0 = vec2(0.0, elev + H * 0.5);
  float fr = sdBox(p - c0, vec2(W * 0.5, H * 0.5) - 0.2) - 0.2;
  float inside = smoothstep(aa, -aa, fr);
  float t1 = textBox(p, c0 + vec2(0.0, H * 0.13), W * 0.84, H * 0.48, rA);
  float t2 = textBox(p, c0 - vec2(0.0, H * 0.29), W * 0.76, H * 0.2, rB);
  float pu = 0.85 + 0.3 * u_beat;
  vec3 face = vec3(0.03, 0.01, 0.07) + u_c1 * 0.04;
  face += u_c1 * exp(-abs(fr + 0.08) / (aa + 0.025)) * 1.3 * pu;          // äußere Leuchtröhre
  face += u_c2 * exp(-abs(fr + 0.26) / (aa + 0.012)) * 0.7;               // innere dünne Linie
  vec3 nameC = leave > 0.5 ? mix(u_c1, vec3(0.6), 0.5) * 0.8 : mix(u_c1, vec3(1.0), 0.4);    // Ausgang: Name gedimmt
  face += nameC * t1 * 1.5 * pu + mix(u_c3, vec3(1.0), 0.2) * t2 * 1.1;
  if (leave > 0.5){                                                       // roter Neonbalken quer über den Namen
    vec2 q = p - (c0 + vec2(0.0, H * 0.13));
    float dS = abs(q.y + q.x * 0.36) - 0.06;
    float onSign = step(abs(q.x), W * 0.46);
    face += vec3(1.0, 0.12, 0.25) * (smoothstep(aa, -aa, dS) * 1.6 + exp(-max(dS, 0.0) / 0.1) * 0.5) * onSign;
  }
  col = mix(col, fog(face, Z), inside);
  if (inside > 0.5) Zp = min(Zp, Z);
  return col + u_c1 * exp(-abs(fr) / (aa + 0.09)) * 0.28 * pu * (1.0 - fogK(Z));
}
// Klebeplakate hinter den Graffiti: eingerissene Kanten, Halbtonraster, große Schriftzeichen (Kanji)
vec3 posters(vec3 c, float x, float h, float k, float s, float lit){
  for (int i = 0; i < 4; i++){
    float fi = float(i), sd = k * 7.0 + fi * 3.1 + s * 11.0;
    vec2 pc = vec2((h11(sd) - 0.5) * 19.0, 1.7 + h11(sd + 1.0) * 3.2);
    vec2 ps = vec2(1.3 + h11(sd + 2.0) * 2.0, 0.9 + h11(sd + 3.0) * 1.4);
    float rot = (h11(sd + 4.0) - 0.5) * 0.22;
    vec2 q = vec2(x, h) - pc; q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * q;
    float d = sdBox(q, ps) + (noise2(q * 5.0 + sd) - 0.5) * 0.22;
    if (d < 0.0){
      float kind = h11(sd + 5.0);
      vec3 base = kind < 0.4 ? u_c1 : (kind < 0.65 ? vec3(1.0, 0.55, 0.08) : (kind < 0.85 ? vec3(0.88, 0.84, 0.9) : u_c2));
      vec3 pcol = base * 0.8;
      float dots = smoothstep(0.36, 0.24, length(fract(q * 8.0) - 0.5));
      pcol = mix(pcol, pcol * 0.45, dots * step(0.45, h11(sd + 6.0)) * smoothstep(-ps.y, ps.y, q.y));
      vec2 kq = vec2(q.x / (ps.x * 1.9) + 0.5, q.y / (ps.x * 1.9 / 2.56) + 0.5);
      float kt = kanjiAt(kq, 36.0 + mod(fi + k, 4.0));
      vec3 ink = kind < 0.65 ? vec3(0.05, 0.01, 0.07) : u_c1;
      pcol = mix(pcol, ink, kt * 0.95);
      pcol *= 0.7 + 0.4 * noise2(q * 2.5 + sd);                                    // Abnutzung
      c = mix(c, pcol * lit, 0.94);
    }
  }
  return c;
}
// Graffiti an der Tunnelwand: 5 Stücke, abwechselnd links/rechts; dicke Buchstaben mit Kontur, Farbverlauf,
// Glanzkante, Schlagschatten, Farbnasen und Spritzern (in der Textur), darunter ein Aufkleber mit der Quelle
vec3 graffiti(vec3 c, float u, float h, float s, float lit){
  float old = smoothstep(0.6, 0.75, fbm(vec2(u * 0.11 + s * 7.0, h * 0.3)));             // alte, verblasste Farbschichten überall
  c = mix(c, mix(u_c1, mix(u_c2, vec3(1.0, 0.5, 0.1), step(0.6, noise2(vec2(u * 0.03, 9.0)))), step(0.5, noise2(vec2(u * 0.05, 3.0)))) * 0.32 * lit, old * 0.55);
  float k = floor((u - 30.0) / 40.0 + 0.5);
  if (k < 0.0 || k > 4.0) return c;
  float side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
  if (side != s) return c;
  float uc = 30.0 + k * 40.0;
  float x = s > 0.0 ? (uc - u) : (u - uc);
  if (abs(x) > 13.0) return c;
  c = posters(c, x, h, k, s, lit);
  vec3 cA = mod(k, 3.0) < 0.5 ? u_c1 : (mod(k, 3.0) < 1.5 ? u_c2 : vec3(1.0, 0.5, 0.1));
  vec3 cB = mod(k, 3.0) < 0.5 ? vec3(1.0, 0.55, 0.12) : (mod(k, 3.0) < 1.5 ? u_c1 : u_c2);
  vec2 P = vec2(x, h), C = vec2(0.0, 3.4);
  vec2 g = textRG(P, C, 19.0, 2.4, 23.0 + k);
  float shadow = textRG(P + vec2(-0.16, 0.13), C, 19.0, 2.4, 23.0 + k).y;
  float shifted = textRG(P + vec2(0.05, -0.06), C, 19.0, 2.4, 23.0 + k).x;
  vec3 fillC = mix(cB, cA, smoothstep(2.5, 4.6, h)) * (0.85 + 0.3 * noise2(P * 5.0));
  fillC = mix(fillC, vec3(1.0), step(0.86, noise2(P * 16.0)) * 0.25);                     // Sprühpunkte
  c = mix(c, vec3(0.0), shadow * 0.55);
  c = mix(c, vec3(0.03, 0.0, 0.05) + cA * 0.08, g.y);
  c = mix(c, fillC * 1.25 * lit, g.x);
  c += vec3(1.0) * clamp(g.x - shifted, 0.0, 1.0) * 0.6 * lit;                            // Glanzkante
  c += cA * exp(-length(vec2(x / 10.0, (h - 3.4) / 1.8)) * 3.0) * 0.07;                    // Sprühnebel
  // Aufkleber mit der Quelle (leicht schräg)
  vec2 sq = P - vec2(s > 0.0 ? 4.0 : -4.0, 1.5);
  sq = mat2(cos(0.06), -sin(0.06), sin(0.06), cos(0.06)) * sq;
  float sdS = sdBox(sq, vec2(3.3, 0.38)) - 0.05;
  if (sdS < 0.0){
    float tx = textBox(sq, vec2(0.0), 6.2, 0.56, 28.0 + k);
    c = mix(vec3(0.92, 0.88, 0.9) * lit * 0.85, vec3(0.06, 0.01, 0.08), tx);
  }
  return c;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * 2.0;
  float px = 2.0 / u_res.y;
  vec3 col; float Zpix = 1e9, gX = 0.0, gWZ = 0.0;
  if (uv.y >= HZ) col = backdrop(uv);
  else {
    float Zg; col = ground(uv, Zg, gX, gWZ); Zpix = Zg;
    if (u_rain > 0.01 && u_q > 0.7){                                    // nasse Straße spiegelt Himmel, Sonne, Neon (nicht in Light)
      // Spiegelung in die Länge gezogen (nasser Asphalt): nur der horizontnahe Himmel, vertikal gestreckt
      float dyr = HZ - uv.y;
      vec3 refl = backdrop(vec2(uv.x + sin(uv.y * 90.0 + u_t * 3.0) * 0.004, HZ + 0.004 + dyr * 0.22));
      col += refl * 0.28 * u_rain * exp(-dyr * 2.5);
    }
  }
  col += vec3(1.0, 0.35, 0.6) * exp(-abs(uv.y - HZ) / (px * 2.5)) * 0.5 * (1.0 - 0.6 * u_rain);
  float sev = floor(u_sev + 0.5), st = u_sT;

  // ---- Himmels-Ereignisse ----
  if (sev == 1.0){                                                      // Sternschnuppe
    vec2 a = vec2(-1.2 + 2.2 * st, 0.95 - 0.35 * st), b = a - vec2(0.35, -0.12) * 0.6;
    float tt = clamp(dot(uv - b, a - b) / dot(a - b, a - b), 0.0, 1.0);
    col += vec3(0.9, 0.95, 1.0) * exp(-sdSeg(uv, a, b) / (px * 2.0)) * tt * sin(PI * st) * 1.2;
  }
  if (sev == 2.0 && uv.y > HZ){                                         // Polarlicht in Cover-Farben
    float env = smoothstep(0.0, 0.15, st) * smoothstep(1.0, 0.8, st);
    float yy = uv.y - (HZ + 0.55);
    float curtain = exp(-yy * yy * 9.0) * (0.5 + 0.5 * sin(uv.x * 3.0 + u_t * 0.25 + sin(uv.x * 7.0 + u_t * 0.18) * 1.5));
    float rays = 0.6 + 0.4 * sin(uv.x * 60.0 + sin(uv.x * 9.0 + u_t * 0.3) * 4.0);
    col += mix(u_c3, u_c2, smoothstep(-0.2, 0.25, yy)) * curtain * rays * env * 0.55;
  }
  if (sev == 3.0){                                                      // Delfin: Kopf voran aus dem Meer
    float side = u_zA == 3.0 ? 1.0 : -1.0;                              // Brücke: rechts, Strand: links (Meer)
    float y0 = HZ - 0.08, x0 = 1.15 * side;
    float dir = -side;                                                  // springt Richtung Bildmitte
    float sx = mix(-0.17, 0.17, st) * dir;
    vec2 pos = vec2(x0 + sx, y0 + 0.13 * (1.0 - pow(2.0 * st - 1.0, 2.0)));
    vec2 vel = vec2(0.34 * dir, 0.13 * 4.0 * (1.0 - 2.0 * st));
    vec2 fx = normalize(vel), fy = vec2(-fx.y, fx.x);
    if (dir < 0.0) fy = -fy;                                            // Rücken bleibt oben
    vec2 q = vec2(dot(uv - pos, fx), dot(uv - pos, fy));
    float L = 0.17, xx = q.x / L;                                        // +0,5 = Kopf (vorne), -0,5 = Schwanz
    float cy = -0.30 * L * xx * xx;
    float prof = xx > 0.0 ? pow(max(0.0, 1.0 - pow(xx / 0.52, 2.0)), 0.65) : pow(max(0.0, 1.0 + xx / 0.5), 1.2);
    float thick = L * 0.13 * prof + L * 0.012;
    float dBody = max(abs(q.y - cy) - thick, max(xx - 0.52, -xx - 0.55)) - L * 0.006;
    float dBeak = length((q - vec2(0.50 * L, cy - 0.03 * L)) / vec2(1.0, 0.6)) - L * 0.05;   // kurze, runde Schnauze
    float dFin = sdSeg(q, vec2(0.02 * L, cy + thick * 0.85), vec2(-0.10 * L, cy + thick + L * 0.13)) - L * 0.025;
    vec2 tq = q - vec2(-0.55 * L, -0.30 * L * 0.3);
    float dTail = min(sdSeg(tq, vec2(0.0), vec2(-0.08 * L, 0.09 * L)), sdSeg(tq, vec2(0.0), vec2(-0.08 * L, -0.09 * L))) - L * 0.028;
    float dd = min(min(dBody, dBeak), min(dFin, dTail));
    float above = smoothstep(y0 - px, y0 + px, uv.y);
    col = mix(col, vec3(0.08, 0.02, 0.16), smoothstep(px, -px, dd) * above);
    col += mix(u_c1, vec3(1.0, 0.5, 0.85), 0.5) * exp(-abs(dd) / (px * 1.4)) * 0.7 * above;
    for (int k = 0; k < 2; k++){
      float xe = x0 + (k == 0 ? -0.17 : 0.17) * dir, te = k == 0 ? st : 1.0 - st;
      float ring = abs(length((uv - vec2(xe, y0)) * vec2(1.0, 4.0)) - te * 0.12);
      col += vec3(0.9, 0.7, 1.0) * exp(-ring / (px * 1.5)) * smoothstep(0.35, 0.0, te) * step(uv.y, y0 + 0.01);
    }
  }
  if (sev == 4.0){                                                      // UFO über der Wüste
    float env = smoothstep(0.0, 0.1, st) * smoothstep(1.0, 0.9, st);
    vec2 pos = vec2(mix(0.95, -0.95, st) + 0.03 * sin(u_t * 2.0), HZ + 0.20 + 0.015 * sin(u_t * 1.3));
    vec2 q = uv - pos;
    float beamOn = smoothstep(0.3, 0.4, st) * smoothstep(0.75, 0.65, st);
    float beam = step(q.y, 0.0) * step(HZ - 0.03, uv.y) * smoothstep(0.02 + 0.25 * (-q.y), 0.0, abs(q.x)) * beamOn;
    col += mix(u_c2, vec3(0.8, 1.0, 0.9), 0.5) * beam * 0.35 * env;
    float dDisk = length(q / vec2(0.085, 0.018)) - 1.0;
    float dDome = length((q - vec2(0.0, 0.012)) / vec2(0.035, 0.03)) - 1.0;
    float body = smoothstep(0.08, -0.08, min(dDisk, dDome));
    // Kuh: steht unter dem UFO und schwebt im Strahl nach oben
    {
      float ground = HZ - 0.028;
      float lift = smoothstep(0.42, 0.68, st);
      float vis = 1.0 - smoothstep(0.66, 0.70, st);
      vec2 cp = vec2(pos.x, mix(ground, pos.y - 0.01, lift));
      float ang = lift * 2.5 * sin(u_t * 1.5);
      vec2 kq = uv - cp; kq = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * kq;
      kq /= mix(1.0, 0.55, lift);
      float dC = sdBox(kq - vec2(0.0, 0.010), vec2(0.016, 0.006)) - 0.002;
      dC = min(dC, sdBox(kq - vec2(0.020, 0.014), vec2(0.005, 0.004)) - 0.0015);
      for (int i = 0; i < 4; i++){ float lx = -0.012 + float(i) * 0.008; dC = min(dC, sdBox(kq - vec2(lx, 0.002), vec2(0.0015, 0.004))); }
      float cm = smoothstep(px * 0.7, -px * 0.7, dC) * vis * env * step(0.25, st);
      col = mix(col, vec3(0.06, 0.02, 0.10), cm);
      col += mix(u_c2, vec3(1.0), 0.4) * exp(-abs(dC) / (px * 1.2)) * 0.6 * vis * env * step(0.25, st) * (0.4 + beamOn);
    }
    col = mix(col, vec3(0.10, 0.05, 0.18), body * env);
    col += u_c3 * exp(-abs(min(dDisk, dDome)) * 18.0) * 0.5 * env;
    for (int i = 0; i < 5; i++){
      float fi = float(i);
      float lit = step(0.5, fract(u_t * 2.0 - fi * 0.2));
      col += (mod(fi, 2.0) < 0.5 ? u_c1 : u_c2) * exp(-length(q - vec2((fi - 2.0) * 0.032, -0.004)) / 0.004) * (0.3 + lit) * env;
    }
  }

  // ---- Wolkenkratzer in der Stadt (nur dort, wo die Stadt in der Welt beginnt) ----
  {
    float s = sign(uv.x), ax = max(abs(uv.x), 1e-3);
    float zmin = 12.0 / ax;
    float c0 = floor((zmin + u_z) / 20.0) - 1.0;
    for (int k = 0; k < 6; k++){
      float cell = c0 + float(k);
      float zfW = cell * 20.0 + (s > 0.0 ? 10.0 : 0.0);
      float wc = zw(2.0, zfW + 5.0);
      if (wc < 0.5 || h11(cell * 3.1 + s) < 0.22) continue;
      if (u_gL > 0.0 && s == u_gS && zfW + 11.0 > u_gW - 14.0 && zfW < u_gW + u_gL + 12.0) continue;   // Platz für Schild/Gebäude
      if (u_hW > 0.0 && s == u_hS && zfW + 11.0 > u_hW - 6.0 && zfW < u_hW + 6.0) continue;
      float H = 12.0 + 30.0 * h11(cell * 1.7 + s);
      vec4 b = boxHit(uv, s, 12.0, 23.0, zfW - u_z, 11.0, 0.0, H);
      if (b.z < Zpix){ col = fog(facade(0.0, b.w, b.x, b.y, 11.0 + cell, H, s), b.z); Zpix = b.z; break; }
    }
  }
  // ---- Gebäude-Ereignis am Rand ----
  float gev = floor(u_gev + 0.5), gS = u_gS, gZ = u_gW - u_z;
  if (gev == 3.0 || gev >= 6.0 && gev <= 10.0){
    float xin = 9.0, D = 7.0, L = u_gL, H = 3.6, zoff = 0.0;
    if (gev == 6.0){ xin = 15.0; D = 8.0; H = 3.4; zoff = 4.0; L = 10.0; }
    if (gev == 7.0){ xin = 10.0; D = 6.0; H = 3.4; }
    if (gev == 8.0){ xin = 9.5; D = 8.0; H = 4.8; }
    if (gev == 9.0){ xin = 10.0; D = 12.0; H = 9.0; }
    if (gev == 10.0){ xin = 9.5; D = 9.0; H = 6.0; }
    float kind = gev == 3.0 ? 1.0 : gev - 4.0;                          // Diner 1, Tankstelle 2, Motel 3, Werkstatt 4, Casino 5, Club 6
    vec4 b = boxHit(uv, gS, xin, xin + D, gZ + zoff, L, 0.0, H);
    if (b.z < Zpix){ col = fog(facade(kind, b.w, b.x, b.y, b.w > 1.5 ? D : L, H, gS), b.z); Zpix = b.z; }
    if (gev == 6.0){                                                    // Tankstelle: Vordach, Säulen, Zapfsäulen
      vec4 cb = boxHit(uv, gS, 6.4, 14.0, gZ, 14.0, 3.6, 4.3);
      if (cb.z < Zpix){ col = fog(vec3(0.85, 0.82, 0.9) * 0.35 + u_c1 * exp(-abs(cb.y - 4.15) * 20.0) * 1.3 + u_c2 * exp(-abs(cb.y - 3.75) * 20.0) * 0.8, cb.z); Zpix = cb.z; }
      for (int i = 1; i >= 0; i--){
        float pz = gZ + 3.0 + float(i) * 8.0;
        col = pole(col, uv, gS * 7.0, pz, 3.6, 0.18, Zpix);
        if (pz > 0.4 && pz < Zpix){
          vec2 p = (uv - vec2(gS * 9.6 / pz, HZ - CAMH / pz)) * pz;
          float aa = pz * px;
          float dP = sdBox(p - vec2(0.0, 0.75), vec2(0.38, 0.75));
          col = mix(col, fog(vec3(0.12, 0.04, 0.18), pz), smoothstep(aa, -aa, dP));
          col += fog(u_c3, pz) * smoothstep(aa, -aa, sdBox(p - vec2(0.0, 1.05), vec2(0.22, 0.18))) * 1.2;
          col += u_c1 * exp(-abs(dP) / (aa + 0.03)) * 0.5;
        }
      }
      col = pole(col, uv, gS * 6.8, gZ - 3.0, 7.6, 0.13, Zpix);
      col = panel(col, uv, gS * 6.8, gZ - 3.0, 5.2, 1.3, 6.3, 4.0, -1.0, u_c1, u_c1, 0.7 + 0.5 * u_beat, Zpix);
      col = panel(col, uv, gS * 6.8, gZ - 3.0, 4.2, 1.1, 5.0, 5.0, -1.0, u_c3, u_c3, 1.0, Zpix);
    }
    if (gev == 3.0){
      float fl = 0.85 + 0.15 * step(0.08, fract(u_t * 1.7));
      col = pole(col, uv, gS * 7.8, gZ - 2.0, 5.9, 0.12, Zpix);
      col = panel(col, uv, gS * 7.8, gZ - 2.0, 5.6, 1.4, 4.6, 0.0, -1.0, u_c2, u_c2, fl * (0.7 + 0.5 * u_beat), Zpix);
      col = panel(col, uv, gS * 7.8, gZ - 2.0, 3.6, 1.0, 3.3, 1.0, -1.0, u_c1, u_c1, 1.0, Zpix);
    }
    if (gev == 7.0){
      float blink = 0.25 + 0.75 * step(0.35, fract(u_t * 0.8));
      col = pole(col, uv, gS * 8.0, gZ - 3.0, 7.7, 0.14, Zpix);
      col = panel(col, uv, gS * 8.0, gZ - 3.0, 5.6, 1.7, 6.0, 2.0, -1.0, u_c1, u_c1, 0.7 + 0.5 * u_beat, Zpix);
      col = panel(col, uv, gS * 8.0, gZ - 3.0, 4.6, 1.1, 4.7, 3.0, -1.0, u_c2, u_c2, blink, Zpix);
    }
    if (gev == 8.0){                                                    // Reifenstapel vor der Werkstatt
      float pz = gZ - 1.5;
      if (pz > 0.4 && pz < Zpix){
        vec2 p = (uv - vec2(gS * 8.2 / pz, HZ - CAMH / pz)) * pz;
        float aa = pz * px, d = 1e3;
        for (int i = 0; i < 3; i++) d = min(d, sdBox(p - vec2(0.0, 0.18 + float(i) * 0.36), vec2(0.42, 0.16)) - 0.02);
        col = mix(col, fog(vec3(0.03, 0.01, 0.05), pz), smoothstep(aa, -aa, d));
        col += u_c2 * exp(-abs(d) / (aa + 0.02)) * 0.4;
      }
    }
    if (gev == 9.0){
      col = pole(col, uv, gS * 8.0, gZ - 4.0, 9.0, 0.2, Zpix);
      col = panel(col, uv, gS * 8.0, gZ - 4.0, 6.5, 2.2, 7.0, 12.0, -1.0, u_c2, u_c1, 0.7 + 0.5 * u_beat, Zpix);
    }
  }
  // ---- Brückengeländer ----
  {
    float ax = max(abs(uv.x), 1e-4), Zr = 6.2 / ax, wzr = Zr + u_z;
    if (Zr < Zpix && zw(3.0, wzr) > 0.5){
      float yb = HZ - CAMH / Zr, h = (uv.y - yb) * Zr;
      if (h > 0.0 && h < 1.05){
        float fz = fwidth(wzr);
        float post = smoothstep(0.05 + fz, 0.05, abs(fract(wzr / 2.5) - 0.5) * 2.5);
        float rail = smoothstep(0.08, 0.0, abs(h - 1.0)) + smoothstep(0.05, 0.0, abs(h - 0.5)) * 0.7;
        float m = max(post, rail);
        col = mix(col, fog(vec3(0.06, 0.02, 0.10) + u_c2 * rail * 0.9, Zr), m);
      }
    }
  }

  // ---- Palmen, Kakteen, Laternen (fest in der Welt, Lücken bei Gebäuden) ----
  // Wald: dichte Nadelbäume in vier Reihen bis weit hinein
  if (u_forest > 0.5){
    for (int row = 3; row >= 0; row--){
      float SP = row == 0 ? 4.5 : (row == 1 ? 5.0 : (row == 2 ? 6.0 : 7.5));
      float X0 = row == 0 ? 7.6 : (row == 1 ? 11.0 : (row == 2 ? 16.0 : 25.0)), XR = row == 0 ? 3.0 : (row == 1 ? 5.0 : (row == 2 ? 9.0 : 22.0));
      int K = int(float(row == 0 ? 30 : (row == 1 ? 26 : (row == 2 ? 22 : 18))) * min(1.0, u_q * 1.1));
      if (u_q < 0.7 && row == 3) continue;                              // Light: hinterste Baumreihe verschwindet im Dunst
      float baseI = floor(u_z / SP);
      for (int k = K; k >= 0; k--){
        for (int sd = 0; sd < 2; sd++){
          float s = sd == 0 ? -1.0 : 1.0;
          float idx = baseI + float(k) + 1.0;
          float seed = idx * 2.0 + float(sd) * 31.0 + float(row) * 517.0;
          float W = idx * SP + h11(seed + 2.0) * SP * 0.8, Z = W - u_z;
          if (Z < 0.6 || Z > Zpix) continue;
          float Xc = s * (X0 + XR * h11(seed + 9.0));
          if (abs(uv.x * Z - Xc) > 4.6 || (HZ - uv.y) * Z > CAMH + 0.3 || (uv.y - HZ) * Z > 13.6 - CAMH) continue;   // Pixel liegt nicht im Baum-Rechteck
          if (zw(4.0, W) < h11(seed + 5.0) * 0.9 + 0.08) continue;
          if (u_tunB > 0.0 && W > u_tunA - 10.0 && W < u_tunB + 3.0) continue;   // nichts wächst durch den Tunnel
          if (u_townOutW > 0.0 && s > 0.0 && abs(W - u_townOutW) < 7.0 && row == 0) continue;
          if (u_gL > 0.0 && s == u_gS && W > u_gW - 12.0 && W < u_gW + u_gL + 10.0 && row < 2) continue;
          if (u_hW > 0.0 && s == u_hS && abs(W - u_hW) < 7.0 && row == 0) continue;
          if (u_townW > 0.0 && s > 0.0 && abs(W - u_townW) < 7.0 && row == 0) continue;
          float X = s * (X0 + XR * h11(seed + 9.0));
          vec2 p = (uv - vec2(X / Z, HZ - CAMH / Z)) * Z;
          float m = pine(p, seed, Z * px);
          if (m > 0.0){
            vec3 tc = vec3(0.04, 0.02, 0.07) + u_c2 * 0.06 * smoothstep(0.0, 12.0, p.y);
            col = mix(col, fog(tc, Z), m);
            if (m > 0.5) Zpix = Z;
          }
        }
      }
    }
  }
  // drei Reihen: direkt am Rand, etwas weiter weg, weit draußen (lockerer, größer)
  for (int row = 2; row >= 0; row--){
    float SP = row == 0 ? 9.0 : (row == 1 ? 13.0 : 19.0);
    float X0 = row == 0 ? 8.5 : (row == 1 ? 14.0 : 24.0), XR = row == 0 ? 3.0 : (row == 1 ? 8.0 : 16.0);
    int K = int(float(row == 0 ? 15 : (row == 1 ? 11 : 9)) * min(1.0, u_q * 1.1));
    if (u_q < 0.7 && row == 2) continue;
    float baseI = floor(u_z / SP);
    for (int k = K; k >= 0; k--){
      for (int sd = 0; sd < 2; sd++){
        float s = sd == 0 ? -1.0 : 1.0;
        float idx = baseI + float(k) + 1.0;
        float seed = idx * 2.0 + float(sd) * 31.0 + float(row) * 173.0;
        float W = idx * SP + h11(seed + 2.0) * SP * 0.6, Z = W - u_z;
        if (Z < 0.6 || Z > Zpix) continue;
        float Xc = s * (X0 + XR * h11(seed + 9.0)), scc = row == 2 ? 1.25 : 1.0;
        if (abs(uv.x * Z - Xc) > 5.8 * scc || (HZ - uv.y) * Z > CAMH + 0.3 * scc || (uv.y - HZ) * Z > (10.2 * scc - CAMH)) continue;   // grobe Hülle von Palme/Kaktus
        if (u_gL > 0.0 && s == u_gS && W > u_gW - 12.0 && W < u_gW + u_gL + 10.0 && row < 2) continue;   // Lücke für Gebäude/Schilder
        if (u_hW > 0.0 && s == u_hS && abs(W - u_hW) < 7.0 && row == 0) continue;                         // Lücke für Straßenschild
        if (u_townW > 0.0 && s > 0.0 && abs(W - u_townW) < 7.0 && row == 0) continue;
        if (u_townOutW > 0.0 && s > 0.0 && abs(W - u_townOutW) < 7.0 && row == 0) continue;
        if (u_tunB > 0.0 && W > u_tunA - 10.0 && W < u_tunB + 3.0) continue;   // nichts wächst durch den Tunnel
        float wB = zw(0.0, W), wD = zw(1.0, W);
        float r = h11(seed + 5.0);
        float dens = row == 0 ? 1.0 : (row == 1 ? 0.7 : 0.55);
        float pPalm = (0.92 * wB + 0.3 * wD) * dens, pCac = 0.55 * wD * dens;
        if (r > pPalm + pCac) continue;
        float X = s * (X0 + XR * h11(seed + 9.0));
        if (wB > 0.5 && s < 0.0 && row > 0) continue;                     // links am Strand ist Meer
        vec2 p = (uv - vec2(X / Z, HZ - CAMH / Z)) * Z;
        float sc = row == 2 ? 1.25 : 1.0;
        p /= sc;
        float aa = Z * px / sc, m;
        if (r < pPalm){ p.x *= -s; m = palm(p, seed, aa); } else m = cactus(p, seed, aa);
        if (m > 0.0){ col = mix(col, fog(vec3(0.05, 0.01, 0.08), Z), m); if (m > 0.5) Zpix = Z; }
      }
    }
  }
  for (int k = 6; k >= 0; k--){
    for (int sd = 0; sd < 2; sd++){
      float s = sd == 0 ? -1.0 : 1.0;
      float idx = floor(u_z / 24.0) + float(k) + 1.0;
      float W = idx * 24.0, Z = W - u_z;
      float wL = max(zw(3.0, W), zw(2.0, W));
      if (Z < 0.6 || Z > Zpix || wL < 0.5) continue;
      if (u_tunB > 0.0 && W > u_tunA - 10.0 && W < u_tunB + 3.0) continue;   // nichts wächst durch den Tunnel
      vec2 p = (uv - vec2(s * 6.4 / Z, HZ - CAMH / Z)) * Z;
      vec4 l = lamp(p, s, Z * px, mix(vec3(1.0, 0.8, 0.55), u_c3, zw(2.0, W)));
      col = mix(col, fog(l.rgb, Z), l.a);
      if (l.a > 0.5) Zpix = min(Zpix, Z);
      col += mix(vec3(1.0, 0.8, 0.55), u_c3, zw(2.0, W)) * exp(-length(p - vec2(-s * 1.75, 7.0)) / 0.5) * 0.35 * smoothstep(120.0, 20.0, Z);
    }
  }

  // ---- Schilder ----
  if (u_hW > 0.0){
    col = roadSign(col, uv, u_hS * 8.6, u_hW - u_z, u_hI, u_hA, u_hB, Zpix);
    if (u_hSrc > 0.5) col = panel(col, uv, u_hS * 8.6, u_hW - u_z, 4.6, 0.6, 2.05, 22.0, -1.0, u_c3 * 0.6, vec3(0.95), 1.0, Zpix);
  }
  if (u_townW > 0.0) col = townSign(col, uv, 7.4, u_townW - u_z, 19.0, 20.0, 0.0, Zpix);
  if (u_townOutW > 0.0) col = townSign(col, uv, 7.4, u_townOutW - u_z, 40.0, 41.0, 1.0, Zpix);
  if (u_bSrc > 0.5 && (gev == 3.0 || gev >= 6.0 && gev <= 10.0)){         // Quelle des Gebäudenamens: kleines Schild am Rand
    float X = gS * 7.0, Zs = gZ - 6.0;
    col = pole(col, uv, X, Zs, 1.6, 0.07, Zpix);
    col = panel(col, uv, X, Zs, 4.4, 0.6, 1.6, 35.0, -1.0, u_c3 * 0.6, vec3(0.95), 1.0, Zpix);
  }
  if (gev == 5.0){                                                      // Now playing: ein Mast hinter beiden Tafeln
    float X = gS * 8.5;
    if (gZ > 0.4 && gZ < Zpix){
      vec2 p = (uv - vec2(X / gZ, HZ - CAMH / gZ)) * gZ;
      col = mix(col, fog(vec3(0.16, 0.08, 0.20), gZ), smoothstep(gZ * px, -gZ * px, sdBox(p - vec2(0.0, 0.25), vec2(0.6, 0.25))));
    }
    col = pole(col, uv, X, gZ, 6.7, 0.13, Zpix);
    col = panel(col, uv, X, gZ, 7.5, 2.0, 4.7, R_ARTIST, -1.0, u_c2, u_c1, 0.9 + 0.2 * u_beat, Zpix);
    col = panel(col, uv, X, gZ, 6.0, 1.3, 3.0, 9.0, -1.0, u_c1, u_c3, 1.0, Zpix);
  }
  if (gev == 11.0){                                                     // große Werbetafel auf zwei Beinen
    float X = gS * 10.0;
    if (gZ > 0.4 && gZ < Zpix){                                         // Betonfundament (auf der Brücke: Pfeiler aus dem Wasser)
      vec2 p = (uv - vec2(X / gZ, HZ - CAMH / gZ)) * gZ;
      float aa = gZ * px;
      float onWater = max(zw(3.0, u_gW), zw(0.0, u_gW) * step(gS, 0.0));
      float dF = sdBox(p - vec2(0.0, mix(0.35, 0.0, onWater)), vec2(mix(3.6, 1.2, onWater), mix(0.38, 0.75, onWater)));
      col = mix(col, fog(vec3(0.16, 0.08, 0.20) + u_c2 * exp(-abs(p.y - mix(0.73, 0.75, onWater)) * 30.0) * 0.6, gZ), smoothstep(aa, -aa, dF));
    }
    col = pole(col, uv, X - 3.0, gZ, 3.2, 0.16, Zpix);
    col = pole(col, uv, X + 3.0, gZ, 3.2, 0.16, Zpix);
    float flick = 0.92 + 0.08 * step(0.04, fract(u_t * 0.6 + u_gV * 0.37));
    col = panel(col, uv, X, gZ, 9.5, 3.4, 3.0, R_ADS + u_gV * 2.0, R_ADS + u_gV * 2.0 + 1.0, u_c2, u_c1, flick, Zpix);
    if (u_adSrc > 0.5) col = panel(col, uv, X, gZ, 4.8, 0.62, 2.2, 21.0, -1.0, u_c3 * 0.6, vec3(0.95), 1.0, Zpix);   // „aus: …“
  }

  // ---- Tunnel: Portal im Hügel, Deckenlampen, Neonstreifen, Graffiti ----
  if (u_tunB > 0.0 && u_tunB - u_z > 0.3){
    const float TW = 7.8, TH = 6.6;
    float Za = u_tunA - u_z;
    bool done = false;
    if (Za > 0.3 && Za < Zpix){
      float X = uv.x * Za, Y = CAMH + (uv.y - HZ) * Za;
      float hill = 10.0 + 7.0 * exp(-X * X / 1200.0) + 2.0 * sin(X * 0.07 + 1.0) + 1.5 * n11(X * 0.2);
      if (abs(X) < 110.0 && Y > -0.3 && Y < hill && !(abs(X) < TW && Y < TH)){
        vec3 fc = mix(vec3(0.12, 0.04, 0.17), vec3(0.05, 0.015, 0.09), smoothstep(TH, hill, Y));
        float frame = step(abs(X), TW + 1.3) * step(Y, TH + 1.6);
        fc = mix(fc, vec3(0.20, 0.10, 0.26), frame);
        float edge = max(abs(X) - TW, Y - TH);
        fc += u_c2 * exp(-abs(edge) * 5.0) * 0.9 * step(edge, 1.4);
        fc += u_c1 * exp(-(hill - Y) * 3.0) * 0.4;                                 // Kante des Hügels
        fc += mix(u_c1, vec3(1.0), 0.3) * textBox(vec2(X, Y), vec2(0.0, TH + 0.85), 13.0, 0.9, 33.0) * 1.5;
        fc += vec3(0.9) * textBox(vec2(X, Y), vec2(0.0, TH + 0.2), 7.0, 0.36, 34.0) * 0.9;
        col = fog(fc, Za); Zpix = Za; done = true;
      }
    }
    if (!done){
      float Zh = 1e9, typ = 0.0, hh = 0.0, xx = 0.0;
      if (uv.y > HZ){ float Zc = (TH - CAMH) / (uv.y - HZ); if (abs(uv.x * Zc) < TW){ Zh = Zc; typ = 1.0; xx = uv.x * Zc; } }
      float ax = max(abs(uv.x), 1e-4), Zw = TW / ax, hw = CAMH + (uv.y - HZ) * Zw;
      if (hw > 0.0 && hw < TH && Zw < Zh){ Zh = Zw; typ = 2.0; hh = hw; }
      if (uv.y < HZ){ float Zg = CAMH / (HZ - uv.y); if (abs(uv.x * Zg) < TW && Zg < Zh){ Zh = Zg; typ = 3.0; xx = uv.x * Zg; } }
      float wz = Zh + u_z;
      if (typ > 0.0 && wz > u_tunA && wz < u_tunB && Zh > max(Za, 0.3) - 0.01 && Zh <= Zpix + 0.05){
        float lampD = abs(fract(wz / 8.0) - 0.5) * 8.0;                          // Abstand zur nächsten Deckenlampe
        vec3 lampC = mix(vec3(1.0, 0.72, 0.42), u_c3, 0.45);
        vec3 c;
        if (typ == 1.0){
          c = vec3(0.05, 0.02, 0.08) + lampC * exp(-lampD * 1.1) * 0.12;
          c += lampC * step(abs(abs(xx) - 3.0), 0.45) * step(lampD, 0.7) * 2.4;
          c += u_c1 * exp(-abs(abs(xx) - TW) * 6.0) * 0.5;
        } else if (typ == 2.0){
          c = vec3(0.08, 0.03, 0.12) + lampC * exp(-lampD * 0.6) * 0.22 * smoothstep(0.0, TH, hh);
          c += vec3(0.025) * step(0.93, fract(hh * 1.4)) + vec3(0.02) * step(0.96, fract(wz * 0.5));   // Kacheln
          c += u_c2 * exp(-abs(hh - 0.9) * 22.0) * 0.9 + u_c1 * exp(-abs(hh - (TH - 0.35)) * 22.0) * 0.7;
          c = graffiti(c, wz - u_tunA, hh, sign(uv.x), 0.55 + 0.8 * exp(-lampD * 0.5));
        } else {
          float g1, g2, g3;
          c = ground(uv, g1, g2, g3) * 0.3 + lampC * exp(-lampD * 0.7) * 0.10 * smoothstep(TW, 2.0, abs(xx));
        }
        col = fog(c, Zh); Zpix = Zh;
      }
    }
  }

  // ---- Fahrzeuge ----
  if (gev == 1.0){                                                      // Panne: Warnblinker + Warndreieck
    float hz = step(0.5, fract(u_t * 1.25));
    float px0 = zw(3.0, u_gW) > 0.5 ? 4.4 : 7.0;
    vec4 tp = vehTop(uv, px0, gZ, 3.7, 1.0, vec3(0.9, 0.5, 1.0));
    col = mix(col, tp.rgb, tp.a);
    col = putCar(col, uv, px0, gZ, vec3(0.9, 0.5, 1.0), 0.0, 0.0, hz, 0.0, 1.0);
    float Zt = gZ - 5.0;
    if (Zt > 0.5){
      vec2 p = (uv - vec2((px0 - 0.4) / Zt, HZ - CAMH / Zt)) * Zt;
      float d = max(abs(p.x) * 0.866 + p.y * 0.5 - 0.30, -p.y);
      col += vec3(1.0, 0.1, 0.15) * exp(-abs(d) / (Zt * px * 1.5 + 0.02)) * 1.1;
    }
  }
  if (gev == 2.0){                                                      // Band-Bus: räumlich, Bandname in Cover-Farben
    vec4 sd = vehSide(uv, -4.0, 2.1, gZ, 5.8, 2.9, 1.0, u_c2, -1.0);
    col = mix(col, sd.rgb, sd.a);
    col = putCar(col, uv, -4.0, gZ, u_c2, 0.4, 1.0, 0.0, 0.0, 1.0);
  }
  if (gev == 4.0){                                                      // Tuner-Gruppe mit Unterboden-Neon
    for (int i = 3; i >= 0; i--){
      float fi = float(i);
      float Z = gZ + fi * 6.0;
      float X = -4.0 + (mod(fi, 2.0) - 0.5) * 1.4 + 0.15 * sin(u_t * 0.8 + fi);
      vec3 nc = fi < 0.5 ? u_c2 : fi < 1.5 ? u_c1 : fi < 2.5 ? u_c3 : vec3(0.3, 1.0, 0.4);
      vec4 sd = vehSide(uv, X, 2.0, Z, 3.7, 1.2, 0.0, nc, -1.0);
      col = mix(col, sd.rgb, sd.a);
      vec4 tp = vehTop(uv, X, Z, 3.7, 1.0, nc);
      col = mix(col, tp.rgb, tp.a);
      col = putCar(col, uv, X, Z, nc, 0.7, 0.0, 0.0, 1.0, 1.0);
    }
  }

  if (gev == 12.0){                                                     // Tofu-Lieferwagen: weiß, sehr schnell, leichtes Driften
    float X = -3.8 + 0.5 * sin(u_gT * 1.7);
    vec3 nc = vec3(0.95, 0.97, 1.0);
    vec4 sd = vehSide(uv, X, 2.0, gZ, 3.7, 1.2, 0.0, nc, R_TOFU);
    col = mix(col, sd.rgb, sd.a);
    vec4 tp = vehTop(uv, X, gZ, 3.7, 1.0, nc);
    col = mix(col, tp.rgb, tp.a);
    col = putCar(col, uv, X, gZ, nc, 1.0, 0.0, 0.0, 0.0, 1.0);
  }

  // ---- Unser Auto ----
  float sway = 0.12 * sin(u_t * 0.35) + 0.04 * sin(u_t * 1.1);
  {
    vec2 p = (uv - vec2(sway / 3.2, HZ - CAMH / 3.2)) * 3.2 / 1.3;
    if (p.y < 0.0) col += vec3(1.0, 0.08, 0.25) * exp(-abs(p.x) * 1.6) * exp(p.y * mix(3.0, 0.8, u_rain)) * u_beat * (0.35 + 0.5 * u_rain);
  }
  col = putCar(col, uv, sway, 3.2, vec3(0.2, 0.95, 1.0), max(u_beat, u_brake * 1.4), 0.0, 0.0, 0.35, 1.3);

  // Glühwürmchen im Wald
  if (u_forest > 0.5 && uv.y < HZ + 0.06 && uv.y > -0.55){
    float wfz = zw(4.0, u_z + 25.0) * (1.0 - u_inTun);
    if (wfz > 0.01){
      vec2 g = vec2(uv.x * 16.0, uv.y * 12.0 - u_t * 0.08);
      vec2 id = floor(g), f = fract(g);
      float hsh = h21(id + 7.0);
      if (hsh > 0.72 && abs(uv.x) > 0.25){
        vec2 c0 = vec2(0.2 + 0.6 * h21(id + 1.0), 0.2 + 0.6 * h21(id + 2.0)) + 0.12 * vec2(sin(u_t * 0.7 + hsh * 20.0), cos(u_t * 0.5 + hsh * 13.0));
        float fl = 0.5 + 0.5 * sin(u_t * (1.5 + hsh * 2.0) + hsh * 40.0);
        col += mix(u_c3, vec3(0.9, 1.0, 0.5), 0.4) * exp(-length(f - c0) / 0.05) * fl * 0.7 * wfz;
      }
    }
  }
  // ---- Regen ----
  if (u_rain > 0.01 && u_inTun < 0.99){
    for (int l = 0; l < 2; l++){
      float fl = float(l);
      vec2 rp = vec2(uv.x * (70.0 + fl * 50.0) + uv.y * 6.0, uv.y * (2.0 + fl) + u_t * (9.0 + fl * 4.0));
      vec2 id = floor(rp);
      float on = step(0.9, h21(id + fl * 17.0));
      float streak = on * smoothstep(0.12, 0.0, abs(fract(rp.x) - 0.5)) * smoothstep(0.0, 0.3, fract(rp.y)) * smoothstep(1.0, 0.6, fract(rp.y));
      col += vec3(0.75, 0.7, 0.95) * streak * 0.18 * u_rain * (1.0 - u_inTun);
    }
  }
  col += mix(vec3(0.6, 0.55, 0.9), u_flashC, 0.6) * u_flash * 0.08 * (1.0 - u_inTun);

  col *= 1.0 - 0.25 * dot(uv * vec2(0.45, 0.7), uv * vec2(0.45, 0.7));
  col = col / (1.0 + col * 0.25);
  outCol = vec4(pow(max(col, 0.0), vec3(0.95)), 1.0);
}`;
// Werbetafeln: [oben, unten, Quelle] – nur Text, Wortspiele und Anspielungen, keine fremden Figuren oder Logos
const RT_ADS = [
  ['ZURÜCKSPULEN NICHT VERGESSEN', 'VIDEOTHEK · BIS 3 UHR', ''], ['NEON-ZAHNPASTA', 'LÄCHELN WIE EIN LASER', ''], ['TURBO-HAARSPRAY', 'HÄLT BIS 1989', ''],
  ['88 MEILEN PRO STUNDE', 'NUR MIT FLUXKOMPENSATOR', 'Zurück in die Zukunft'], ["DON'T PANIC", 'NÄCHSTE AUSFAHRT: 42', 'Per Anhalter durch die Galaxis'],
  ['MÖGE DER STAU MIT DIR SEIN', 'VERKEHRSFUNK 88,8', 'Star Wars'], ['DER KUCHEN IST KEINE LÜGE', 'DINER · 2 MEILEN', 'Portal'],
  ['INSERT COIN', 'HIGHSCORE 999 999', ''], ['SCHULTERPOLSTER XXL', 'JETZT ZUM HALBEN PREIS', ''], ['WILLKOMMEN IN DER ZUKUNFT', 'SIE IST PINK', ''],
  ['KASSETTE + BLEISTIFT', 'WAHRE LIEBE', ''], ['SYNTHESIZER-SCHLUSSVERKAUF', 'JEDES ARPEGGIO MUSS RAUS', ''], ['SONNENBRILLE AUCH NACHTS', 'OPTIKER ACHTZIG', ''],
  ['HIER KÖNNTE IHR TAPE STEHEN', 'MIXTAPES AB 2 MARK', ''],
  // Games
  ['AUFWACHEN, SAMURAI', 'DIE STADT WARTET', 'Cyberpunk 2077'], ['CHROME-UPGRADES', 'OHNE CYBERPSYCHOSE*', 'Cyberpunk 2077'],
  ['MOND-REISEN FÜR TRÄUMER', 'AB 99 EDDIES', 'Cyberpunk: Edgerunners'], ['SANDEVISTAN-ESPRESSO', 'DER TAG IN ZEITLUPE', 'Cyberpunk: Edgerunners'],
  ['DAS IST NICHT DIE AUSFAHRT', 'DIE IHR SUCHT', 'Star Wars'], ['TODESSTERN-RESTPOSTEN', 'LÜFTUNGSSCHACHT INKLUSIVE', 'Star Wars'],
  ['DIE STRASSE IST EINE SCHLEIFE', 'LAGERFEUER NICHT VERGESSEN', 'Loop Hero'], ['TURM ZU HOCH?', 'NOCHMAL VERSUCHEN · RUN 412', 'Slay the Spire'],
  ['JOKER-ANKAUF', 'WIR ZAHLEN IN CHIPS × MULT', 'Balatro'], ['WASTED?', 'ABSCHLEPPDIENST 24H', 'GTA'], ['5 STERNE BEI DER POLIZEI', 'NICHT EMPFEHLENSWERT', 'GTA'],
  ['NATÜRLICHE 20', 'FAHRPRÜFUNG BESTANDEN', 'Dungeons & Dragons'], ['WURF AUF CHARISMA', 'GESCHEITERT · BITTE ZAHLEN', "Baldur's Gate 3"],
  ['HELDEN-NOTRUF', 'BITTE BLEIBEN SIE DRAN', 'Dispatch'], ['SUSHI BIS SONNENAUFGANG', 'TAUCHER GESUCHT', 'Dave the Diver'],
  ['NACHTS NICHT FISCHEN', 'DER NEBEL MEINT ES NICHT GUT', 'Dredge'], ['ERST PIZZA, DANN BOXEN', 'TRAININGSHALLE 80ER', 'Punch Club'],
  ['ES IST KEINE SCHLEIFE', 'ES IST EINE SPIRALE', 'Alan Wake 2'], ['KRÄUTER GRÜN + ROT', 'HEILT FAST ALLES', 'Resident Evil'],
  ['PONY-RENNEN', 'SEELE ALS EINSATZ VERBOTEN', 'Pony Island'], ['CAMPING AUF DER HALBINSEL', 'AUF EIGENE GEFAHR', 'The Forest'],
  ['EIN WILDES SCHILD ERSCHEINT!', 'ES IST SEHR EFFEKTIV', 'Pokémon'], ['JUNGE ODER MÄDCHEN?', 'DER PROFESSOR FRAGT NOCHMAL', 'Pokémon'],
  ['DEIN DINER IST', 'IN EINEM ANDEREN SCHLOSS', 'Super Mario'], ['ALLEIN FAHREN IST GEFÄHRLICH', 'NIMM DAS MIT: KAFFEE', 'The Legend of Zelda'],
  ['ZU LANGSAM!', 'RINGE GIBT ES AM STRAND', 'Sonic'], ['SCHLEIM-WASCHANLAGE', 'ER LÄCHELT IMMER', 'Dragon Quest'],
  ['FREAKER-FREIE ZONE', 'MEISTENS JEDENFALLS', 'Days Gone'], ['FRIEDHOFSPFLEGE', 'JETZT MIT QUALITÄTSSTERNEN', 'Graveyard Keeper'],
  ['MIT GROSSER BREMSKRAFT', 'KOMMT GROSSE VERANTWORTUNG', 'Spider-Man'], ['NIE SENKRECHT NACH UNTEN GRABEN', 'BAUAMT · EBENE -58', 'Minecraft'],
  ['MASKENVERLEIH', 'TIER DEINER WAHL', 'Hotline Miami'], ['DENKEN MIT PORTALEN', 'TESTKAMMER 19 · BITTE EINTRETEN', 'Portal'],
  ['ACHT SEITEN GEFUNDEN?', 'NICHT UMDREHEN', 'Slender'], ["FREDDY'S PIZZA", 'NACHTSCHICHT GESUCHT', "Five Nights at Freddy's"],
  ["5 NÄCHTE GEÖFFNET", 'TÜREN SCHLIESSEN SELBST', "Five Nights at Freddy's"], ['BOWLING-TURNIER', 'HANDGELENKSCHLAUFE PFLICHT', 'Wii Sports'],
  ['ANDROIDEN-WERKSTATT', 'AUCH FÜR GEFÜHLE', 'Detroit: Become Human'], ['DAS ERFÜLLT DICH MIT', 'ENTSCHLOSSENHEIT', 'Undertale'],
  ['SKELETT-WITZE', 'KNOCHENTROCKEN SERVIERT', 'Undertale'], ['BERGHÜTTE ZU VERMIETEN', 'NUR BIS ZUM MORGENGRAUEN', 'Until Dawn'],
  ['WAFFENHÄNDLER', 'KUGELN MIT GESICHT', 'Enter the Gungeon'], ['DER STURM KOMMT', 'BITTE IN DEN KREIS', 'Fortnite'],
  ['HEUHAUFEN-LANDUNG', 'SICHER AUS 50 METERN', "Assassin's Creed"], ['PFEIL IM KNIE?', 'ORTHOPÄDIE WEISSLAUF', 'Skyrim'],
  ['HEY, DU. ENDLICH WACH?', 'NÄCHSTE AUSFAHRT: HELGEN', 'Skyrim'], ['KRIEG ÄNDERT SICH NIE', 'STRASSEN SCHON', 'Fallout'],
  ['BUNKER 101', 'PLÄTZE FREI · NICHT FRAGEN', 'Fallout'],
  // Animes
  ['TOFU-LIEFERUNG', 'BERGAB IN REKORDZEIT', 'Initial D'], ['STEIG IN DEN ROBOTER', 'ODER IN DEN BUS', 'Neon Genesis Evangelion'],
  ['HERZLICHEN GLÜCKWUNSCH!', '(ALLE KLATSCHEN)', 'Neon Genesis Evangelion'], ['ROTES MOTORRAD', 'KAUM GERUTSCHT · VB', 'Akira'],
  ['DU HAST MEINE FALLENKARTE AKTIVIERT', 'BLITZER IN 200 M', 'Yu-Gi-Oh!'], ['NACHHILFE MIT MACH 20', 'NOTEN GARANTIERT', 'Assassination Classroom'],
  ['MAUERN SEIT 845', 'BAUFIRMA · SEHR HOCH', 'Attack on Titan'], ['KARTOFFELN', 'FRISCH GEKLAUT', 'Attack on Titan'],
  ['NOTIZBÜCHER', 'SEHR VERBINDLICH', 'Death Note'], ['ÄPFEL FÜR TODESGÖTTER', 'FRISCH VOM BAUM', 'Death Note'],
  ['100 LIEGESTÜTZE TÄGLICH', 'HAARE OPTIONAL', 'One Punch Man'], ['SONDERANGEBOT', 'NUR DONNERSTAG', 'One Punch Man'],
  ['RUHIGER TANTE-EMMA-LADEN', 'INHABER IM RUHESTAND', 'Sakamoto Days'], ['MARMELADENBROT', 'DER GRÖSSTE TRAUM', 'Chainsaw Man'],
  ['KETTENSÄGEN-VERLEIH', 'MIT HUND', 'Chainsaw Man'], ['KAIJU-ABWEHR SUCHT DICH', 'BEWERBUNG AUCH AB 32', 'Kaiju No. 8'],
  ['DIGITIEREN SIE JETZT', 'WERKSTATT FÜR ALLES', 'Digimon'], ['DIGITALE WELT', 'NÄCHSTE AUSFAHRT', 'Digimon'],
  ['PLUS ULTRA', 'ÜBERHOLSPUR FREI', 'My Hero Academia'], ['OHNE SUPERKRAFT?', 'TROTZDEM HELD WERDEN', 'My Hero Academia'],
  ['LOGOUT-KNOPF FEHLT?', 'DER SUPPORT HILFT AUCH NICHT', 'Sword Art Online'],
  ['BIS DANN, SPACE COWBOY', 'LETZTE AUSFAHRT VOR DEM ALL', 'Cowboy Bebop'], ['PAPRIKA MIT RINDFLEISCH', '(OHNE RINDFLEISCH)', 'Cowboy Bebop'],
  ['WIE HEISST DU NOCHMAL?', 'KOMETEN-BEOBACHTUNG HEUTE', 'Your Name'],
  // Serien
  ['VERDAMMT GUTER KAFFEE', 'UND HEISS!', 'Twin Peaks'], ['DIE EULEN SIND NICHT', 'WAS SIE SCHEINEN', 'Twin Peaks'], ['KIRSCHKUCHEN', 'DOUBLE R DINER · 3 MEILEN', 'Twin Peaks'],
  ['ES IST MORPHIN-ZEIT', 'FAHRSCHULE · ALLE FARBEN', 'Power Rangers'], ['ZORDS ZU VERMIETEN', 'NUR ZUSAMMEN FAHRBAR', 'Power Rangers'],
  ['DAS ERINNERT MICH AN DAMALS', '(RÜCKBLENDE)', 'Family Guy'], ['HÜHNERKAMPF', 'SEIT 20 MINUTEN', 'Family Guy'],
  ['NOCLIP-ZONE', 'NICHT AUS DER REALITÄT FALLEN', 'Backrooms'], ['LEVEL 0 · GELBE TAPETE', 'SUMMEN INKLUSIVE', 'Backrooms'],
  ['WAFFELN', 'ELF VON ZEHN', 'Stranger Things'], ['LICHTERKETTEN', 'BUCHSTABEN INKLUSIVE', 'Stranger Things'], ['AUF DER ANDEREN SEITE', 'STEHT ALLES KOPF', 'Stranger Things'],
  ['DIE FRAGE IST NICHT WO', 'SONDERN WANN', 'Dark'], ['HÖHLE WINDEN', 'ZEITREISEN NACH TERMIN', 'Dark'],
  ['TÄTOWIERSTUDIO', 'BAUPLÄNE AUF ANFRAGE', 'Prison Break'],
  ['ICH BIN DER, DER KLOPFT', 'SCHLÜSSELDIENST 24H', 'Breaking Bad'], ['BESSER ANRUFEN', 'ANWALTSKANZLEI · 24H', 'Breaking Bad'],
  ['ROTES LICHT, GRÜNES LICHT', 'BITTE NICHT BEWEGEN', 'Squid Game'], ['WABEN-KEKSE', 'NICHT ZERBRECHEN!', 'Squid Game'],
  ['KASSE 3 BITTE', 'FILIALE HAMBURG', 'Die Discounter'],
  ['PICKLE-REPARATUR', 'WIR MACHEN ALLES', 'Rick and Morty'], ['PORTAL-PISTOLE', 'NACHFÜLLEN NUR BEIM PROFI', 'Rick and Morty'], ['WUBBA LUBBA', 'DUB DUB', 'Rick and Morty'],
  // Filme
  ['AVENGERS-KANTINE', 'SHAWARMA NACH DEM KAMPF', 'Marvel'], ['SCHNIPP-VERSICHERUNG', 'DECKT 50 %', 'Marvel'], ['ICH BIN GROOT', 'ICH BIN GROOT', 'Marvel'],
  ['BOXENFUNK: BOX, BOX', 'REIFENWECHSEL IN 2 SEKUNDEN', 'Formel 1'], ['DRS-ZONE', 'ÜBERHOLEN ERLAUBT', 'Formel 1'],
  ['ROTE ODER BLAUE PILLE?', 'APOTHEKE · 1 MEILE', 'Matrix'], ['LÖFFEL-VERLEIH', 'ES GIBT KEINEN LÖFFEL', 'Matrix'], ['DÉJÀ-VU?', 'DA WURDE WAS GEÄNDERT', 'Matrix'],
  ['MAN FÄHRT NICHT EINFACH', 'NACH MORDOR', 'Der Herr der Ringe'], ['ZWEITES FRÜHSTÜCK', 'GASTHAUS IM AUENLAND', 'Der Herr der Ringe'], ['DU KANNST NICHT VORBEI', 'BAUSTELLE · UMLEITUNG', 'Der Herr der Ringe'],
  ['KEINE KOSTEN GESCHEUT', 'PARK AUF DER NÄCHSTEN INSEL', 'Jurassic Park'], ['OBJEKTE IM RÜCKSPIEGEL', 'SIND NÄHER, ALS SIE SCHEINEN', 'Jurassic Park'], ['DAS LEBEN FINDET', 'EINEN WEG', 'Jurassic Park'],
  ['GLEIS 9¾', 'AUSFAHRT DURCH DIE WAND', 'Harry Potter'], ['ES HEISST LEVI-O-SA', 'NICHT LEVIO-SAAA', 'Harry Potter'], ['BESEN-WERKSTATT', 'AUCH ÄLTERE MODELLE', 'Harry Potter'],
  ['MÖGE DAS GLÜCK', 'STETS MIT EUCH SEIN', 'Die Tribute von Panem'], ['SPOTTTÖLPEL-STATION', 'BITTE NICHT PFEIFEN', 'Die Tribute von Panem'],
  ['TRAUM IN EINEM TRAUM', 'KREISEL BITTE MITNEHMEN', 'Inception'], ['WIR MÜSSEN TIEFER GEHEN', 'TIEFGARAGE · 3 EBENEN', 'Inception'],
  ['DAS D IST STUMM', 'FAHRSCHULE D.', 'Django Unchained'],
  ['IM ALL HÖRT DICH NIEMAND', 'HUPEN ZWECKLOS', 'Alien'], ['WEN RUFST DU AN?', 'GEISTERJÄGER · 24H', 'Ghostbusters'],
  ['PRALINEN', 'MAN WEISS NIE, WAS MAN KRIEGT', 'Forrest Gump'], ['LAUF, FORREST, LAUF', 'JOGGINGSCHUHE IM ANGEBOT', 'Forrest Gump'],
  ['WARUM SO ERNST?', 'CLOWN-SCHMINKE IM ABVERKAUF', 'The Dark Knight'], ['FLEDERMAUS-SCHEINWERFER', 'NUR IM NOTFALL', 'The Dark Knight'],
  ['ES GIBT KEINE GEHEIMZUTAT', 'NUDELSUPPE · SEIT 1000 JAHREN', 'Kung Fu Panda'], ['MÜLLPRESSE SUCHT', 'PFLANZE (EINE)', 'WALL·E'],
  ['KOPF ODER ZAHL?', 'SIE MÜSSEN ES SAGEN', 'No Country for Old Men'], ['KÄSE-AUSFLUG ZUM MOND', 'CRACKER MITNEHMEN', 'Wallace & Gromit'],
  ['WAS FÜR EIN SCHÖNER TAG!', 'TANKSTELLE IN 300 MEILEN', 'Mad Max: Fury Road'], ['GLÄNZEND UND VERCHROMT', 'AUTOPFLEGE ZITADELLE', 'Mad Max: Fury Road'],
  ['BLEIB!', 'BÜCHERREGAL-STUDIO', 'Interstellar'], ['1 STUNDE PARKEN', '= 7 JAHRE PARKGEBÜHR', 'Interstellar'],
  ['NUR ARBEIT UND KEIN SPIEL', 'MACHT FAHRER STUMPF', 'Shining'], ['ZIMMER 237', 'BITTE NICHT STÖREN', 'Shining'],
  ['TEELÖFFEL-HYPNOSE', 'BITTE NICHT HINSETZEN', 'Get Out'], ['WAS IST DEIN', 'LIEBLINGS-HORRORFILM?', 'Scream'], ['WASSUUUP?', 'TELEFONZELLE · 2 MEILEN', 'Scary Movie'],
  ['MITTSOMMER-FEST', 'BLUMENKRONEN INKLUSIVE', 'Midsommar'], ['SPRACHKURS', 'KREISE LESEN IN 7 TAGEN', 'Arrival'],
  ['GUTEN MORGEN!', 'UND GUTEN TAG UND GUTE NACHT', 'Die Truman Show'], ['HIER ENDET DER HIMMEL', 'AUSGANG ÜBER DIE TREPPE', 'Die Truman Show'],
  ['NUR EINE FLEISCHWUNDE', 'NOTAUFNAHME · 1 MEILE', 'Die Ritter der Kokosnuss'], ['NI!', 'GEBÜSCH-VERKAUF', 'Die Ritter der Kokosnuss'],
  ['AFRIKANISCHE ODER EUROPÄISCHE', 'SCHWALBE?', 'Die Ritter der Kokosnuss'], ['FILMCLUB SUPER 8', 'ZUGUNGLÜCKE AUF ANFRAGE', 'Super 8'],
  ['KONDITOREI MENDL', 'KUCHEN MIT FEILE', 'Grand Budapest Hotel'], ['NICHT GANZ MEIN TEMPO', 'SCHLAGZEUGSCHULE', 'Whiplash'],
  ['STADT DER STERNE', 'STEPPTANZ AN DER AUSFAHRT', 'La La Land'], ['ALLES IST PINK', '(WIRKLICH ALLES)', 'Barbie'], ['ICH BIN NUR KEN', 'ZULASSUNGSSTELLE', 'Barbie'],
  ['TANZEN WIE NIEMAND ZUSIEHT', 'TANZSCHULE AM HAFEN', 'Der Rausch'],
  ['BIS ZUR UNENDLICHKEIT', 'UND NOCH VIEL WEITER', 'Toy Story'], ['PIZZA PLANET', 'LIEFERUNG MIT RAKETE', 'Toy Story'],
  ['ZWIEBELN HABEN SCHICHTEN', 'OGER AUCH', 'Shrek'], ['SIND WIR BALD DA?', 'NEIN.', 'Shrek'],
  ['DU BIST, WER DU SEIN WILLST', 'SCHROTTPLATZ · 1 MEILE', 'Der Gigant aus dem All'], ['7000 UMDREHUNGEN', 'DORT WIRD ES STILL', 'Le Mans 66'],
  // Liste 3
  ['JOGHURT REGIERT JETZT', 'ALLES LÄUFT BESSER', 'Love, Death & Robots'], ['DREI ROBOTER', 'AUF STADTRUNDFAHRT', 'Love, Death & Robots'],
  ['BEWERTE DEINEN FAHRER', 'AKTUELL: 4,2 STERNE', 'Black Mirror'], ['SAN JUNIPERO', 'NÄCHSTE AUSFAHRT · FÜR IMMER 1987', 'Black Mirror'],
  ['SCHLIESS DIE SCHLEIFE', 'ZEITREISE-INKASSO', 'Looper'], ['OVERALLS IN ORANGE', 'DAS NEUE SCHWARZ', 'Orange Is the New Black'],
  ['KRABBENBURGER', 'GEHEIMREZEPT · 1 MEILE', 'SpongeBob'], ['IST HIER DIE KROSSE KRABBE?', 'NEIN, HIER IST PATRICK', 'SpongeBob'],
  ['ROBOTER IN VERKLEIDUNG', 'GEBRAUCHTWAGEN · MEHR ALS MAN SIEHT', 'Transformers'],
  ['DIE ZEIT LÄUFT NUR', 'WENN DU FÄHRST', 'Superhot'], ['TAUSCHE EICHHÖRNCHEN', 'GEGEN EINEN WOLF', 'Inscryption'],
  ['DUNGEON-KÜCHE', 'HEUTE: MIMIK-EINTOPF', 'Delicious in Dungeon'], ['NICHTS ZU SEHEN HIER', 'BITTE WEITERFAHREN', 'Die nackte Kanone'],
  ['BRETTSPIEL GEFUNDEN?', 'NICHT WÜRFELN!', 'Jumanji'], ['ALSO SPRACH DAS NAVI', 'BITTE WENDEN, ÜBERMENSCH', 'Also sprach Zarathustra'],
  ['NICHT NACH MITTERNACHT FÜTTERN', 'TIERHANDLUNG CHINATOWN', 'Gremlins'], ['KEIN WASSER · KEIN LICHT', 'NICHT NACH MITTERNACHT', 'Gremlins'],
  ['WAS HABEN DIE RÖMER', 'JE FÜR UNS GETAN? STRASSEN!', 'Das Leben des Brian'], ['STEINIGUNG', 'NUR FÜR MÄNNER (MIT BART)', 'Das Leben des Brian'],
  ['WAHNSINNIGE GESCHWINDIGKEIT', 'AB HIER', 'Spaceballs'], ['MÖGE DER SAFT', 'MIT DIR SEIN', 'Spaceballs'],
  ['WIR SCHWEBEN HIER ALLE', 'LUFTBALLONS GRATIS', 'Es'], ['WIE TRÄNEN IM REGEN', 'AUTOWÄSCHE 2019', 'Blade Runner'],
  ['ORIGAMI-EINHÖRNER', 'KOSTENLOS · FRAGEN SIE NICHT', 'Blade Runner'], ['ENDE DER LINIE', 'LICHTRENNEN JEDEN ABEND', 'Tron'],
  ['EICHEL GESUCHT', 'FINDERLOHN', 'Ice Age'], ['MOST WANTED', 'HOFFENTLICH NICHT DU', 'Need for Speed'],
  ['PASTINAKEN', 'FRISCH VOM HOF · PELICAN TOWN', 'Stardew Valley'], ['LITERATURCLUB', 'NUR MONIKA', 'Doki Doki Literature Club'],
  ['ENTERHAKEN + FALLSCHIRM', 'IMMER KOMBINIEREN', 'Just Cause 3'], ['AUSBRUCH ZU ZWEIT', 'NUR IM KOOP', 'A Way Out'],
  ['ES BRAUCHT ZWEI', 'PAARTHERAPIE MIT HAMMER', 'It Takes Two'], ['WILLKOMMEN IN HOPE COUNTY', 'BITTE NICHTS UNTERSCHREIBEN', 'Far Cry 5'],
  ['DU SPÜRST EINE BÖSE PRÄSENZ', 'DIE DICH BEOBACHTET', 'Terraria'], ['FOTOKURS', 'BLACKWELL ACADEMY', 'Life Is Strange'],
  ['NACHTSICHT-KAMERA', 'BATTERIEN EXTRA', 'Outlast'], ['SUCHE NACH DEM LICHT', 'GLÜHWÜRMCHEN-TREFFEN', 'The Last of Us'],
  ['FAMILIENHAUS', 'VIELE ZIMMER · VIELE GESCHICHTEN', 'What Remains of Edith Finch'], ['22 MINUTEN', 'DANN NOCHMAL VON VORN', 'Outer Wilds'],
  ['LINIEN ZIEHEN', 'VOM KREIS BIS ZUM ENDE', 'The Witness'], ['SCHLAGEN BIS WALHALLA', 'ARENA GEÖFFNET', 'Brawlhalla'],
  ['ERHEBE DICH, BEFLECKTER', 'GNADENORT · 1 MEILE', 'Elden Ring'], ['VERSUCHE FINGER', 'ABER LOCH', 'Elden Ring'],
  ['ABENTEUERZEIT!', 'NÄCHSTE AUSFAHRT: OOO', 'Adventure Time'], ['MATHEMATISCH!', 'NACHHILFE IM BAUMHAUS', 'Adventure Time'],
  ['ELMORE JUNIOR HIGH', 'ALLE ARTEN WILLKOMMEN', 'Die fantastische Welt von Gumball'], ['MYSTERY SHACK', 'KURIOSITÄTEN · TRAU NIEMANDEM', 'Gravity Falls'],
  ['LACH- UND SACHGESCHICHTEN', 'HEUTE: WIE ENTSTEHT EINE STRASSE', 'Die Sendung mit der Maus'],
  ['FEUERWACHTURM', 'FUNK AUF KANAL 1', 'Firewatch'], ['BETRIEBSSYSTEM SUCHT', 'ERNSTHAFTE BEZIEHUNG', 'Her'],
  // Memes 2017–22
  ['STONKS', 'NUR NACH OBEN', 'Meme'], ['ALLES GUT', '(ES BRENNT)', 'Meme „This is fine“'], ['ES IST MITTWOCH', 'MEINE KERLE', 'Meme'],
  ['DAS IST SEHR VERDÄCHTIG', 'NOTFALLMEETING IN 3 MEILEN', 'Among Us'], ['SEHR STRASSE · VIEL WOW', 'SO NEON', 'Meme „Doge“'],
  ['SARGTRÄGER-TANZSCHULE', 'MIT MUSIK', 'Meme „Coffin Dance“'], ['GROSSES GEHIRN', 'KLEINE AUSFAHRT', 'Meme „Galaxy Brain“'],
];
// Gebäudenamen: [Name, Quelle] – wechseln bei jedem Besuch
const RT_NAMES = {
  3: [['MOONLIGHT DINER', ''], ["FREDDY'S PIZZA & DINER", "Five Nights at Freddy's"], ['DOUBLE R DINER', 'Twin Peaks'], ['PIZZA PLANET', 'Toy Story'],
      ['LOS POLLOS HERMANOS', 'Breaking Bad'], ['DER TROPFENDE KESSEL', 'Harry Potter'], ['GRÜNER DRACHE', 'Der Herr der Ringe'], ['KROSSE KRABBE', 'SpongeBob']],
  6: [['TURBO GAS', ''], ['LAST GAS STATION', 'Last Gas Station'], ['XERO GAS', 'GTA V'], ['NUKA-TANKE', 'Fallout'], ['GASTOWN', 'Mad Max: Fury Road']],
  7: [['PALM MOTEL', ''], ['THE GREAT NORTHERN', 'Twin Peaks'], ['OVERLOOK HOTEL', 'Shining'], ['GRAND BUDAPEST', 'Grand Budapest Hotel']],
  8: [['CHROME-DOKTOR', ''], ['LS CUSTOMS', 'GTA'], ['RIPPERDOC', 'Cyberpunk 2077'], ['SCHROTTPLATZ DEAN', 'Der Gigant aus dem All']],
  9: [['LUCKY 88', ''], ['LUCKY 38', 'Fallout: New Vegas'], ['THE DIAMOND', 'GTA Online']],
  10: [['CLUB ARPEGGIO', ''], ['AFTERLIFE', 'Cyberpunk 2077'], ['BAHAMA MAMAS', 'GTA V']],
};
const RT_NAME_ROW = { 3: 0, 6: 4, 7: 2, 8: 6, 9: 7, 10: 8 };
// Ortsschilder vor jeder Kulisse: [Ort, Quelle]
const RT_TOWNS = [
  [['ISLA NUBLAR', 'Jurassic Park'], ['SEAHAVEN', 'Die Truman Show'], ['CAYO PERICO', 'GTA Online'], ['OCEAN BEACH', 'GTA: Vice City'], ['ITOMORI', 'Your Name'],
   ['BIKINI BOTTOM', 'SpongeBob'], ['SAN JUNIPERO', 'Black Mirror'], ['ARCADIA BAY', 'Life Is Strange'], ['YARA', 'Far Cry 6'], ['MEDICI', 'Just Cause 3']],
  [['NEW VEGAS', 'Fallout: New Vegas'], ['LAS VENTURAS', 'GTA: San Andreas'], ['SANDY SHORES', 'GTA V'], ['ARMADILLO', 'Red Dead Redemption'], ['ZITADELLE', 'Mad Max: Fury Road'], ['MOS EISLEY', 'Star Wars']],
  [['NIGHT CITY', 'Cyberpunk 2077'], ['LOS SANTOS', 'GTA V'], ['VICE CITY', 'GTA: Vice City'], ['LIBERTY CITY', 'GTA IV'], ['GOTHAM CITY', 'The Dark Knight'],
   ['RACCOON CITY', 'Resident Evil'], ['NEO-TOKYO', 'Akira'], ['TOKYO-3', 'Neon Genesis Evangelion'], ['HILL VALLEY', 'Zurück in die Zukunft'], ['QUAHOG', 'Family Guy'],
   ['SAINT DENIS', 'Red Dead Redemption 2'], ['DISTRIKT 12', 'Die Tribute von Panem'], ['ZION', 'Matrix'], ['MUSUTAFU', 'My Hero Academia'],
   ['DAS RASTER', 'Tron'], ['ROCKPORT', 'Need for Speed'], ['ELMORE', 'Die fantastische Welt von Gumball'], ['LOS ANGELES 2019', 'Blade Runner']],
  [['BIFRÖST', 'Marvel'], ['SAN FIERRO', 'GTA: San Andreas'], ['BRÜCKE VON KHAZAD-DÛM', 'Der Herr der Ringe'], ['RAINBOW ROAD', 'Super Mario'], ['TIMBER HEARTH', 'Outer Wilds']],
  [['TWIN PEAKS', 'Twin Peaks'], ['HAWKINS', 'Stranger Things'], ['WINDEN', 'Dark'], ['BRIGHT FALLS', 'Alan Wake 2'], ['HOGSMEADE', 'Harry Potter'],
   ['AUENLAND', 'Der Herr der Ringe'], ['WEISSLAUF', 'Skyrim'], ['BLACKWOOD', 'Until Dawn'], ['HÅRGA', 'Midsommar'], ['WOODSBORO', 'Scream'],
   ['DERRY', 'Es'], ['PELICAN TOWN', 'Stardew Valley'], ['HOPE COUNTY', 'Far Cry 5'], ['GRAVITY FALLS', 'Gravity Falls'], ['OOO', 'Adventure Time'], ['JUMANJI', 'Jumanji']],
];
const RT_TUNNELS = [['LEVEL 0', 'Backrooms'], ['GLEIS 9¾', 'Harry Potter'], ['KANINCHENBAU', 'Matrix'], ['DIE ANDERE SEITE', 'Stranger Things'],
  ['HÖHLE VON WINDEN', 'Dark'], ['MINEN VON MORIA', 'Der Herr der Ringe'], ['TESTKAMMER 19', 'Portal']];
const RT_GRAFFITI = [['REDRUM', 'Shining'], ['NICHT UMDREHEN', 'Slender'], ['FOLGE DEM WEISSEN KANINCHEN', 'Matrix'], ['PLUS ULTRA!', 'My Hero Academia'],
  ['WUBBA LUBBA DUB DUB', 'Rick and Morty'], ['ICH BIN GROOT', 'Marvel'], ['BLEIB', 'Interstellar'], ['DIE EULEN SIND NICHT, WAS SIE SCHEINEN', 'Twin Peaks'],
  ['FREDDY WAR HIER', "Five Nights at Freddy's"], ['ENTSCHLOSSENHEIT', 'Undertale'], ['KRIEG ÄNDERT SICH NIE', 'Fallout'], ['← AUSGANG · AUSGANG →', 'Backrooms'],
  ['WARUM SO ERNST?', 'The Dark Knight'], ['LAUF, FORREST, LAUF!', 'Forrest Gump'], ['AUFWACHEN, SAMURAI', 'Cyberpunk 2077'], ['SEE YOU SPACE COWBOY', 'Cowboy Bebop'],
  ['DIGITIEREN!', 'Digimon'], ['ZWIEBELN HABEN SCHICHTEN', 'Shrek'], ['NI!', 'Die Ritter der Kokosnuss'], ['ES IST MORPHIN-ZEIT', 'Power Rangers'],
  ['WEN RUFST DU AN?', 'Ghostbusters'], ['DAS LEBEN FINDET EINEN WEG', 'Jurassic Park'], ['NICHT WO, SONDERN WANN', 'Dark'], ['FOLGT DEN SPINNEN', 'Harry Potter'],
  ['ICH BIN DER, DER KLOPFT', 'Breaking Bad'], ['DU BIST ENDLICH WACH', 'Skyrim'], ['DER STURM KOMMT', 'Fortnite'], ['NICHT GANZ MEIN TEMPO', 'Whiplash'],
  ['HIER IST JOHNNY!', 'Shining'], ['ES IST KEINE SCHLEIFE', 'Alan Wake 2'], ['STAY WEIRD · 1985', ''], ['NEON FÜR IMMER', ''],
  ['VERSUCHE FINGER, ABER LOCH', 'Elden Ring'], ['NUR MONIKA', 'Doki Doki Literature Club'], ['SUCHT NACH DEM LICHT', 'The Last of Us'],
  ['TRAU NIEMANDEM', 'Gravity Falls'], ['ENDE DER LINIE', 'Tron'], ['WIE TRÄNEN IM REGEN', 'Blade Runner'], ['WIR SCHWEBEN ALLE', 'Es'],
  ['SUPER HOT', 'Superhot'], ['ZEIT ZURÜCKSPULEN', 'Life Is Strange'], ['MATHEMATISCH!', 'Adventure Time'], ['WAHNSINNIGE GESCHWINDIGKEIT', 'Spaceballs']];
const RT_ICONS = {
  diner(c) { c.beginPath(); c.moveTo(6, 82); c.lineTo(6, 46); c.lineTo(94, 46); c.lineTo(94, 82); c.stroke(); c.beginPath(); c.moveTo(2, 46); c.lineTo(98, 46); c.stroke();
    for (const x of [14, 34, 54]) { c.beginPath(); c.rect(x, 54, 14, 14); c.stroke(); } c.beginPath(); c.rect(74, 54, 12, 28); c.stroke(); c.beginPath(); c.rect(22, 12, 56, 20); c.stroke(); c.beginPath(); c.moveTo(50, 32); c.lineTo(50, 46); c.stroke(); },
  fuel(c) { c.beginPath(); c.rect(18, 20, 40, 68); c.stroke(); c.beginPath(); c.rect(26, 30, 24, 16); c.stroke(); c.beginPath(); c.moveTo(58, 36); c.lineTo(72, 36); c.lineTo(78, 46); c.lineTo(78, 74); c.quadraticCurveTo(78, 82, 70, 78); c.lineTo(66, 60); c.stroke(); c.beginPath(); c.moveTo(12, 88); c.lineTo(64, 88); c.stroke(); },
  bed(c) { c.beginPath(); c.moveTo(8, 30); c.lineTo(8, 82); c.moveTo(92, 52); c.lineTo(92, 82); c.moveTo(8, 66); c.lineTo(92, 66); c.moveTo(8, 52); c.lineTo(92, 52); c.stroke(); c.beginPath(); c.arc(26, 42, 9, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(40, 52); c.quadraticCurveTo(44, 36, 60, 38); c.lineTo(90, 44); c.stroke(); },
  wrench(c) { c.beginPath(); c.moveTo(30, 78); c.lineTo(62, 46); c.stroke(); c.beginPath(); c.arc(72, 30, 18, Math.PI * 0.95, Math.PI * 2.55); c.stroke(); c.beginPath(); c.arc(24, 84, 10, 0, Math.PI * 2); c.stroke(); },
  dice(c) { c.beginPath(); c.rect(14, 30, 44, 44); c.stroke(); c.beginPath(); c.moveTo(14, 30); c.lineTo(34, 14); c.lineTo(78, 14); c.lineTo(58, 30); c.moveTo(78, 14); c.lineTo(78, 58); c.lineTo(58, 74); c.stroke();
    for (const [x, y] of [[26, 42], [36, 52], [46, 62]]) { c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.stroke(); } },
  disco(c) { c.beginPath(); c.moveTo(50, 4); c.lineTo(50, 18); c.stroke(); c.beginPath(); c.arc(50, 52, 34, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.ellipse(50, 52, 14, 34, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(16, 52); c.lineTo(84, 52); c.moveTo(21, 36); c.lineTo(79, 36); c.moveTo(21, 68); c.lineTo(79, 68); c.stroke(); },
  dolphin(c) { c.beginPath(); c.moveTo(12, 64); c.quadraticCurveTo(30, 26, 64, 30); c.quadraticCurveTo(80, 32, 88, 40); c.lineTo(78, 42); c.quadraticCurveTo(70, 50, 56, 50); c.quadraticCurveTo(34, 52, 24, 70); c.stroke();
    c.beginPath(); c.moveTo(48, 31); c.lineTo(42, 18); c.lineTo(58, 30); c.stroke(); c.beginPath(); c.moveTo(12, 64); c.lineTo(6, 58); c.moveTo(12, 64); c.lineTo(10, 74); c.stroke();
    c.beginPath(); c.moveTo(18, 84); c.quadraticCurveTo(30, 78, 42, 84); c.quadraticCurveTo(54, 90, 66, 84); c.quadraticCurveTo(78, 78, 90, 84); c.stroke(); },
  ufo(c) { c.beginPath(); c.ellipse(50, 40, 40, 10, 0, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(50, 36, 16, Math.PI, 0); c.stroke(); c.beginPath(); c.moveTo(38, 50); c.lineTo(24, 90); c.moveTo(62, 50); c.lineTo(76, 90); c.stroke(); },
  cow(c) { c.beginPath(); c.rect(22, 40, 50, 26); c.stroke(); c.beginPath(); c.moveTo(72, 44); c.lineTo(88, 40); c.lineTo(92, 52); c.lineTo(78, 56); c.stroke(); c.beginPath(); c.moveTo(84, 40); c.lineTo(86, 32); c.stroke();
    for (const x of [28, 38, 58, 66]) { c.beginPath(); c.moveTo(x, 66); c.lineTo(x, 82); c.stroke(); } c.beginPath(); c.moveTo(22, 44); c.quadraticCurveTo(12, 50, 14, 62); c.stroke(); c.beginPath(); c.arc(40, 52, 5, 0, Math.PI * 2); c.stroke(); },
  vhs(c) { c.beginPath(); c.rect(8, 28, 84, 46); c.stroke(); c.beginPath(); c.rect(22, 40, 56, 20); c.stroke(); c.beginPath(); c.arc(34, 50, 6, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(66, 50, 6, 0, Math.PI * 2); c.stroke(); },
  joystick(c) { c.beginPath(); c.moveTo(14, 70); c.lineTo(86, 70); c.lineTo(80, 86); c.lineTo(20, 86); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(50, 70); c.lineTo(50, 34); c.stroke(); c.beginPath(); c.arc(50, 26, 10, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(72, 64, 5, 0, Math.PI * 2); c.stroke(); },
  icecream(c) { c.beginPath(); c.moveTo(30, 46); c.lineTo(50, 92); c.lineTo(70, 46); c.stroke(); c.beginPath(); c.arc(50, 36, 20, Math.PI * 0.95, Math.PI * 2.05); c.stroke(); c.beginPath(); c.arc(50, 22, 5, 0, Math.PI * 2); c.stroke(); },
  sunset(c) { c.beginPath(); c.arc(50, 52, 32, Math.PI, 0); c.stroke(); for (const [y, w] of [[60, 30], [68, 26], [76, 20]]) { c.beginPath(); c.moveTo(50 - w, y); c.lineTo(50 + w, y); c.stroke(); } c.beginPath(); c.moveTo(4, 52); c.lineTo(96, 52); c.stroke(); },
  vinyl(c) { c.beginPath(); c.arc(50, 50, 38, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(50, 50, 26, 0.3, 1.9); c.stroke(); c.beginPath(); c.arc(50, 50, 9, 0, Math.PI * 2); c.stroke(); },
  headphones(c) { c.beginPath(); c.arc(50, 54, 34, Math.PI, 0); c.stroke(); c.beginPath(); c.rect(10, 54, 16, 28); c.stroke(); c.beginPath(); c.rect(74, 54, 16, 28); c.stroke(); },
  bus(c) { c.beginPath(); c.moveTo(8, 74); c.lineTo(8, 34); c.quadraticCurveTo(8, 24, 18, 24); c.lineTo(80, 24); c.quadraticCurveTo(92, 26, 92, 44); c.lineTo(92, 74); c.closePath(); c.stroke();
    c.beginPath(); c.rect(16, 32, 16, 14); c.rect(38, 32, 16, 14); c.rect(60, 32, 16, 14); c.stroke(); c.beginPath(); c.arc(28, 76, 9, Math.PI, 0); c.stroke(); c.beginPath(); c.arc(74, 76, 9, Math.PI, 0); c.stroke(); },
};
const RT_ICON_ORDER = Object.keys(RT_ICONS);
const RT_IC = Object.fromEntries(RT_ICON_ORDER.map((n, i) => [n, i]));
const RT_GEV = {
  1: { name: 'Panne am Rand', w: 1.0, cool: 150, zones: [0, 1, 3, 4], L: 8 },
  2: { name: 'Band-Bus', w: 1.0, cool: 180, zones: [0, 1, 2, 3, 4], L: 0, move: 0.5, ahead: 115 },
  3: { name: 'Diner', w: 1.6, cool: 240, zones: [0, 1, 4], L: 16, herald: ['diner', 'IN 2 MEILEN'] },
  4: { name: 'Tuner-Gruppe', w: 0.9, cool: 200, zones: [1, 2, 3, 4], L: 0, move: 1.8 },
  5: { name: 'Now playing', w: 2.2, cool: 70, zones: [0, 1, 2, 4], L: 4, needArtist: true },
  6: { name: 'Tankstelle', w: 1.4, cool: 260, zones: [0, 1, 4], L: 15, herald: ['fuel', 'LETZTE TANKSTELLE VOR DEM NICHTS'] },
  7: { name: 'Motel', w: 1.2, cool: 300, zones: [0, 1, 4], L: 30, herald: ['bed', 'ZIMMER FREI'] },
  8: { name: 'Werkstatt', w: 1.0, cool: 300, zones: [1, 2], L: 16, herald: ['wrench', 'IN 2 MEILEN'] },
  9: { name: 'Casino', w: 0.8, cool: 400, zones: [1, 2], L: 22, herald: ['dice', 'IN 2 MEILEN'] },
  10: { name: 'Club', w: 0.9, cool: 400, zones: [2], L: 18, herald: ['disco', 'HEUTE: SYNTHWAVE-NACHT'] },
  11: { name: 'Werbetafel', w: 5.0, cool: 25, zones: [0, 1, 2, 3, 4], L: 6 },
  12: { name: 'Tofu-Lieferwagen', w: 0.35, cool: 600, zones: [1, 2, 3, 4], L: 0, move: 2.4, herald: ['headphones', 'DRIFTEN ERLAUBT', 'EUROBEAT-ZONE', 'Initial D'] },
};
const RT_VEHICLES = [2, 4, 12];
const RT_SEV = {
  1: { name: 'Sternschnuppe', w: 1.2, cool: 60, zones: [0, 1, 2, 3, 4], dur: 2.6 },
  2: { name: 'Polarlicht', w: 0.4, cool: 420, zones: [0, 1, 3, 4], dur: 28 },
  3: { name: 'Delfin', w: 0.6, cool: 240, zones: [0, 3], dur: 3.4, herald: ['dolphin', 'DELFINE KREUZEN', '', ''] },
  4: { name: 'UFO', w: 0.25, cool: 900, zones: [1, 4], dur: 16, herald: ['cow', 'ACHTUNG KÜHE', 'UFO-SICHTUNGEN', ''] },
  5: { name: 'Regen', w: 0.45, cool: 420, zones: [0, 2, 3, 4], dur: 55 },
  6: { name: 'Gewitter', w: 0.5, cool: 400, zones: [1, 2, 3, 4], dur: 30 },
};
// Straßenschilder ohne Ereignis: [Symbol, oben, unten, Quelle, Kulissen]
const RT_DECO = [['vhs', 'VIDEOTHEK 24H', 'NÄCHSTE AUSFAHRT', ''], ['joystick', 'SPEICHERPUNKT', 'IN 1 MEILE', ''], ['icecream', 'EISDIELE', '', ''],
  ['sunset', 'SONNENUNTERGANG', 'NÄCHSTE 500 MEILEN', ''], ['vinyl', 'PLATTENLADEN', 'NÄCHSTE AUSFAHRT', ''], ['headphones', 'KOPFHÖRER AUF', '', ''],
  ['dice', 'WURF AUF WAHRNEHMUNG', 'DU ENTDECKST: EIN SCHILD', 'Dungeons & Dragons'], ['ufo', 'AREA 51 · 20 MEILEN', 'SIE KÖNNEN NICHT ALLE AUFHALTEN', 'Meme 2019', [1]],
  ['bus', 'SIND WIR BALD DA?', 'NEIN.', 'Shrek'], ['joystick', 'DRS-ZONE', 'ÜBERHOLEN ERLAUBT', 'Formel 1'],
  ['dolphin', 'MACHT’S GUT', 'UND DANKE FÜR DEN FISCH', 'Per Anhalter durch die Galaxis', [0, 3]], ['wrench', 'BAUSTELLE', 'DU KANNST NICHT VORBEI', 'Der Herr der Ringe'],
  ['fuel', 'NÄCHSTE TANKE', '300 MEILEN', 'Mad Max: Fury Road', [1]], ['cow', 'WILDWECHSEL', 'AUCH DEMOGORGONS', 'Stranger Things', [4]],
  ['joystick', 'GLEIS 9¾', 'NÄCHSTE AUSFAHRT', 'Harry Potter'], ['sunset', 'DIE STRASSE GEHT IMMER WEITER', '', 'Der Herr der Ringe', [4, 1]]];
const RT_ZONES = ['Strand', 'Wüste', 'Stadt', 'Brücke', 'Wald'];
const RT_SPAWN = 250, RT_HERALD_S = 30;
const rtPick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const RT = window.RT = {
  ok: false, prog: null, U: {}, target: null, textTex: null, iconTex: null, textCv: null,
  tempo: 1, evSetting: 1, ownAds: [], bag: [], gBag: [], townBag: {}, artist: '', lastCols: [[1, 0.25, 0.7], [0.2, 0.9, 1], [0.7, 0.4, 1]],
  S: { t: 0, z: 0, speed: 7, speedBase: 7, beat: 0, prevPh: 0, locked: false, zA: 0, zB: 0, zBound: -1e6, zoneT: 0,
       g: null, gWait: 10, s: null, sWait: 25, h: null, hWait: 45, pendSky: 0, pendGround: 0, rain: 0, flash: 0, flashX: 0, flashC: [1, 1, 1],
       storm: 0, bolt: 0, boltSeed: 1, town: null, townOut: null, curTown: null, brake: 0, tun: null, tunWait: 150, inTun: 0, cool: {}, adText: '', adSrc: '', hSrc: '', bSrc: '', bName: '' },
  init() {
    if (!IS_GL2) return;
    const VS = '#version 300 es\nin vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
    this.prog = makeProgram(VS, RT_FS);
    if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) { console.warn('Roadtrip-Shader nicht verfügbar – alte Synthwave-Fahrt bleibt'); return; }
    for (const n of ['res', 't', 'z', 'beat', 'zA', 'zB', 'zBound', 'c1', 'c2', 'c3', 'gev', 'gW', 'gS', 'gV', 'gT', 'gL', 'sev', 'sT', 'rain', 'flash', 'flashX', 'text', 'icons',
      'hW', 'hI', 'hA', 'hB', 'hS', 'flashC', 'storm', 'bolt', 'boltSeed', 'tunA', 'tunB', 'inTun', 'townW', 'townOutW', 'brake', 'adSrc', 'hSrc', 'bSrc', 'forest', 'q'])
      this.U[n] = gl.getUniformLocation(this.prog, 'u_' + n);
    this.textCv = document.createElement('canvas'); this.textCv.width = 2048; this.textCv.height = 128 * RT_NR;
    RT_ROWS.forEach((w, i) => this.drawRow(i, w));
    this.textTex = gl.createTexture(); this.uploadText();
    this.iconTex = this.buildIcons();
    try { this.ownAds = JSON.parse(LS.get('kal.ownAds') || '[]'); } catch (e) { this.ownAds = []; }
    this.S.tunWait = 120 + Math.random() * 120;
    this.ok = true;
  },
  drawRow(i, w) {
    const c = this.textCv.getContext('2d'), x0 = (i % 2) * 1024, y0 = Math.floor(i / 2) * 128;
    c.save(); c.fillStyle = '#000'; c.fillRect(x0, y0, 1024, 128); c.beginPath(); c.rect(x0, y0, 1024, 128); c.clip();
    if (i >= 23 && i <= 27) { this.drawGraffiti(c, x0, y0, w, i); c.restore(); return; }
    const kanji = i >= 36 && i <= 39, town = i === 19 || i === 20 || i === 40 || i === 41 || i === 15 || i === 16;
    const plain = (i >= 28 && i <= 32) || i === 21 || i === 22 || i === 35 || i === 34 || kanji;
    const font = kanji ? (f) => `900 ${f}px "Yu Gothic", "Meiryo", "MS Gothic", "Noto Sans CJK JP", "Noto Sans CJK SC", sans-serif`
               : (plain || town) ? (f) => `bold ${f}px "Arial Narrow", "Segoe UI", Arial, sans-serif`
               : (f) => `italic 800 ${f}px "Trebuchet MS", "Arial Black", system-ui, sans-serif`;
    let fs = kanji ? 112 : 92; c.font = font(fs); while (c.measureText(w).width > (kanji ? 320 : 940) && fs > 10) { fs -= 2; c.font = font(fs); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const glow = plain ? [[0, 1]] : [[20, 0.55], [7, 0.9], [0, 1]];
    for (const [blur, a] of glow) { c.shadowColor = '#fff'; c.shadowBlur = blur; c.fillStyle = `rgba(255,255,255,${a})`; c.fillText(w, x0 + 512, y0 + 67); }
    c.restore();
  },
  // Graffiti-Stück in eine Atlas-Zeile zeichnen: Rot = Füllung, Grün = dicke Kontur. Buchstaben leicht verdreht und versetzt,
  // dazu Farbnasen und Spritzer. Der Shader färbt es in den Cover-Farben ein.
  drawGraffiti(c, x0, y0, w, seed) {
    let r = (seed * 7919 + w.length * 104729) % 233280;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const font = (f) => `${f}px Impact, Anton, Haettenschweiler, "Arial Black", sans-serif`;
    const chars = [...w];
    let fs = 80; c.font = font(fs);
    const width = () => chars.reduce((a, ch) => a + c.measureText(ch).width, 0) + (chars.length - 1) * fs * 0.03;
    while (width() > 880 && fs > 14) { fs -= 2; c.font = font(fs); }
    let x = x0 + 512 - width() / 2; const base = y0 + 14 + fs * 0.8;
    const placed = chars.map(ch => { const cw = c.measureText(ch).width, P = { ch, x: x + cw / 2, cw, rot: (rnd() - 0.5) * 0.24, dy: (rnd() - 0.5) * fs * 0.14 }; x += cw + fs * 0.03; return P; });
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const each = (fn) => placed.forEach(P => { c.save(); c.translate(P.x, base + P.dy); c.rotate(P.rot); fn(P.ch); c.restore(); });
    c.fillStyle = c.strokeStyle = 'rgb(0,255,0)'; c.lineWidth = Math.max(4, fs * 0.22);
    each(ch => { c.strokeText(ch, 0, 0); c.fillText(ch, 0, 0); });
    c.fillStyle = 'rgb(255,255,0)';
    each(ch => c.fillText(ch, 0, 0));
    const letters = placed.filter(P => P.ch.trim());
    for (let k = 0; k < Math.max(4, letters.length); k++) {                      // Farbnasen
      const P = letters[Math.floor(rnd() * letters.length)]; if (!P) break;
      const dx = P.x + (rnd() - 0.5) * P.cw * 0.6, top = base + P.dy - 6, len = 8 + rnd() * Math.max(4, y0 + 122 - top - 8), wd = 2 + rnd() * 3.5;
      c.fillRect(dx - wd / 2, top, wd, len); c.beginPath(); c.arc(dx, top + len, wd * 0.85, 0, Math.PI * 2); c.fill();
    }
    const half = width() / 2 + 40;
    for (let k = 0; k < 30; k++) { c.beginPath(); c.arc(x0 + 512 + (rnd() * 2 - 1) * half, y0 + 6 + rnd() * 116, 0.8 + rnd() * rnd() * 5, 0, Math.PI * 2); c.fill(); }   // Spritzer
  },
  uploadText() {
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.textTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.textCv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  },
  setRows(pairs) { for (const [i, w] of pairs) { RT_ROWS[i] = w; this.drawRow(i, w); } this.uploadText(); },
  buildIcons() {
    const S = 1024, cell = 256, k = 1.68, c2 = document.createElement('canvas'); c2.width = S; c2.height = S;
    const c = c2.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
    RT_ICON_ORDER.forEach((n, i) => { const x = (i % 4) * cell + 44, y = Math.floor(i / 4) * cell + 44;
      for (const [lw, blur, col] of [[5.5, 15, 'rgba(255,255,255,0.55)'], [3, 5, 'rgba(255,255,255,0.85)'], [1.3, 0, '#fff']]) {
        c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.shadowColor = '#fff'; c.shadowBlur = blur; c.lineWidth = lw; RT_ICONS[n](c); c.restore(); } });
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
  },
  setOwnAds(text) {
    this.ownAds = text.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [a, b, c] = l.split('|'); return [(a || '').trim().toUpperCase(), (b || '').trim().toUpperCase(), (c || '').trim()]; }).slice(0, 40);
    LS.set('kal.ownAds', JSON.stringify(this.ownAds)); this.bag = [];
  },
  nextAd() {                                              // Mischbeutel: keine Wiederholung, bis alle einmal dran waren; eigene Tafeln öfter
    if (!this.bag.length) {
      const all = [...RT_ADS, ...this.ownAds, ...this.ownAds, ...this.ownAds];
      this.bag = all.map(a => [Math.random(), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    }
    return this.bag.pop();
  },
  showAd(ad) {
    const S = this.S; S.adText = ad[0] + ' / ' + ad[1]; S.adSrc = ad[2] || '';
    this.setRows([[13, ad[0]], [14, ad[1] || ''], [21, S.adSrc ? 'aus: ' + S.adSrc : '']]);
  },
  graffitiSet() {
    if (this.gBag.length < 5) this.gBag = RT_GRAFFITI.map(a => [Math.random(), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    const rows = [];
    for (let i = 0; i < 5; i++) { const g = this.gBag.pop(); rows.push([23 + i, g[0]], [28 + i, g[1] ? '— ' + g[1] : '']); }
    const kj = RT_KANJI.map(a => [Math.random(), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    for (let i = 0; i < 4; i++) rows.push([36 + i, kj[i]]);
    this.setRows(rows);
  },
  curZone() { const S = this.S; return S.z > S.zBound + 20 ? S.zB : S.zA; },
  placeHerald(icon, a, b, src, W, side) {
    const S = this.S; S.h = { W, icon: RT_IC[icon], side, hasB: !!b, text: a }; S.hSrc = src || '';
    this.setRows([[15, a], [16, b || ''], [22, src ? 'aus: ' + src : '']]);
  },
  startGround(k, instant) {
    const S = this.S;
    if (RT_GEV[k].needArtist && !this.artist) k = 11;
    const E = RT_GEV[k];
    const side = (k === 4 || k === 2 || k === 12) ? -1 : (k === 1 ? 1 : (Math.random() < 0.5 ? 1 : -1));
    // Gebäude bekommen einen wechselnden Namen (oft eine Anspielung)
    if (RT_NAMES[k]) {
      const [name, src] = rtPick(RT_NAMES[k]);
      S.bName = name; S.bSrc = src;
      const rows = [[RT_NAME_ROW[k], name], [35, src ? 'aus: ' + src : '']];
      if (k === 9) rows.push([12, 'CASINO']);
      this.setRows(rows);
    } else { S.bSrc = ''; }
    if (E.herald && !instant && !S.h) {
      if (k === 12) this.placeHerald(E.herald[0], E.herald[2], E.herald[1], E.herald[3], S.z + RT_SPAWN, -1);
      else this.placeHerald(E.herald[0], S.bName, E.herald[1], S.bSrc, S.z + RT_SPAWN, side);
      if (E.move) { S.pendGround = k; S.cool['g' + k] = S.t; return; }          // Fahrzeug kommt, wenn das Schild vorbei ist
    }
    let W;
    if (E.move && !E.ahead) W = S.z - 10;                                          // kommt von hinten
    else if (E.ahead) W = S.z + E.ahead;
    else W = S.z + RT_SPAWN + (E.herald && !instant ? S.speed * RT_HERALD_S : 0);
    if (k === 11) this.showAd(this.nextAd());
    S.g = { k, W, side, t: 0 };
    S.cool['g' + k] = S.t;
  },
  startSky(k, instant) {
    const S = this.S, E = RT_SEV[k];
    if (k === 3 && ![0, 3].includes(this.curZone())) return false;
    S.cool['s' + k] = S.t;
    if (E.herald && !instant && !S.h && !S.tun) { const H = E.herald; this.placeHerald(H[0], H[1], H[2], H[3], S.z + RT_SPAWN, k === 3 ? -1 : 1); S.pendSky = k; return true; }
    S.s = { k, t: 0, dur: E.dur }; return true;
  },
  pick(table, prefix) {
    const S = this.S, z = this.curZone(), cand = [];
    for (const [k, E] of Object.entries(table)) {
      if (!E.zones.includes(z)) continue;
      if (E.needArtist && !this.artist) continue;
      if (prefix === 'g' && S.tun && !RT_VEHICLES.includes(+k)) continue;       // im Tunnel-Abschnitt nur Fahrzeuge
      const last = S.cool[prefix + k]; if (last !== undefined && S.t - last < E.cool) continue;
      if (E.herald && (S.h || S.tun)) continue;
      cand.push([+k, E.w]);
    }
    if (!cand.length) return 0;
    let r = Math.random() * cand.reduce((a, c) => a + c[1], 0);
    for (const [k, w] of cand) { r -= w; if (r <= 0) return k; }
    return cand[cand.length - 1][0];
  },
  pickTown(z) {                                           // Mischbeutel je Kulisse: kein Ort wiederholt sich, bevor alle dran waren
    let bag = this.townBag[z];
    if (!bag || !bag.length) {
      bag = this.townBag[z] = RT_TOWNS[z].map(a => [Math.random(), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      if (this.S.curTown && bag.length > 1 && bag[bag.length - 1][0] === this.S.curTown[0]) bag.unshift(bag.pop());
    }
    return bag.pop();
  },
  nextZone() {
    const S = this.S;
    if ((S.zBound > S.z - 80 && S.zA !== S.zB) || S.tun) return;
    const opts = [0, 1, 2, 3, 4].filter(z => z !== S.zA);
    S.zB = rtPick(opts);
    S.zBound = S.z + 260; S.zoneT = 0;
    if (!S.curTown) S.curTown = this.pickTown(S.zA);
    const [name, src] = this.pickTown(S.zB);
    // Ortsausgang (alter Ort durchgestrichen, darunter der nächste) – danach Ortseingang des neuen Orts
    S.townOut = { W: S.zBound - 55, name: S.curTown[0] };
    S.town = { W: S.zBound + 18, name, src };
    S.nextTown = [name, src];
    this.setRows([[40, S.curTown[0]], [41, 'NÄCHSTER ORT: ' + name], [19, name], [20, 'KREIS: ' + src.toUpperCase()]]);
  },
  startTunnel() {
    const S = this.S, [name, src] = rtPick(RT_TUNNELS);
    S.tun = { A: S.z + 260, B: S.z + 260 + 230, name, src };
    this.setRows([[33, name], [34, 'aus: ' + src]]);
    this.graffitiSet();
  },
  randomNow() {                                           // Taste B: sofort etwas am Straßenrand
    const k = this.pick(RT_GEV, 'g') || 11; this.S.g = null; this.startGround(k, true); return RT_GEV[k].name;
  },
  // ctx: { dt, bpm, lockOk, beatPh, down, paused, idle }
  step(ctx) {
    const S = this.S, dt = ctx.dt, f = [1.8, 1, 0.55][this.evSetting];
    S.t += dt; S.zoneT += dt;
    // Tempo: 2 Gitterlinien (4 Einheiten) pro Schlag × Fahrt-Tempo; zwischen Songs sanft beschleunigen/bremsen
    S.beat += dt * ctx.bpm / 60;
    const d = 4 * this.tempo, target = ctx.paused ? 0 : d * ctx.bpm / 60 * (1 - 0.35 * ctx.idle);
    S.speedBase += (target - S.speedBase) * Math.min(1, dt / (ctx.paused ? 0.45 : (S.speedBase < target * 0.5 ? 1.8 : 6)));   // Leertaste: zügig anhalten
    S.brake += ((ctx.paused ? 1 : 0) - S.brake) * Math.min(1, dt / 0.15);
    let corr = 0;
    S.locked = ctx.lockOk && !ctx.paused && ctx.idle < 0.5 && Math.abs(S.speedBase - target) < 0.04 * target;
    if (S.locked) {
      const gridPh = (((S.z + 2.2) / d) % 1 + 1) % 1;
      let err = ctx.beatPh - gridPh; err -= Math.round(err);
      corr = Math.max(-0.12 * target, Math.min(0.12 * target, err * d * 0.8));
    }
    S.speed = Math.max(0, S.speedBase + corr);
    S.z += dt * S.speed;
    const onBeat = ctx.beatPh < S.prevPh - 0.5; S.prevPh = ctx.beatPh;
    if (S.zA !== S.zB && S.z > S.zBound + 75) S.zA = S.zB;
    if (S.zoneT > 90) this.nextZone();
    if (S.townOut && S.townOut.W - S.z < -12) S.townOut = null;
    if (S.town && S.town.W - S.z < -12) { S.town = null; S.curTown = S.nextTown; }
    // Tunnel
    if (S.tun) { if (S.z > S.tun.B + 15) { S.tun = null; S.tunWait = (200 + Math.random() * 160) * f; } }
    else {
      S.tunWait -= dt;
      const free = (!S.g || RT_VEHICLES.includes(S.g.k)) && !S.h && !S.pendGround && !S.pendSky && S.zA === S.zB && S.zoneT < 50 && this.curZone() !== 3;
      if (S.tunWait <= 0 && free) this.startTunnel();
    }
    const inT = S.tun && S.z > S.tun.A + 2 && S.z < S.tun.B - 2 ? 1 : 0;
    S.inTun += (inT - S.inTun) * Math.min(1, dt / 0.6);
    // Straßenschild
    if (S.h && S.h.W - S.z < -12) S.h = null;
    if (S.pendSky && (!S.h || S.h.W - S.z < -4)) { const k = S.pendSky; S.pendSky = 0; S.s = { k, t: 0, dur: RT_SEV[k].dur }; }
    if (S.pendGround && (!S.h || S.h.W - S.z < -2) && !S.g) { const k = S.pendGround; S.pendGround = 0; this.startGround(k, true); }
    if (!S.h && !S.pendGround && !S.pendSky && !S.tun) {
      S.hWait -= dt;
      if (S.hWait <= 0 && (S.g || S.gWait > 20)) {
        const z = this.curZone(), D = rtPick(RT_DECO.filter(D => !D[4] || D[4].includes(z)));
        this.placeHerald(D[0], D[1], D[2], D[3], S.z + RT_SPAWN, Math.random() < 0.5 ? 1 : -1);
        S.hWait = (80 + Math.random() * 70) * f;
      }
    }
    // Boden-Ereignis
    if (S.g) {
      const E = RT_GEV[S.g.k]; S.g.t += dt;
      if (E.move) S.g.W += E.move * S.speed * dt;
      const Z = S.g.W - S.z;
      if (Z + E.L < -15 || (E.move > 1 && Z > 235 && S.g.t > 5) || S.g.t > 300) { S.g = null; S.gWait = (10 + Math.random() * 18) * f; }
    } else if (!S.pendGround) {
      S.gWait -= dt;
      if (S.gWait <= 0) { const k = this.pick(RT_GEV, 'g'); if (k) this.startGround(k); else S.gWait = 5; }
    }
    // Himmel / Wetter
    if (S.s) { S.s.t += dt; if (S.s.t >= S.s.dur) { S.s = null; S.sWait = (25 + Math.random() * 40) * f; } }
    else if (!S.pendSky) { S.sWait -= dt; if (S.sWait <= 0) { const k = this.pick(RT_SEV, 's'); if (!k || !this.startSky(k)) S.sWait = 8; } }
    const sk = S.s ? S.s.k : 0, sp = S.s ? S.s.t / S.s.dur : 0;
    const env = Math.min(1, Math.min(sp / 0.15, (1 - sp) / 0.2));
    S.rain += ((sk === 5 || sk === 6 ? env * (sk === 6 ? 0.55 : 1) : 0) - S.rain) * Math.min(1, dt / 2);
    S.storm += ((sk === 6 ? env : 0) - S.storm) * Math.min(1, dt / 2);
    // Gewitter: Blitze auf dem Schlag (am Taktanfang öfter), in den Cover-Farben
    S.flash *= Math.exp(-dt * 7); S.bolt *= Math.exp(-dt * 9);
    if (S.storm > 0.2 && onBeat && Math.random() < (ctx.down ? 0.55 : 0.18) * S.storm) {
      S.flash = 0.8 + Math.random() * 0.5; S.flashX = (Math.random() * 2 - 1) * 1.3; S.flashC = rtPick(this.lastCols);
      if (Math.random() < 0.45) { S.bolt = 1; S.boltSeed = Math.floor(Math.random() * 1000); }
    }
  },
  setArtist(name) {
    const a = (name || '').split(',')[0].trim().toUpperCase();
    if (a === this.artist) return;
    this.artist = a; this.setRows([[17, a || 'THE ARPEGGIOS']]);
  },
  neon(c, def) {                                          // Cover-/Palettenfarbe -> leuchtende Neonfarbe
    const m = Math.max(c[0], c[1], c[2], 0.05); let v = c.map(x => x / m);
    const avg = (v[0] + v[1] + v[2]) / 3; v = v.map(x => Math.max(0, avg + (x - avg) * 1.6));
    const m2 = Math.max(v[0], v[1], v[2], 0.05);
    return v.map((x, i) => Math.min(1, x / m2) * 0.75 + def[i] * 0.25);
  },
  render(w, h, beat, cols, dst) {
    if (!dst && (!this.target || this.target.w !== w || this.target.h !== h)) {
      if (this.target) { gl.deleteTexture(this.target.tex); gl.deleteFramebuffer(this.target.fb); }
      this.target = makeTarget(w, h);
    }
    const S = this.S, U = this.U;
    const nc = [this.neon(cols[0], [1.0, 0.25, 0.7]), this.neon(cols[1], [0.2, 0.9, 1.0]), this.neon(cols[2], [0.7, 0.4, 1.0])];
    this.lastCols = nc;
    gl.useProgram(this.prog);
    gl.uniform2f(U.res, w, h); gl.uniform1f(U.t, S.t); gl.uniform1f(U.z, S.z); gl.uniform1f(U.beat, beat);
    gl.uniform1f(U.zA, S.zA); gl.uniform1f(U.zB, S.zB); gl.uniform1f(U.zBound, S.zBound);
    gl.uniform3fv(U.c1, nc[0]); gl.uniform3fv(U.c2, nc[1]); gl.uniform3fv(U.c3, nc[2]);
    const g = S.g;
    gl.uniform1f(U.gev, g ? g.k : 0); gl.uniform1f(U.gW, g ? g.W : 0); gl.uniform1f(U.gS, g ? g.side : 1);
    gl.uniform1f(U.gV, 0); gl.uniform1f(U.gT, g ? g.t : 0); gl.uniform1f(U.gL, g ? RT_GEV[g.k].L : 0);
    gl.uniform1f(U.sev, S.s ? S.s.k : 0); gl.uniform1f(U.sT, S.s ? S.s.t / S.s.dur : 0);
    gl.uniform1f(U.rain, S.rain); gl.uniform1f(U.flash, S.flash); gl.uniform1f(U.flashX, S.flashX); gl.uniform3fv(U.flashC, S.flashC);
    gl.uniform1f(U.storm, S.storm); gl.uniform1f(U.bolt, S.bolt); gl.uniform1f(U.boltSeed, S.boltSeed);
    const hh = S.h;
    gl.uniform1f(U.hW, hh ? hh.W : 0); gl.uniform1f(U.hI, hh ? hh.icon : 0); gl.uniform1f(U.hA, 15); gl.uniform1f(U.hB, hh && hh.hasB ? 16 : -1); gl.uniform1f(U.hS, hh ? hh.side : 1);
    gl.uniform1f(U.hSrc, hh && S.hSrc ? 1 : 0);
    gl.uniform1f(U.adSrc, g && g.k === 11 && S.adSrc ? 1 : 0);
    gl.uniform1f(U.bSrc, g && RT_NAMES[g.k] && S.bSrc ? 1 : 0);
    gl.uniform1f(U.townW, S.town ? S.town.W : 0); gl.uniform1f(U.townOutW, S.townOut ? S.townOut.W : 0); gl.uniform1f(U.brake, S.brake);
    gl.uniform1f(U.tunA, S.tun ? S.tun.A : 0); gl.uniform1f(U.tunB, S.tun ? S.tun.B : 0); gl.uniform1f(U.inTun, S.inTun);
    gl.uniform1f(U.forest, (S.zA === 4 || S.zB === 4) ? 1 : 0);
    gl.uniform1f(U.q, PERF.cur().q);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.textTex); gl.uniform1i(U.text, 5);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.iconTex); gl.uniform1i(U.icons, 6);
    drawTo(dst || this.target);
  },
  describe() {                                            // für Geschmacks-Notizen
    const S = this.S;
    return { kulisse: RT_ZONES[this.curZone()], ereignis: S.g ? (RT_NAMES[S.g.k] ? S.bName : RT_GEV[S.g.k].name) : '', himmel: S.s ? RT_SEV[S.s.k].name : '',
             tafel: S.g && S.g.k === 11 ? S.adText + (S.adSrc ? ' (' + S.adSrc + ')' : '') : '', schild: S.h ? S.h.text : '',
             ort: S.curTown ? S.curTown[0] : '', tunnel: S.tun ? S.tun.name : '' };
  },
};
// ==== ROADTRIP END
