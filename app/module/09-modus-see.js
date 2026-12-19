// Kaleidoscope – Modus „Stürmische See“: ein Schiff im Sturm, gerechnet als kleines Pixel-Bild.
// Stil „Pixel“: feste 32-Farben-Palette wie echte Pixel-Art. Stil „1-Bit“: Hommage an den Look von „Return of the Obra Dinn“
// (zwei Farben, Umrisse, Raster-Schattierung) – nur die Technik, Schiff und Szenen sind eigene.
// Musik: die große Dünung läuft im Takt (alle 2 Takte, bei schnellen Songs alle 4), Bass hebt den Seegang langsam an,
// ein Drop schickt eine Riesenwelle (im 1-Bit-Stil friert kurz davor die Zeit ein und die Kamera fährt um das Schiff),
// Blitze kommen auf dem Beat in den Cover-Farben. Das Schiff schwimmt mit eigener Physik (misst die Wellen an Bug, Heck, Seiten).
// Tasten im Modus: B = Blitz, S = Schiff wechseln, P = Stil wechseln (Pixel/1-Bit), Z = Moment einfrieren, Leertaste = Zeit anhalten (Kamera kreist)
// ==== SEE START
const SEA_WAVES = [
  { a: 0.10, k: 0.060, h: 2.6, w: 0 },      // Dünung: Phase kommt aus der Musik-Uhr
  { a: 0.55, k: 0.105, h: 1.2, w: 0.85 },
  { a: -0.45, k: 0.14, h: 0.85, w: 1.05 },
  { a: 1.25, k: 0.21, h: 0.48, w: 1.35 },
  { a: -1.0, k: 0.31, h: 0.30, w: 1.7 },
  { a: 0.3, k: 0.47, h: 0.18, w: 2.1 },
  { a: 2.2, k: 0.66, h: 0.11, w: 2.6 },
];
const SEA_NW = SEA_WAVES.length;
SEA_WAVES.forEach((w, i) => { w.dx = Math.sin(w.a); w.dz = Math.cos(w.a); w.ph = i * 1.7; w.ph0 = w.ph; });
const SEA_ROWS = [180, 225, 288, 360];
const SEA_BITPAL = [['#2b2117', '#efe4c8'], ['#2a1200', '#ffb347'], ['#06210f', '#8cff9c'], null];   // Papier, Bernstein, Phosphor, Cover

const SEA_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res; uniform float u_t;
uniform vec4 u_w[${SEA_NW}];                 // dx, dz, k, h
uniform float u_ph[${SEA_NW}];               // aktuelle Phase je Welle
uniform float u_amp, u_travel, u_rOn, u_rPos, u_rAmp, u_rW;
uniform vec3 u_ro, u_ta;                 // Kamera
uniform vec3 u_sp; uniform mat3 u_sR;    // Schiff: Position, Drehung (Welt->Schiff = transpose)
uniform float u_ship;                    // 0 Brigg, 1 Kutter
uniform float u_flash, u_flashX, u_storm; uniform vec3 u_flashCol;
uniform vec2 u_bolt[24]; uniform float u_boltN, u_boltA;
uniform vec3 u_lamp;                     // Laterne (Welt)
uniform vec3 u_pal[32]; uniform float u_dith;   // Pixel-Stil: feste Palette
uniform float u_out;                                // 0 = Farbe, 1 = Daten für 1-Bit-Durchgang

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float fbm3(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ s += a * noise(p); p = p * 2.1 + 9.7; a *= 0.5; } return s / 0.875; }

float waveH(vec2 p, int lod){
  float h = 0.0;
  for (int i = 0; i < ${SEA_NW}; i++){
    if (i >= lod) break;
    vec4 w = u_w[i];
    float th = dot(w.xy, vec2(p.x, p.y + u_travel)) * w.z + u_ph[i];
    float v = 0.5 + 0.5 * sin(th);
    h += w.w * (v * v * 2.0 - 0.75);
  }
  h *= u_amp;
  if (u_rOn > 0.5){ float r = (p.y + u_travel) - u_rPos; h += u_rAmp * exp(-r * r / (u_rW * u_rW)); }
  return h;
}

// ---------------- Schiff als Formen ----------------
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
void U(inout vec2 r, float d, float m){ if (d < r.x) r = vec2(d, m); }
// Rumpf: Breite und Deckhöhe abhängig von der Länge (Bug schmal, Achterdeck erhöht)
float hullW(float z, float len, float beam, float bowT){ return beam * (1.0 - 0.82 * smoothstep(bowT, len, z)) * (1.0 - 0.22 * smoothstep(-len * 0.55, -len, z)); }
float deckH(float z, float len, float bowT, float deck0, float sheer, float qd){ return deck0 + sheer * smoothstep(bowT, len, z) + qd * smoothstep(-len * 0.5, -len * 0.58, z); }
float hull(vec3 p, float len, float beam, float bowT, float deck0, float sheer, float qd){
  float hw = hullW(p.z, len, beam, bowT), deck = deckH(p.z, len, bowT, deck0, sheer, qd);
  vec2 cs = vec2(p.x / hw, (p.y - 0.2) / 1.9);
  float d = (length(vec2(cs.x, min(cs.y, 0.0))) - 1.0) * min(hw, 1.9) * 0.7;
  d = max(d, p.y - deck);
  d = max(d, abs(p.z) - len);
  return d;
}
// Schanzkleid/Reling: dünne Wand entlang der Bordkante
float bulwark(vec3 p, float len, float beam, float bowT, float deck0, float sheer, float qd, float hgt){
  float hw = hullW(p.z, len, beam, bowT), deck = deckH(p.z, len, bowT, deck0, sheer, qd);
  return max(max(abs(abs(p.x) - hw * 0.97 + 0.07) - 0.07, abs(p.y - deck - hgt * 0.5) - hgt * 0.5), abs(p.z) - len * 0.96) * 0.8;
}
float sdTri(vec2 p, vec2 a, vec2 b, vec2 c){             // Dreieck (2D), für die Fock
  vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0), pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0), pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float sg = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), sg * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(pq1, pq1), sg * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(pq2, pq2), sg * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
float sdTorusZ(vec3 p, float R, float r){ return length(vec2(length(p.xy) - R, p.z)) - r; }
float sdCylY(vec3 p, float r, float h){ vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdCylX(vec3 p, float r, float h){ vec2 d = abs(vec2(length(p.yz), p.x)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
void person(inout vec2 r, vec3 p, vec3 at, float mat){         // kleine Figur: Körper + Kopf
  U(r, sdCap(p, at, at + vec3(0, 0.75, 0), 0.2), mat);
  U(r, length(p - at - vec3(0, 1.02, 0)) - 0.16, 8.0);
}

vec2 brig(vec3 p){
  const float L = 8.6, B = 2.3, BT = 2.5, D0 = 1.15, SH = 0.7, QD = 1.0;
  vec2 r = vec2(hull(p, L, B, BT, D0, SH, QD), 1.0);
  U(r, bulwark(p, L, B, BT, D0, SH, QD, 0.55), 1.0);                                      // Schanzkleid
  U(r, sdCap(p, vec3(0, 1, 3.2), vec3(0, 13.5, 3.2), 0.17), 2.0);                         // Fockmast
  U(r, sdCap(p, vec3(0, 1, -2.4), vec3(0, 12.5, -2.4), 0.17), 2.0);                       // Großmast
  U(r, sdCap(p, vec3(0, 1.7, 8.2), vec3(0, 3.9, 12.6), 0.12), 2.0);                       // Bugspriet
  U(r, sdCylY(p - vec3(0, 9.6, 3.2), 0.62, 0.22), 2.0);                                   // Krähennest
  float flap = sin(u_t * 9.0 + p.x * 2.0) * 0.12;
  for (int j = 0; j < 2; j++){
    float z0 = j == 0 ? 3.2 : -2.4;
    for (int i = 0; i < 3; i++){
      float y0 = 4.6 + float(i) * 2.9 - float(j) * 0.4, hw = 3.4 - float(i) * 0.65;
      U(r, sdBox(p - vec3(0, y0 + 2.5, z0), vec3(hw + 0.25, 0.08, 0.08)), 2.0);          // Rah
      vec3 q = p - vec3(0, y0 + 1.25, z0 + 0.25);
      q.z -= 0.75 * (1.0 - (q.x / hw) * (q.x / hw)) * (0.6 + 0.4 * smoothstep(-1.3, 1.3, q.y)) + flap * 0.2;   // vom Wind gebläht
      U(r, sdBox(q, vec3(hw, 1.15, 0.12)) * 0.8, 3.0);                                     // Segel
    }
    // Wanten: je Seite zwei Taue vom Rumpf zur Mastspitze
    for (int s = 0; s < 2; s++){
      float sx = s == 0 ? -1.0 : 1.0;
      U(r, sdCap(p, vec3(sx * 2.05, 1.7, z0 - 0.9), vec3(0, 10.5 - float(j), z0), 0.055), 7.0);
      U(r, sdCap(p, vec3(sx * 2.1, 1.7, z0 + 0.5), vec3(0, 10.5 - float(j), z0), 0.055), 7.0);
    }
  }
  U(r, sdCap(p, vec3(0, 12.5, -2.4), vec3(0, 13.4, 3.2), 0.05), 7.0);                     // Stag zwischen den Masten
  // Fock (Dreieckssegel zwischen Bugspriet und Fockmast)
  float tri = sdTri(p.zy, vec2(12.2, 3.8), vec2(3.6, 11.4), vec2(8.4, 2.6));
  U(r, max(abs(p.x - sin(p.y * 0.4 + u_t * 2.0) * 0.08) - 0.06, tri) * 0.8, 3.0);
  vec3 fq = p - vec3(0.0, 14.0, 3.2); fq.z += 0.75; fq.y += sin(u_t * 7.0 + fq.z * 3.0) * 0.12;
  U(r, sdBox(fq, vec3(0.03, 0.42, 0.75)), 6.0);                                           // schwarze Flagge
  // Laternen am Heck und an den Ecken des Achterdecks
  U(r, length(p - vec3(0, 3.1, -8.9)) - 0.32, 4.0);
  U(r, length(p - vec3(1.65, 2.95, -8.0)) - 0.2, 4.0);
  U(r, length(p - vec3(-1.65, 2.95, -8.0)) - 0.2, 4.0);
  // Steuerrad und Mannschaft
  U(r, sdTorusZ(p - vec3(0, 2.95, -6.0), 0.42, 0.05), 2.0);
  person(r, p, vec3(0.0, 2.2, -6.6), 8.0);
  person(r, p, vec3(0.7, 1.55, 6.2), 8.0);
  person(r, p, vec3(-0.9, 1.2, -1.0), 8.0);
  return r;
}
vec2 trawler(vec3 p){
  const float L = 7.4, B = 2.4, BT = 2.0, D0 = 1.4, SH = 1.3, QD = 0.0;
  vec2 r = vec2(hull(p, L, B, BT, D0, SH, QD), 1.0);
  U(r, bulwark(p, L, B, BT, D0, SH, QD, 0.7), 1.0);
  U(r, sdBox(p - vec3(0, 3.0, 2.6), vec3(1.5, 1.6, 1.4)), 5.0);                           // Steuerhaus
  U(r, sdBox(p - vec3(0, 4.68, 2.6), vec3(1.65, 0.08, 1.55)), 5.0);                       // Dach
  float ra = u_t * 1.6; vec3 rq = p - vec3(0, 5.05, 2.6); rq.xz = mat2(cos(ra), -sin(ra), sin(ra), cos(ra)) * rq.xz;
  U(r, sdBox(rq, vec3(0.75, 0.05, 0.1)), 13.0);                                           // Radar dreht sich
  U(r, sdCap(p, vec3(0, 4.5, 3.6), vec3(0, 9.5, 3.6), 0.12), 2.0);                        // Mast
  U(r, sdBox(p - vec3(0, 8.3, 3.6), vec3(1.2, 0.06, 0.06)), 2.0);
  U(r, sdCap(p, vec3(0, 9.5, 3.6), vec3(0, 1.8, 7.0), 0.045), 7.0);                       // Stag zum Bug
  U(r, sdBox(p - vec3(0, 4.4, 0.75), vec3(0.32, 1.0, 0.32)), 13.0);                       // Schornstein
  U(r, sdCap(p, vec3(1.8, 1.4, -6.4), vec3(0.6, 6.4, -5.6), 0.13), 2.0);                  // Galgen am Heck
  U(r, sdCap(p, vec3(-1.8, 1.4, -6.4), vec3(-0.6, 6.4, -5.6), 0.13), 2.0);
  U(r, sdCap(p, vec3(-0.6, 6.4, -5.6), vec3(0.6, 6.4, -5.6), 0.13), 2.0);
  U(r, sdCap(p, vec3(0, 1.5, -0.8), vec3(0, 5.4, -4.2), 0.1), 2.0);                       // Kranarm
  U(r, sdCap(p, vec3(0, 5.4, -4.2), vec3(0, 2.6, -4.4), 0.035), 7.0);                     // Seil
  U(r, sdCylX(p - vec3(0, 2.1, -4.3), 0.62, 1.15), 12.0);                                 // Netztrommel
  U(r, sdTorusZ(p - vec3(0, 2.9, 1.16), 0.34, 0.08), 11.0);                               // Rettungsring
  U(r, length(p - vec3(2.35, 1.6, -2.2)) - 0.28, 11.0);                                   // Bojen an der Bordwand
  U(r, length(p - vec3(-2.35, 1.6, -2.2)) - 0.28, 11.0);
  U(r, length(p - vec3(2.3, 1.7, -3.7)) - 0.26, 11.0);
  U(r, length(p - vec3(-1.56, 4.2, 3.6)) - 0.14, 9.0);                                    // Positionslichter rot/grün
  U(r, length(p - vec3(1.56, 4.2, 3.6)) - 0.14, 10.0);
  U(r, length(p - vec3(0, 6.75, -5.6)) - 0.3, 4.0);                                       // Arbeitslicht
  U(r, length(p - vec3(0, 9.7, 3.6)) - 0.18, 4.0);
  person(r, p, vec3(-1.0, 1.45, -2.8), 11.0);                                             // Fischer in Ölzeug
  person(r, p, vec3(0.9, 1.45, -5.0), 11.0);
  return r;
}
vec2 shipSDF(vec3 pw){
  vec3 q = transpose(u_sR) * (pw - u_sp);
  if (length(q) > 22.0) return vec2(length(q) - 21.0, 0.0);      // grobe Hülle: nie fälschlich „getroffen“
  return u_ship < 0.5 ? brig(q) : trawler(q);
}

// ---------------- Himmel ----------------
vec3 skyCol(vec3 rd, vec2 uv){
  float s = u_storm;
  vec3 top = mix(vec3(0.36, 0.41, 0.5), vec3(0.18, 0.21, 0.28), s), hor = mix(vec3(0.6, 0.66, 0.74), vec3(0.38, 0.44, 0.52), s);
  vec3 c = mix(hor, top, smoothstep(0.0, 0.45, rd.y));
  if (rd.y > 0.0){
    vec2 cp = rd.xz / (rd.y + 0.1) * 60.0;                       // Wolkendecke, begrenzt (keine Rechen-Ungenauigkeit am Rand)
    cp.y += mod(u_travel * 0.4, 2000.0);
    float n = fbm3(cp * vec2(0.006, 0.02) + vec2(u_t * 0.012, 0.0));
    float n2 = fbm3(cp * vec2(0.011, 0.04) - vec2(u_t * 0.02, 3.0));
    float cl = smoothstep(0.42, 0.62, n * 0.75 + n2 * 0.4);
    vec3 dark = mix(vec3(0.27, 0.31, 0.39), vec3(0.12, 0.14, 0.19), s), lite = mix(vec3(0.66, 0.71, 0.78), vec3(0.45, 0.5, 0.58), s);
    float band = smoothstep(0.45, 0.7, n2);
    c = mix(c, mix(lite, dark, band), cl * smoothstep(0.0, 0.06, rd.y));
    c = mix(c, dark * 0.85, smoothstep(0.62, 0.8, n) * smoothstep(0.02, 0.2, rd.y) * 0.7);
    // Blitz leuchtet die Wolken von innen an
    c += u_flashCol * u_flash * (0.25 + 0.9 * cl) * exp(-abs(uv.x - u_flashX) * 3.5) * smoothstep(0.0, 0.15, rd.y);
  }
  return c;
}
float boltDist(vec2 uv){
  float d = 1e9; int n = int(u_boltN);
  for (int i = 0; i < 23; i++){
    if (i >= n - 1) break;
    vec2 a = u_bolt[i], b = u_bolt[i + 1];
    if (b.x < -5.0 || a.x < -5.0) continue;                      // Trennmarke (Ast)
    vec2 pa = uv - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    d = min(d, length((pa - ba * h) * vec2(u_res.x / u_res.y, 1.0)));
  }
  return d;
}

float bayer(vec2 p){                                             // 4x4 Dither-Raster
  ivec2 i = ivec2(mod(p, 4.0));
  int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(b[i.y * 4 + i.x]) + 0.5) / 16.0;
}

void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 sp = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  vec3 ro = u_ro, fw = normalize(u_ta - ro), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  vec3 rd = normalize(fw * 1.35 + rt * sp.x + up * sp.y);

  // Raymarch: Wasser + Schiff
  float maxH = 3.6 * u_amp + u_rAmp + 1.0;
  float hitM = -1.0;
  float tPlane = ro.y > maxH ? (rd.y < 0.0 ? (ro.y - maxH) / -rd.y : 1e9) : 0.0;
  vec3 sc = u_sp + vec3(0.0, 6.0, 0.0); vec3 oc = ro - sc; float bq = dot(oc, rd), cq = dot(oc, oc) - 18.0 * 18.0, disc = bq * bq - cq;
  float tSph = disc > 0.0 && -bq + sqrt(disc) > 0.0 ? max(-bq - sqrt(disc), 0.0) : 1e9;
  float t = min(tPlane, tSph);
  vec3 p;
  bool ran = false;
  for (int i = 0; i < 150; i++){
    if (t > 420.0) break;
    p = ro + rd * t;
    int lod = t < 60.0 ? ${SEA_NW} : (t < 160.0 ? 5 : 3);
    float dw = (p.y - waveH(p.xz, lod)) * 0.55;
    vec2 ds = shipSDF(p);
    float d = min(dw, ds.x);
    float eps = 0.004 * t + 0.01;
    if (dw < eps && dw <= ds.x){ hitM = 0.0; break; }
    if (ds.x < eps * 0.35){ hitM = ds.y; break; }                      // Schiff genauer treffen (dünne Segel, Taue)
    if (i == 149) ran = true;
    if (p.y > maxH + 0.5 && rd.y > 0.0 && length(p - sc) > 18.0) break;
    t += max(d, 0.02 + t * 0.004);
  }
  if (ran && t < 420.0 && p.y < maxH + 0.5) hitM = 0.0;            // Strahl streift einen Wellenkamm: als Wasser zeichnen, nicht als Himmel
  vec3 col;
  float fogT = clamp((t - 60.0) / 340.0, 0.0, 1.0);
  vec3 horizon = skyCol(normalize(vec3(rd.x, 0.001, rd.z)), uv);
  vec3 L = normalize(vec3(-0.3, 0.8, 0.5));
  if (hitM < 0.0){
    col = skyCol(rd, uv);
  } else if (hitM < 0.5){
    // Wasser
    float e = 0.12 + t * 0.002; int lod = t < 60.0 ? ${SEA_NW} : (t < 160.0 ? 5 : 3);
    float h0 = waveH(p.xz, lod);
    vec3 n = normalize(vec3(h0 - waveH(p.xz + vec2(e, 0), lod), e, h0 - waveH(p.xz + vec2(0, e), lod)));
    float hn = h0 / max(0.4, 3.0 * u_amp + u_rAmp * 0.5);
    vec3 deep = vec3(0.035, 0.07, 0.10), mid = vec3(0.07, 0.17, 0.16), lite = vec3(0.2, 0.36, 0.33);
    col = mix(deep, mid, smoothstep(-0.6, 0.2, hn));
    col = mix(col, lite, smoothstep(0.15, 0.75, hn) * 0.8);
    float dif = clamp(dot(n, L), 0.0, 1.0);
    col *= 0.55 + 0.75 * dif;
    float fr = pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 4.0);
    col = mix(col, horizon * 0.7, min(fr, 0.6) * 0.35);
    // Gischt: weiße Streifen auf Kämmen und steilen Flanken
    float steep = 1.0 - n.y;
    vec2 fp = p.xz + vec2(0.0, u_travel);
    float streak = noise(fp * vec2(0.35, 1.4) + vec2(u_t * 0.3, 0.0)) * 0.6 + noise(fp * vec2(1.2, 3.5)) * 0.4;
    float foam = smoothstep(0.55, 0.95, steep * 2.4 + clamp(hn, -1.0, 1.0) * 0.45 + (streak - 0.5) * 0.8) * smoothstep(0.38, 0.66, streak);
    foam *= 1.0 - smoothstep(70.0, 260.0, t) * 0.75;
    // Bugwelle und Kielwasser
    vec3 qs = transpose(u_sR) * (p - u_sp);
    float wake = smoothstep(1.0, 0.0, abs(abs(qs.x) - (-qs.z - 7.0) * 0.32) - 0.6) * step(qs.z, -6.5) * exp((qs.z + 7.0) * 0.03);
    float bow = smoothstep(4.0, 0.0, length(qs.xz - vec2(0.0, 8.0)) - 1.5) + smoothstep(1.2, 0.0, abs(length(qs.xz * vec2(1.0, 0.45)) - 3.2)) * 0.6;
    foam = max(foam, (wake * 0.8 + bow) * smoothstep(0.3, 0.8, streak + 0.3));
    col = mix(col, vec3(0.74, 0.8, 0.83) * (0.65 + 0.35 * dif), clamp(foam, 0.0, 1.0) * 0.9);
    // Laterne spiegelt sich, Blitz erhellt das Wasser
    float ld = length(u_lamp - p);
    col += vec3(1.0, 0.55, 0.18) * 1.1 / (1.0 + ld * ld * 0.3) * (0.4 + 0.6 * fr);
    col += u_flashCol * u_flash * (0.06 + 0.3 * min(fr, 0.6) + 0.12 * dif) * exp(-abs(uv.x - u_flashX) * 2.0);
  } else {
    // Schiff
    vec2 e2 = vec2(0.02, 0.0);
    vec3 n = normalize(vec3(shipSDF(p + e2.xyy).x - shipSDF(p - e2.xyy).x, shipSDF(p + e2.yxy).x - shipSDF(p - e2.yxy).x, shipSDF(p + e2.yyx).x - shipSDF(p - e2.yyx).x));
    vec3 q = transpose(u_sR) * (p - u_sp);
    vec3 base; float emis = 0.0;
    float grain = noise(q.yz * vec2(6.0, 0.6)) * 0.25 + 0.88;                         // Holzmaserung
    if (hitM < 1.5){
      if (u_ship < 0.5){
        base = vec3(0.2, 0.12, 0.07) * grain;
        base *= 0.82 + 0.18 * step(0.12, fract(q.y * 2.6));                            // Planken
        if (abs(q.y - 0.55) < 0.16) base = vec3(0.55, 0.45, 0.2);                       // gelber Zierstreifen
        if (abs(n.x) > 0.5 && abs(q.y - 1.0) < 0.2 && abs(fract(q.z / 1.55 + 0.25) - 0.5) < 0.16 && q.z > -6.5 && q.z < 6.0) base = vec3(0.04, 0.03, 0.02);   // Stückpforten
        if (n.z < -0.55 && q.y > 1.65 && q.y < 2.45 && abs(fract(q.x / 0.75 + 0.5) - 0.5) < 0.3 && abs(q.x) < 1.5){ base = vec3(1.6, 1.0, 0.35); emis = 1.0; }   // Heckfenster
        if (n.y > 0.7) base = vec3(0.34, 0.24, 0.14) * (0.85 + 0.15 * step(0.1, fract(q.x * 2.2)));   // Deckplanken
      } else {
        base = vec3(0.15, 0.19, 0.23) * (0.9 + 0.2 * noise(q.yz * vec2(1.5, 0.4)));
        if (q.y < 0.3) base = vec3(0.45, 0.1, 0.08);                                    // roter Unterwasseranstrich
        if (abs(q.y - 1.05) < 0.08) base = vec3(0.75, 0.75, 0.7);                       // weißer Streifen
        base = mix(base, vec3(0.35, 0.17, 0.08), smoothstep(0.6, 0.9, noise(vec2(q.z * 3.0, q.y * 0.6))) * 0.6);   // Rost-Schlieren
        if (n.y > 0.7) base = vec3(0.22, 0.24, 0.24);
      }
    } else if (hitM < 2.5) base = vec3(0.14, 0.09, 0.05) * grain;
    else if (hitM < 3.5){ base = vec3(0.7, 0.67, 0.58) * (0.9 + 0.15 * noise(q.xy * 1.3)); base *= 1.0 - 0.18 * step(0.72, noise(q.xy * 0.9 + 4.0)); }   // Segel mit Flicken
    else if (hitM < 4.5){ base = vec3(3.0, 1.6, 0.5); emis = 1.0; }
    else if (hitM < 5.5){
      base = vec3(0.62, 0.64, 0.62);
      float wy = abs(q.y - 3.7) < 0.32 ? 1.0 : 0.0;
      float wf = (abs(n.z) > 0.6 ? abs(fract(q.x / 0.95 + 0.5) - 0.5) : abs(fract(q.z / 0.9 + 0.5) - 0.5)) < 0.36 ? 1.0 : 0.0;
      if (wy * wf > 0.5 && abs(n.y) < 0.5){ base = vec3(1.7, 1.35, 0.55); emis = 1.0; }   // erleuchtete Fenster rundum
    }
    else if (hitM < 6.5) base = vec3(0.03);
    else if (hitM < 7.5) base = vec3(0.1, 0.08, 0.06);                                   // Tauwerk
    else if (hitM < 8.5) base = q.y > 1.9 && u_ship < 0.5 ? vec3(0.08, 0.08, 0.12) : vec3(0.55, 0.4, 0.3);   // Mannschaft (Mantel / Gesicht)
    else if (hitM < 9.5){ base = vec3(3.0, 0.3, 0.2); emis = 1.0; }
    else if (hitM < 10.5){ base = vec3(0.3, 3.0, 0.6); emis = 1.0; }
    else if (hitM < 11.5) base = vec3(0.95, 0.42, 0.08);                                  // Signalorange
    else if (hitM < 12.5) base = vec3(0.12, 0.22, 0.14) * (0.8 + 0.3 * noise(q.yz * 5.0));   // Netz
    else base = abs(q.y - 5.0) < 0.18 ? vec3(0.6, 0.12, 0.08) : vec3(0.06, 0.06, 0.07);  // Schornstein schwarz mit rotem Band
    if (emis > 0.5) col = base;
    else {
      float dif = clamp(dot(n, L), 0.0, 1.0);
      col = base * (0.35 + 0.7 * dif);
      float ld = length(u_lamp - p);
      col += base * vec3(1.0, 0.55, 0.2) * 1.4 / (1.0 + ld * ld * 0.7);
      col += base * u_flashCol * u_flash * 0.9;
    }
  }
  if (hitM >= 0.0) col = mix(col, horizon, fogT * fogT);           // Dunst nur auf Wasser/Schiff, nicht auf den Himmel
  if (u_boltA > 0.0 && (hitM < 0.0 || t > 200.0)){ float bd = boltDist(uv); col = mix(col, mix(u_flashCol, vec3(1.0), 0.55), u_boltA * smoothstep(0.007, 0.0, bd)); col += u_flashCol * u_boltA * 0.4 * exp(-bd * 50.0); }
  // Regen: schräge Striche
  vec2 rp = gl_FragCoord.xy; rp.x += rp.y * 0.35;
  float rc = floor(rp.x / 2.0), rn = hash(vec2(rc, 3.0));
  float ry = fract((rp.y + u_t * (260.0 + rn * 120.0)) / (40.0 + rn * 60.0) + rn);
  col = mix(col, vec3(0.7, 0.76, 0.84), step(rn, 0.22 * u_storm + 0.04) * smoothstep(0.12, 0.0, ry) * 0.35);
  col = pow(max(col, 0.0), vec3(0.9));
  if (u_out > 0.5){                                              // 1-Bit: Helligkeit, Tiefe und Material für den zweiten Durchgang
    float lum = dot(col, vec3(0.3, 0.55, 0.15));
    float mat = hitM < 0.0 ? 0.0 : hitM < 0.5 ? 1.0 : (hitM < 3.5 ? 2.0 + hitM : 6.0 + hitM);
    o = vec4(clamp(lum, 0.0, 1.0), clamp(hitM < 0.0 ? 1.0 : t / 420.0, 0.0, 1.0), mat / 24.0, 1.0);
    return;
  }
  // Pixel-Look: feste Palette (wie echte Pixel-Art), Dither nur leicht in Übergängen
  col += (bayer(gl_FragCoord.xy) - 0.5) * u_dith;
  vec3 best = col; float bd = 1e9;
  for (int i = 0; i < 32; i++){ vec3 d = (col - u_pal[i]) * vec3(1.0, 1.25, 0.8); float e = dot(d, d); if (e < bd){ bd = e; best = u_pal[i]; } }
  o = vec4(best, 1.0);
}`;
const SEA_FS1 = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D u_tex; uniform vec2 u_res; uniform vec3 u_dark, u_light; uniform float u_flash;
float bayer8(vec2 p){
  ivec2 i = ivec2(mod(p, 8.0));
  int b[64] = int[64](0,32,8,40,2,34,10,42, 48,16,56,24,50,18,58,26, 12,44,4,36,14,46,6,38, 60,28,52,20,62,30,54,22,
                      3,35,11,43,1,33,9,41, 51,19,59,27,49,17,57,25, 15,47,7,39,13,45,5,37, 63,31,55,23,61,29,53,21);
  return (float(b[i.y * 8 + i.x]) + 0.5) / 64.0;
}
void main(){
  vec2 px = 1.0 / u_res, uv = gl_FragCoord.xy * px;
  vec4 c = texture(u_tex, uv);
  float edge = 0.0;
  for (int k = 0; k < 4; k++){
    vec2 off = k == 0 ? vec2(px.x, 0) : k == 1 ? vec2(-px.x, 0) : k == 2 ? vec2(0, px.y) : vec2(0, -px.y);
    vec4 n = texture(u_tex, uv + off);
    float dz = abs(n.g - c.g) / max(min(n.g, c.g), 0.02);
    if (abs(n.b - c.b) > 0.02 && min(n.b, c.b) > 0.03) edge = 1.0;            // Materialwechsel am Schiff
    if (dz > 0.18 && c.g < 0.6) edge = max(edge, c.b > 0.05 ? 1.0 : 0.0);     // Tiefensprung: Schiffsumriss
    if (c.b < 0.06 && n.b > 0.06) edge = 1.0;
    if (dz > 0.3 && c.b > 0.03 && c.b < 0.06 && n.b > 0.03 && n.g > c.g) edge = 1.0;   // Wellenkämme vor fernem Wasser bekommen eine Kontur
  }
  float lum = pow(c.r, 0.85) * 1.25 - 0.05;                                   // kräftiger Kontrast wie Holzschnitt
  float on = step(bayer8(gl_FragCoord.xy), lum);
  if (edge > 0.5) on = 0.0;
  o = vec4(mix(u_dark, u_light, on), 1.0);
}`;
const SEA_BLIT = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D u_src; uniform vec2 u_srcRes, u_dstRes; uniform float u_fade;
void main(){ ivec2 p = ivec2(floor(gl_FragCoord.xy * u_srcRes / u_dstRes)); o = vec4(texelFetch(u_src, p, 0).rgb * u_fade, 1.0); }`;

const SEA = window.SEA = {
  ok: false,
  set: { ship: 0, style: 0, bitPal: 0, res: 2, freezeOnDrop: 1 },
  t: 0, m: 0, bpm: 100, amp: 0.6, travel: 0, swell: 0, per: 8, bassSm: 0.3, energy: 0.3, storm: 0.4,
  rogue: { on: false, pos: 0, amp: 0, w: 13 },
  ship: { y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, yaw: 0 },
  camY: 0, orbit: 0, orbitDir: 1, freezeT: 0, freezeAt: 0, flash: 0, flashCol: [1, 1, 1], flashX: 0.5, bolt: [], boltT: 9, strikes: 1, burst: 0,
  lastBeatN: -1, lastKick: 0, kickPrev: 0, dropPrev: 0, lastDrop: -99, horizonY: 0.55, cols: [[0.75, 0.35, 1], [0.3, 0.95, 1], [1, 0.45, 0.85]],
  init() {
    if (this.ok || !IS_GL2) return this.ok;
    const VS = '#version 300 es\nin vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
    this.prog = makeProgram(VS, SEA_FS); this.prog1 = makeProgram(VS, SEA_FS1); this.progB = makeProgram(VS, SEA_BLIT);
    for (const p of [this.prog, this.prog1, this.progB]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
    this.U = new Map();
    const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
    this.PAL = ['#2c3442', '#3c4656', '#4f5b6d', '#66738a', '#8090a4', '#a2b0c0', '#c4cfda',
  '#070d12', '#0c1a22', '#12292f', '#1a3a3c', '#255050', '#356a62', '#4f877a', '#b2c4c6', '#e4eeee',
  '#24160c', '#432a16', '#6a4626', '#9a7440', '#bab198', '#8c8470', '#d9d1b6', '#6b6655', '#ffb347', '#fff0b0', '#c0402a', '#3a4650', '#68767e',
  '#ffffff', '#ffffff', '#ffffff'].map(hex);
    this.BITPAL = SEA_BITPAL.map(p => p && p.map(hex));
    this.ok = true;
    return true;
  },
  u(p, n) { const k = p === this.prog ? n : (p === this.prog1 ? '1' : 'B') + n; if (!this.U.has(k)) this.U.set(k, gl.getUniformLocation(p, n)); return this.U.get(k); },
  rows() {
    let r = this.set.style === 1 ? Math.max(360, SEA_ROWS[this.set.res]) : SEA_ROWS[this.set.res];
    if (PERF.level === 'light') r = Math.min(r, this.set.style === 1 ? 288 : 225);
    return r;
  },
  target(key, w, h) {
    const T = this[key];
    if (T && T.w === w && T.h === h) return T;
    if (T) { gl.deleteTexture(T.tex); gl.deleteFramebuffer(T.fb); }
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return (this[key] = { tex, fb, w, h });
  },
  waveH(x, z) {                                             // gleiche Formel wie im Shader
    let h = 0;
    for (let i = 0; i < SEA_NW; i++) {
      const w = SEA_WAVES[i], th = (w.dx * x + w.dz * (z + this.travel)) * w.k + w.ph, v = 0.5 + 0.5 * Math.sin(th);
      h += w.h * (v * v * 2.0 - 0.75);
    }
    h *= this.amp;
    if (this.rogue.on) { const r = (z + this.travel) - this.rogue.pos; h += this.rogue.amp * Math.exp(-r * r / (this.rogue.w * this.rogue.w)); }
    return h;
  },
  bolt() {                                                  // Blitz mit Zacken und einem Seitenast (Bildschirm-Koordinaten)
    const c = this.cols[Math.floor(Math.random() * 3)];
    const x0 = 0.1 + Math.random() * 0.8, y0 = 0.86 + Math.random() * 0.12, toSea = Math.random() < 0.55;
    const x1 = toSea ? x0 + (Math.random() - 0.5) * 0.25 : x0 + (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.25);
    const y1 = toSea ? this.horizonY - 0.005 + Math.random() * 0.02 : y0 - Math.random() * 0.12;
    let pts = [[x0, y0], [x1, y1]];
    for (let it = 0; it < 4; it++) {
      const np = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        np.push(a, [(a[0] + b[0]) / 2 + (Math.random() - 0.5) * len * 0.45, (a[1] + b[1]) / 2 + (Math.random() - 0.5) * len * 0.25]);
      }
      np.push(pts[pts.length - 1]); pts = np;
    }
    pts = pts.slice(0, 17);
    const bp = pts[4 + Math.floor(Math.random() * 6)], br = [[-9, -9], bp];
    let cx = bp[0], cy = bp[1];
    for (let i = 0; i < 5; i++) { cx += (Math.random() - 0.3) * 0.03 * (x1 > x0 ? 1 : -1) + 0.012; cy -= 0.02 + Math.random() * 0.02; br.push([cx, cy]); }
    this.boltPts = pts.concat(br).slice(0, 24);
    this.flashCol = c.map(v => Math.min(1, v * 1.15 + 0.1)); this.flashX = (x0 + x1) / 2; this.boltT = 0; this.strikes = 1 + Math.floor(Math.random() * 3);
  },
  freezeNow() { this.freezeT = 9; this.orbitDir = Math.random() < 0.5 ? -1 : 1; if (this.boltT > 0.4) this.bolt(); this.boltT = 0.05; },
  drop() { this.rogue = { on: true, pos: this.travel + 150, amp: 0, w: 13 }; this.bolt(); this.burst = 3; if (this.set.style === 1 && this.set.freezeOnDrop) this.freezeAt = this.t0 + 5.2; },
  // ---- ein Schritt der Simulation ----
  step(dtReal, c) {
    if (!this.ok) return;
    this.t0 = (this.t0 || 0) + dtReal;
    if (c.cols) this.cols = c.cols;
    if (this.freezeT > 0) this.freezeT -= dtReal;
    const held = !!c.paused, frozen = this.freezeT > 0 || held, dt = frozen ? 0 : dtReal;
    this.frozen = frozen; this.held = held;
    this.t += dt;
    // Musik
    const bpm = c.lockOk ? c.bpm : 96;
    this.bpm += (bpm - this.bpm) * (1 - Math.exp(-dtReal / 4));
    this.m += dtReal * this.bpm / 60;
    const bass = c.idle > 0.5 ? 0.1 : c.bass;
    this.bassSm += (bass - this.bassSm) * (1 - Math.exp(-dtReal / 2.2));
    this.energy += (c.energy - this.energy) * (1 - Math.exp(-dtReal / 3));
    this.storm = Math.min(1, 0.25 + this.energy * 0.85);
    // Schläge: im Takt eingerastet über die Takt-Uhr, sonst über den Kick
    let beat = false;
    if (c.lockOk) { if (c.beatPh < (this.prevPh || 0) - 0.5) beat = true; this.prevPh = c.beatPh; }
    else if (c.kick > 0.55 && this.kickPrev <= 0.55 && this.t0 - this.lastKick > 0.28) { beat = true; this.lastKick = this.t0; }
    this.kickPrev = c.kick;
    if (c.drop > 0.5 && this.dropPrev <= 0.5 && this.t0 - this.lastDrop > 20 && !frozen) { this.lastDrop = this.t0; this.drop(); }
    this.dropPrev = c.drop;
    if (this.freezeAt && this.t0 > this.freezeAt) { this.freezeAt = 0; this.freezeNow(); }
    // Seegang
    this.amp += (0.45 + 1.25 * this.bassSm - this.amp) * (1 - Math.exp(-dt / 1.5));
    const perT = this.bpm >= 116 ? 16 : 8; this.per += (perT - this.per) * (1 - Math.exp(-dtReal / 6));
    this.swell += dt * this.bpm / 60 / this.per * 2 * Math.PI;
    let e = (2 * Math.PI * this.m / this.per - this.swell) % (2 * Math.PI); if (e > Math.PI) e -= 2 * Math.PI; if (e < -Math.PI) e += 2 * Math.PI;
    if (c.lockOk) this.swell += Math.max(-0.4, Math.min(0.4, e)) * dt * 0.5;         // sanft auf den Takt einrasten
    SEA_WAVES[0].ph = -this.swell;
    for (let i = 1; i < SEA_NW; i++) SEA_WAVES[i].ph -= SEA_WAVES[i].w * dt * (0.8 + 0.4 * this.energy);
    this.travel += (3.2 + 1.5 * this.energy) * dt;
    if (this.rogue.on) {
      const R = this.rogue; R.pos -= 16 * dt;
      const rel = R.pos - this.travel;
      R.amp = 6.5 * Math.min(1, (150 - rel) / 50) * Math.min(1, Math.max(0, (rel + 90) / 40));
      if (rel < -90) R.on = false;
    }
    // Blitze
    if (beat && !frozen) {
      const one = Math.round(this.m) % 4 === 0;
      const chance = (0.06 + 0.32 * this.storm) * (one ? 1.6 : 0.8) * (c.idle > 0.5 ? 0.2 : 1) + (this.burst > 0 ? 0.6 : 0);
      if (this.boltT > 0.5 && Math.random() < chance) { this.bolt(); if (this.burst > 0) this.burst--; }
    }
    this.boltT += dt;
    this.boltA = 0;
    if (this.freezeT > 0) { this.boltA = Math.min(1, this.freezeT / 3) * 0.9; this.flash = Math.max(this.flash, this.boltA * 0.6); }
    else if (this.boltT < 0.55) { const k = this.boltT / 0.55; this.boltA = (1 - k) * (this.strikes > 1 ? 0.6 + 0.4 * Math.sin(this.boltT * 60) : 1); this.flash = Math.max(this.flash, this.boltA); }
    if (!frozen) this.flash *= Math.exp(-dt / 0.18);
    // Schiff schwimmt: Wasser an Bug, Heck und beiden Seiten messen
    const sh = this.ship, Lh = this.set.ship ? 6.5 : 7.5, Wh = 2.0;
    sh.yaw += (Math.sin(this.t * 0.05) * 0.12 - sh.yaw) * (1 - Math.exp(-dt / 3));
    const fx = Math.sin(sh.yaw), fz = Math.cos(sh.yaw);
    const hb = this.waveH(fx * Lh, fz * Lh), hs = this.waveH(-fx * Lh, -fz * Lh), hp = this.waveH(-fz * Wh, fx * Wh), hst = this.waveH(fz * Wh, -fx * Wh), hc = this.waveH(0, 0);
    const ty = (hb + hs + hp + hst + hc * 2) / 6, tp = Math.atan2(hb - hs, 2 * Lh), tr = Math.atan2(hp - hst, 2 * Wh);
    sh.vy += ((ty - sh.y) * 7 - sh.vy * 3.2) * dt; sh.y += sh.vy * dt;
    sh.vp += ((tp - sh.pitch) * 5 - sh.vp * 2.6) * dt; sh.pitch += sh.vp * dt;
    sh.vr += ((tr * (0.55 + 0.6 * this.energy) + Math.sin(this.t * 0.7) * 0.04 - sh.roll) * 4 - sh.vr * 2.0) * dt; sh.roll += sh.vr * dt;
    // Kamera: schräg hinten oben; bei eingefrorener Zeit Kreisfahrt um das Schiff
    this.camY += (sh.y * 0.5 - this.camY) * (1 - Math.exp(-dtReal / 1.2));
    let orbT = 0;
    if (this.freezeT > 0) orbT = this.orbitDir * 1.5 * Math.sin(Math.PI * Math.min(1, (9 - this.freezeT) / 9));
    else if (held) orbT = 1.45 * Math.sin(this.t0 * 0.09);
    this.orbit += (orbT - this.orbit) * (1 - Math.exp(-dtReal / 0.9));
  },
  render(dst, fade) {
    if (!this.ok) return;
    const rows = this.rows(), cols = Math.max(16, Math.round(rows * dst.w / dst.h));
    const sh = this.ship;
    const cy = Math.cos(sh.yaw), sy = Math.sin(sh.yaw), cp = Math.cos(-sh.pitch), sp = Math.sin(-sh.pitch), cr = Math.cos(sh.roll), sr = Math.sin(sh.roll);
    const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Rx = [[1, 0, 0], [0, cp, -sp], [0, sp, cp]], Rz = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
    const mul = (A, B) => A.map((r) => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
    const R = mul(mul(Ry, Rx), Rz);
    const lampL = this.set.ship ? [0, 6.75, -5.6] : [0, 3.0, -8.9];
    const lamp = [0, 1, 2].map(i => R[i][0] * lampL[0] + R[i][1] * lampL[1] + R[i][2] * lampL[2] + (i === 1 ? sh.y : 0));
    const oc = Math.cos(this.orbit), os = Math.sin(this.orbit), bx = 10, bz = -27;
    const ro = [bx * oc + bz * os, 8.5 + this.amp * 3.2 + this.camY - Math.abs(this.orbit) * 2.5, -bx * os + bz * oc];
    const ta = [16 * os * 0.25, 5.5 + this.camY * 0.6, 16 * (1 - Math.abs(os) * 0.75)];
    { const f = [ta[0] - ro[0], ta[1] - ro[1], ta[2] - ro[2]]; this.horizonY = 0.5 - Math.tan(Math.atan2(f[1], Math.hypot(f[0], f[2]))) * 1.35 * 0.98; }
    // Durchgang 1: Szene (klein)
    const p = this.prog, u = (n) => this.u(p, n);
    gl.useProgram(p);
    const S1 = this.target('tScene', cols, rows);
    gl.bindFramebuffer(gl.FRAMEBUFFER, S1.fb); gl.viewport(0, 0, cols, rows);
    gl.uniform2f(u('u_res'), cols, rows); gl.uniform1f(u('u_t'), this.t);
    const wv = new Float32Array(SEA_NW * 4), ph = new Float32Array(SEA_NW);
    SEA_WAVES.forEach((w, i) => { wv.set([w.dx, w.dz, w.k, w.h], i * 4); ph[i] = w.ph; });
    gl.uniform4fv(u('u_w'), wv); gl.uniform1fv(u('u_ph'), ph);
    gl.uniform1f(u('u_amp'), this.amp); gl.uniform1f(u('u_travel'), this.travel);
    gl.uniform1f(u('u_rOn'), this.rogue.on ? 1 : 0); gl.uniform1f(u('u_rPos'), this.rogue.pos || 0); gl.uniform1f(u('u_rAmp'), this.rogue.on ? this.rogue.amp : 0); gl.uniform1f(u('u_rW'), this.rogue.w || 13);
    gl.uniform3f(u('u_ro'), ro[0], ro[1], ro[2]); gl.uniform3f(u('u_ta'), ta[0], ta[1], ta[2]);
    gl.uniform3f(u('u_sp'), 0, sh.y, 0);
    gl.uniformMatrix3fv(u('u_sR'), false, new Float32Array([R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]));
    gl.uniform1f(u('u_ship'), this.set.ship);
    gl.uniform1f(u('u_flash'), this.flash); gl.uniform1f(u('u_flashX'), this.flashX); gl.uniform3fv(u('u_flashCol'), this.flashCol); gl.uniform1f(u('u_storm'), this.storm);
    const bp = new Float32Array(48); (this.boltPts || []).forEach((q, i) => { bp[i * 2] = q[0]; bp[i * 2 + 1] = q[1]; });
    gl.uniform2fv(u('u_bolt'), bp); gl.uniform1f(u('u_boltN'), (this.boltPts || []).length); gl.uniform1f(u('u_boltA'), this.boltA || 0);
    gl.uniform3f(u('u_lamp'), lamp[0], lamp[1], lamp[2]);
    const pal = this.PAL.slice(); pal[29] = this.cols[0]; pal[30] = this.cols[1]; pal[31] = this.cols[2];
    gl.uniform3fv(u('u_pal'), new Float32Array(pal.flat())); gl.uniform1f(u('u_dith'), 0.05);
    gl.uniform1f(u('u_out'), this.set.style === 1 ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    let src = S1;
    // Durchgang 2 (nur 1-Bit): Umrisse + Raster, zwei Farben
    if (this.set.style === 1) {
      const p1 = this.prog1, u1 = (n) => this.u(p1, n), S2 = this.target('tBit', cols, rows);
      gl.useProgram(p1); gl.bindFramebuffer(gl.FRAMEBUFFER, S2.fb); gl.viewport(0, 0, cols, rows);
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, S1.tex); gl.uniform1i(u1('u_tex'), 7);
      gl.uniform2f(u1('u_res'), cols, rows);
      const bpal = this.BITPAL[this.set.bitPal] || [this.cols[0].map(x => x * 0.18), this.cols[1].map(x => 0.55 + x * 0.45)];
      gl.uniform3fv(u1('u_dark'), bpal[0]); gl.uniform3fv(u1('u_light'), bpal[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      src = S2;
    }
    // Hochskalieren ohne Glättung in das Bild der App
    const pb = this.progB, ub = (n) => this.u(pb, n);
    gl.useProgram(pb);
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.uniform1i(ub('u_src'), 8);
    gl.uniform2f(ub('u_srcRes'), cols, rows); gl.uniform2f(ub('u_dstRes'), dst.w, dst.h); gl.uniform1f(ub('u_fade'), fade === undefined ? 1 : fade);
    drawTo(dst);
  },
  describe() { return { schiff: this.set.ship ? 'Kutter' : 'Brigg', stil: this.set.style ? '1-Bit' : 'Pixel', seegang: +this.amp.toFixed(2), riesenwelle: this.rogue.on, eingefroren: !!this.frozen }; },
  getSet() { return { ...this.set }; },
  applySet(s) { this.set = { ship: 0, style: 0, bitPal: 0, res: 2, freezeOnDrop: 1, ...(s || {}) }; seaRefreshUI(); },
};
function seaRefreshUI() {
  const seg = (id, v) => document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('active', +b.dataset.v === v));
  seg('seaShipToggle', SEA.set.ship); seg('seaStyleToggle', SEA.set.style); seg('seaBitToggle', SEA.set.bitPal); seg('seaResToggle', SEA.set.res); seg('seaFreezeToggle', SEA.set.freezeOnDrop);
  const r = document.getElementById('seaBitRow'); if (r) r.style.display = SEA.set.style === 1 ? '' : 'none';
}
[['seaShipToggle', 'ship'], ['seaStyleToggle', 'style'], ['seaBitToggle', 'bitPal'], ['seaResToggle', 'res'], ['seaFreezeToggle', 'freezeOnDrop']].forEach(([id, key]) =>
  document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { SEA.set[key] = +b.dataset.v; seaRefreshUI(); saveSettings(); })));
window.addEventListener('keydown', (e) => {                 // Tasten nur im See-Modus
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || appMode !== 'sea' || !SEA.ok) return;
  const k = e.key.toLowerCase();
  if (k === 's') { SEA.set.ship = 1 - SEA.set.ship; seaRefreshUI(); saveSettings(); notify(SEA.set.ship ? 'Schiff: Kutter' : 'Schiff: Brigg', 1500); }
  if (k === 'p') { SEA.set.style = 1 - SEA.set.style; seaRefreshUI(); saveSettings(); notify(SEA.set.style ? 'Stil: 1-Bit' : 'Stil: Pixel', 1500); }
  if (k === 'z') SEA.freezeNow();
});
seaRefreshUI();
// ==== SEE END
