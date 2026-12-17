// Kaleidoskop – Shader des Kaleidoskop-Modus (Welten, Muster, Blüten, Neon-Kranz)
const KALEIDO_VS = `    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }`;

const KALEIDO_FS = `    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_q;                 // Detailstufe 0,55 (Light) .. 1 (Voll)
    uniform float u_travel;
    uniform float u_rotation;
    uniform float u_kick;
    uniform float u_clap;
    uniform float u_bass;
    uniform float u_mid;
    uniform float u_high;
    uniform float u_energy;
    uniform float u_journey;
    uniform float u_formScale;
    uniform float u_archMix;
    uniform float u_segA;
    uniform float u_segB;
    uniform float u_segBlend;
    uniform float u_drop;      // Drop-Impact (1 -> 0 in ~1.5 s)
    uniform float u_tension;   // Build-up-Spannung (0..1)
    uniform float u_warp;      // 1 = volle Verzerrung, 0 = ruhiger, klarer Raum
    uniform float u_clarity;   // Gewicht der klaren Geometrie-Ebene
    uniform float u_spag;      // gewollte Fäden-Phase (Spaghetti) im Tunnel 0..1
    uniform float u_beat;      // Puls im Takt (Rücklichter): 1 auf dem Schlag, fällt bis zum nächsten ab
    uniform float u_asym;      // 0 = streng spiegelsymmetrisch, 1 = organisch / spiralig
    uniform float u_poly;      // 0 = Kreise, 1 = Polygone / Rauten
    uniform float u_ring;      // Ringdichte der klaren Ebene
    uniform float u_sog;       // Sog zur Mitte. 1 = v8-Tunnel, 0 = flach, 2 = Strudel (zeitlich NICHT moduliert -> kein Zucken)
    uniform float u_flower;    // Blüten-Hüllkurve 0..1
    uniform float u_flowerType;// 0 Lotus, 1 Lilie, 2 Hibiskus, 3 Zackenstern
    uniform float u_flowerMode;// 0 Zentrum-Blüte, 1 Ring wandert nach außen, 2 Schwarm kleiner Blüten
    uniform float u_flowerProg;// Fortschritt 0..1
    uniform float u_flowerJag; // Zacken an den Blütenrändern 0..1
    uniform float u_retro;     // Retro-Stimmung 0..1 (färbt Neon-Kranz)
    uniform float u_worldA;    // aktuelle Welt: 0 Tunnel, 1 Fraktal, 2 Raum-Tunnel, 3 Synthwave, 4 Organische Höhle, 5 Hyperraum
    uniform float u_worldB;    // Ziel-Welt während eines Übergangs
    uniform float u_worldMix;  // Portal-Übergang 0..1 (öffnet sich aus der Mitte)
    uniform float u_worldSoft; // NEU v16: 1 = weiches Verschwimmen (Reise-Modus), 0 = Portal mit Leuchtrand
    uniform float u_melody;    // NEU v13: Melodie-Tonhöhe 0 (tief) .. 1 (hoch), mit Sicherheit gewichtet um 0.5
    uniform float u_mel;       // NEU v13: Melodie-/Silben-Einsätze (Puls)
    uniform float u_neon;      // NEU v14: Neon-Kranz im Mandala (Hüllkurve 0..1)
    uniform float u_neonProg;  // Fortschritt (Kranz wandert nach außen)
    uniform float u_neonMode;  // 0 einzelner Kranz, 1 Schwarm
    uniform float u_neonA;     // Symbol A (Atlas-Index)
    uniform float u_neonB;     // Symbol B (abwechselnd)
    uniform sampler2D u_icons; // NEU v14: Neon-Symbol-Atlas (4 x 4 Felder)
    uniform vec3 u_col1;
    uniform vec3 u_col2;
    uniform vec3 u_col3;

    #define PI 3.14159265359

    vec3 customPalette(float t) {
      float phase = fract(t) * 3.0;
      if (phase < 1.0) {
        return mix(u_col1, u_col2, smoothstep(0.0, 1.0, phase));
      } else if (phase < 2.0) {
        return mix(u_col2, u_col3, smoothstep(1.0, 2.0, phase));
      } else {
        return mix(u_col3, u_col1, smoothstep(2.0, 3.0, phase));
      }
    }

    float rawFold(float a, float segments) {
      float seg = (2.0 * PI) / segments;
      float folded = mod(a, seg);
      return abs(folded - seg * 0.5);
    }

    float normFold(float a, float segments) {
      float seg = (2.0 * PI) / segments;
      float folded = mod(a, seg);
      return abs(folded - seg * 0.5) / (seg * 0.5);
    }

    mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

    // Melodie verschiebt die Farbe entlang der Palette (höhere Töne -> weiter), nur wenn eine Melodie erkannt ist
    float melShift() { return (u_melody - 0.5) * 0.45; }

    float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

    // Neon-Symbol aus dem Atlas. q: -0.5..0.5, y = "oben" des Symbols
    float icon(vec2 q, float id) {
      if (abs(q.x) > 0.5 || abs(q.y) > 0.5) return 0.0;
      float cx = mod(id, 4.0), cy = floor(id / 4.0);
      vec2 t = vec2((cx + q.x + 0.5) / 4.0, (3.0 - cy + q.y + 0.5) / 4.0);
      return texture2D(u_icons, t).r;
    }

    // ---- BLÜTEN ------------------------------------------------------------
    // Form eines Blütenkranzes: Radius des Randes bei Winkel th (Blatt zentriert bei th = 0)
    float petalShape(float th, float k, float roundness, float sharp, float open) {
      float u = fract(th * k / (2.0 * PI) + 0.5) - 0.5;
      float x = clamp(abs(u) * 2.0 / mix(0.62, 1.0, open), 0.0, 1.0);   // geschlossen = schmale Blätter
      float rnd = sqrt(max(0.0, 1.0 - x * x));
      float pnt = pow(1.0 - x, sharp);
      float s = mix(pnt, rnd, roundness);
      float jag = u_flowerJag * 0.07 * (abs(fract(u * 9.0) - 0.5) * 2.0 - 0.5);  // gezackte Ränder
      return s + jag;
    }
    float ringGlow(float rho, float r, float w) { return w / (abs(rho - r) + w); }
    float orchLobe(float th, float c, float width, float len, float sharp) {
      float d = abs(mod(th - c + PI, 2.0 * PI) - PI);
      return d < width ? len * pow(cos(d / width * 0.5 * PI), sharp) : 0.0;
    }
    // Glühende Kontur + Füllung einer Blüte in lokalen Koordinaten q (Größe 1)
    // Rückgabe: x = Konturglühen, y = Füllung, z = Akzent (Staubgefäße), w = Blatt-Gradient
    vec4 flower(vec2 q, float type, float open, float px) {
      float rho = length(q);
      float th = atan(q.y, q.x);
      float R = mix(0.35, 1.0, open);
      float edge = 0.0, fill = 0.0, acc = 0.0, grad = 0.0;
      float w = 0.010 + px;
      float r1 = R;
      if (type < 0.5) {                       // LOTUS: zwei Kränze spitz-runder Blätter + Samenkapsel
        r1 = R * petalShape(th, 8.0, 0.45, 0.7, open);
        float r2 = R * 0.64 * petalShape(th + PI / 8.0, 8.0, 0.35, 0.8, open);
        edge = ringGlow(rho, r1, w) + 0.8 * ringGlow(rho, r2, w);
        acc = ringGlow(rho, 0.16 * R, w) * 0.9;
        float dots = length(fract(q * 22.0 / max(R, 0.3)) - 0.5);
        acc += smoothstep(0.16 * R, 0.0, rho) * smoothstep(0.25, 0.1, dots) * 0.9;
      } else if (type < 1.5) {                // LILIE: 6 lange, spitze, leicht geschwungene Blätter + Staubgefäße
        float thc = th + 0.12 * sin(rho * 6.0) * open;
        r1 = R * petalShape(thc, 6.0, 0.15, 1.35, open);
        edge = ringGlow(rho, r1, w);
        float u = fract(thc * 6.0 / (2.0 * PI) + 0.5) - 0.5;
        edge += 0.35 * step(rho, r1) * 0.004 / (abs(u) * rho * 2.0 * PI / 6.0 + 0.004);
        float us = fract(th * 6.0 / (2.0 * PI)) - 0.5;
        float fil = abs(us) * rho * 2.0 * PI / 6.0;
        acc = step(rho, 0.72 * R) * 0.003 / (fil + 0.003) * 0.6;
        acc += 0.02 / ((abs(rho - 0.74 * R) + fil * 1.5) * 6.0 + 0.02) * 0.5;
      } else if (type < 2.5) {                // HIBISKUS: 5 breite, gewellte Blätter + langer Stempel
        float ruff = 0.018 * sin(th * 24.0) * open;
        r1 = R * (0.42 + 0.58 * petalShape(th, 5.0, 0.98, 1.0, open)) + ruff * R;
        edge = ringGlow(rho, r1, w);
        acc = smoothstep(0.30 * R, 0.10 * R, rho) * 0.6;
        float col = abs(q.y) + max(0.0, q.x - 1.05 * R) + max(0.0, -q.x);
        acc += 0.006 / (col + 0.006) * 0.55 * step(q.x, 1.1 * R);
        acc += 0.03 / (length(q - vec2(1.1 * R, 0.0)) * 5.0 + 0.03) * 0.6;
        float u5 = fract(th * 5.0 / (2.0 * PI) + 0.5) - 0.5;
        edge += 0.25 * step(rho, r1) * 0.004 / (abs(u5) * rho * 1.25 + 0.004);
      } else if (type < 3.5) {                // ZACKENSTERN: zwei versetzte Kränze scharfer Spitzen (Distel / Kristall)
        r1 = R * (0.35 + 0.65 * petalShape(th, 12.0, 0.0, 3.0, open));
        float r2 = R * 0.62 * (0.4 + 0.6 * petalShape(th + PI / 12.0, 12.0, 0.0, 2.2, open));
        edge = ringGlow(rho, r1, w) + 0.9 * ringGlow(rho, r2, w);
        acc = 0.012 / (abs(rho - 0.22 * R) + 0.012) * 0.7;
      } else if (type < 4.5) {                // ROSE: vier Lagen runder Blätter, je um den Goldenen Winkel gedreht, Spirale in der Mitte
        r1 = R * (0.78 + 0.22 * petalShape(th, 5.0, 1.0, 1.0, open));
        edge = ringGlow(rho, r1, w);
        for (int j = 1; j < 4; j++) {
          float fj = float(j);
          float rj = R * (1.0 - 0.21 * fj) * (0.72 + 0.28 * petalShape(th + fj * 2.39996, 5.0, 1.0, 1.0, open));
          edge += (1.0 - 0.18 * fj) * ringGlow(rho, rj, w);
        }
        float sp = fract((log(max(rho, 0.001) / R) * 3.2 - th / (2.0 * PI)) );       // Spirale der inneren Knospe
        acc = smoothstep(0.30 * R, 0.0, rho) * 0.02 / (abs(sp - 0.5) * 0.2 + 0.02) * 0.6;
      } else if (type < 5.5) {                // DAHLIE: drei Lagen vieler schmaler, spitzer Blätter mit Mittelrippe
        r1 = R * (0.30 + 0.70 * petalShape(th, 16.0, 0.35, 1.2, open));
        float r2 = R * 0.72 * (0.30 + 0.70 * petalShape(th + PI / 16.0, 16.0, 0.35, 1.2, open));
        float r3 = R * 0.46 * (0.30 + 0.70 * petalShape(th, 16.0, 0.35, 1.2, open));
        edge = ringGlow(rho, r1, w) + 0.85 * ringGlow(rho, r2, w) + 0.7 * ringGlow(rho, r3, w);
        float u = fract(th * 16.0 / (2.0 * PI) + 0.5) - 0.5;
        edge += 0.25 * step(rho, r1) * 0.003 / (abs(u) * rho * 2.0 * PI / 16.0 + 0.003);
        acc = smoothstep(0.14 * R, 0.0, rho) * 0.8;
      } else if (type < 6.5) {                // KIRSCHBLÜTE: 5 runde Blätter mit Kerbe an der Spitze + Staubgefäß-Kranz
        float u = fract(th * 5.0 / (2.0 * PI) + 0.5) - 0.5;
        float notch = 0.20 * exp(-u * u / 0.0025);
        r1 = R * (0.55 + 0.45 * petalShape(th, 5.0, 0.95, 1.0, open) - notch);
        edge = ringGlow(rho, r1, w);
        float us = fract(th * 10.0 / (2.0 * PI)) - 0.5;
        float stem = abs(us) * rho * 2.0 * PI / 10.0;
        acc = step(rho, 0.38 * R) * 0.003 / (stem + 0.003) * 0.5;
        acc += 0.015 / ((abs(rho - 0.40 * R) + stem * 1.2) * 5.0 + 0.015) * 0.7;
      } else if (type < 7.5) {                // SONNENBLUME: 21 Zungenblüten + Samen in Fibonacci-Spiralen
        r1 = R * (0.48 + 0.52 * petalShape(th, 21.0, 0.25, 1.0, open));
        edge = ringGlow(rho, r1, w) + ringGlow(rho, 0.46 * R, w) * 0.8;
        if (rho < 0.46 * R) {
          float c = 0.46 * R / sqrt(240.0);
          float n0 = floor((rho / c) * (rho / c));
          float dmin = 1.0;
          for (int j = -30; j <= 30; j++) {
            float n = n0 + float(j);
            if (n < 1.0) continue;
            float an = n * 2.39996, rn = c * sqrt(n);
            dmin = min(dmin, length(q - rn * vec2(cos(an), sin(an))));
          }
          acc = smoothstep(c * 0.55, c * 0.15, dmin) * 0.9;
        }
      } else {                                // ORCHIDEE: oberes Kelchblatt, 2 breite Seitenblätter, 2 schmale untere Kelchblätter, gerüschte Lippe
        float L1 = orchLobe(th, 0.5 * PI, 0.42, 1.00, 0.9);           // oberes Kelchblatt
        float L2 = orchLobe(th, 0.5 * PI + 1.25, 0.62, 0.86, 0.6);    // Seitenblatt links (breit)
        float L3 = orchLobe(th, 0.5 * PI - 1.25, 0.62, 0.86, 0.6);    // Seitenblatt rechts (breit)
        float L4 = orchLobe(th, -0.5 * PI + 0.75, 0.36, 0.92, 1.0);   // untere Kelchblätter (schmal)
        float L5 = orchLobe(th, -0.5 * PI - 0.75, 0.36, 0.92, 1.0);
        float lip = orchLobe(th, -0.5 * PI, 0.55, 0.78, 0.5) * (1.0 + 0.06 * sin(th * 38.0) * open);   // Lippe mit Rüschen
        r1 = R * max(max(max(L1, L2), max(L3, L4)), max(L5, lip));
        edge = ringGlow(rho, r1, w);
        edge += 0.5 * ringGlow(rho, R * lip, w) * step(R * max(L4, L5), rho);
        acc = smoothstep(0.17 * R, 0.05 * R, length(q - vec2(0.0, 0.05 * R))) * 0.8;     // Säule in der Mitte
        acc += smoothstep(0.35 * R, 0.0, length(q - vec2(0.0, -0.32 * R))) * step(rho, R * lip) * 0.35;   // Zeichnung der Lippe
      }
      fill = smoothstep(0.02, -0.02, rho - r1);
      grad = clamp(rho / max(r1, 0.01), 0.0, 1.0);
      float fadeOut = smoothstep(1.6, 1.1, rho / max(R, 0.01));
      return vec4(edge * fadeOut, fill, acc * fadeOut, grad);
    }

    // =========================================================================
    // BEWEGUNG: Die Fahrt in die Tiefe (u_travel) und die Drehung laufen gleichmäßig.
    // Musik verändert NUR Licht, Farbe und Muster – nie Position oder Größe (kein Hin-und-her).
    // =========================================================================

    // v4-Glasmuster bei Tiefe d (d muss begrenzt bleiben, sonst werden die Formen mit der Laufzeit zu Fäden und Rauschen)
    float v4Pat(float aRaw, float d) {
      vec2 pGlass = vec2(cos(aRaw), sin(aRaw)) * d;
      vec2 grid1 = fract(pGlass * 0.52) - 0.5;
      float wave1 = sin(length(grid1) * 10.5 - u_travel * 1.1) + cos(pGlass.x * 3.2) * sin(pGlass.y * 3.2);
      vec2 grid2 = fract(pGlass * 0.36 + 0.25) - 0.5;
      float wave2 = cos(length(grid2) * 8.5 + u_travel * 0.9) + sin((pGlass.x + pGlass.y) * 2.6) * cos((pGlass.x - pGlass.y) * 2.6);
      return mix(wave1, wave2, 0.5 + 0.5 * sin(u_journey * 0.32));
    }
    // Endlos-Zoom mit begrenzter Tiefe: zwei um eine halbe Periode versetzte Lagen werden weich überblendet
    float v4Endless(float aRaw, float depth, float off) {
      const float P = 3.2;
      float f1 = fract(depth / P), f2 = fract(depth / P + 0.5);
      float w1 = smoothstep(0.0, 1.0, 1.0 - abs(2.0 * f1 - 1.0));
      return v4Pat(aRaw, 1.4 + off + f1 * P) * w1 + v4Pat(aRaw, 1.4 + off + f2 * P) * (1.0 - w1);
    }

    // WELT 0: TUNNEL-KALEIDOSKOP (v8-DNA + klare Geometrie, Tunnelform wie v11 – kein Sog)
    vec3 worldTunnel(float r, float aBase, float segBlendSmooth) {
      float W = u_warp;
      float a = aBase;
      float twist = sin(r * 2.1 - u_travel * 0.28) * smoothstep(0.04, 0.65, r) * (0.04 + 0.30 * W);
      a += twist;
      float aRaw  = mix(rawFold(a, u_segA),  rawFold(a, u_segB),  segBlendSmooth);
      float wNorm = mix(normFold(a, u_segA), normFold(a, u_segB), segBlendSmooth);

      // Tiefe wie im Hyperraum: logarithmisch -> gleichmäßiger, endloser Zoom. Alles wächst ruhig aus der Mitte
      // und behält dabei seine Form (keine Stauchung, kein Sog). ~0,2 e-Faltungen pro Sekunde bei 100 % Tempo.
      float logD = -log(r + 0.03) * 1.4;
      float radialDepth = logD * u_formScale;                        // formScale ändert sich nur langsamer als die Fahrt
      float depth = radialDepth + u_travel;
      depth += W * 0.45 * sin(wNorm * PI * 2.0 + radialDepth * 1.3 + u_journey * 0.2);   // Verzerrung: Formen zerfließen (langsam)

      // FEHLER BIS v17: hier stand die unbegrenzte Tiefe (inkl. Fahrstrecke) -> nach ~2 min nur noch Fäden, nach 30 min Flimmer-Rauschen
      float v4Pattern = v4Endless(aRaw, depth, 0.0);

      vec2 cellUV = vec2(wNorm * 2.0 - 1.0, fract(depth) * 2.0 - 1.0);
      float cellDist = length(cellUV);
      float arch = cos(wNorm * PI * 2.0) * 0.35 + sin(depth * PI * 2.0) * 0.35;
      float lotus = length(vec2(wNorm - 0.5, sin(depth * PI) * 0.65)) - 0.42;
      float macroForm = mix(arch, lotus, 0.5 + 0.5 * sin(u_journey * 0.28));
      float medallion = (sin(cellDist * 7.5 - u_travel * 1.0) + cos(wNorm * PI * 4.0) * 0.45) * 0.45;
      float diamond = abs(cellUV.x) + abs(cellUV.y) - 0.70;
      float microForm = mix(medallion, diamond, 0.5 + 0.5 * cos(u_journey * 0.24));
      float detailMix = smoothstep(0.58, 1.22, u_formScale);
      float v5Pattern = mix(macroForm, microForm, detailMix);
      float pattern = mix(v4Pattern, v5Pattern, smoothstep(0.15, 0.85, u_archMix));

      float segN = mix(u_segA, u_segB, segBlendSmooth);
      float halfSeg = PI / segN;
      float aRawC = mix(rawFold(aBase, u_segA), rawFold(aBase, u_segB), segBlendSmooth);
      float wNormC = mix(normFold(aBase, u_segA), normFold(aBase, u_segB), segBlendSmooth);
      float aClamp = min(aRawC, halfSeg);
      float pEdge = r * cos(aClamp);
      float pVert = r * cos(halfSeg - aClamp);
      float vm = 0.5 + 0.5 * sin(u_journey * 0.17);
      float C = u_clarity;
      float mD = mix(r, mix(pEdge, pVert, vm), max(u_poly, C * 0.85));   // hohe Geometrie: Vielecke statt Kreise
      mD *= 1.0 - 0.16 * C * cos(wNormC * PI * 2.0 + PI);               // ... mit Sternzacken je Segment
      mD += u_asym * 0.13 * r * cos(aBase - u_journey * 0.3);
      float logM = -log(mD + 0.03) * 1.4 * u_formScale;               // Ringe ebenfalls logarithmisch: wachsen endlos aus der Mitte
      // WICHTIG: Die Fahrstrecke (u_travel wächst unbegrenzt) darf NIE mit einer veränderlichen Größe multipliziert werden,
      // sonst lässt jede kleine Änderung der Ringdichte die Ringe wild vor- und zurückrasen (das war das Zucken seit v12).
      float ringPhase = logM * u_ring * 0.6 + u_travel * 6.0;
      float bloom = cos(wNormC * PI * 2.0 + logM * 2.2 - u_journey * 0.35);
      float clean = sin(ringPhase + (0.22 + 0.9 * C) * bloom) * (0.80 + 0.20 * bloom) + (0.05 + 0.25 * C) * cos(wNormC * PI * 4.0 - ringPhase * 0.5);
      pattern = mix(pattern, clean, C);
      if (u_spag > 0.005) {                                             // gewollte Fäden-Phase: weich eingeblendet, fließt mit nach außen
        float spag = v4Endless(aRaw, depth, 18.0);
        pattern = mix(pattern, spag, u_spag * 0.9);
      }

      float bloomWidth = 0.046 + u_clap * 0.018 - u_tension * 0.014;
      float glow = (0.054 + u_clap * 0.024) / (abs(pattern) + bloomWidth);
      glow = clamp(glow, 0.0, 2.3);
      float bodyFill = 0.5 + 0.5 * cos(pattern * PI * 1.4);

      float colorCoord = depth * 0.10 + wNorm * 0.20 + u_mid * 0.26 + u_journey * 0.05 + melShift();
      vec3 mainCol = customPalette(colorCoord);
      vec3 glowCol = customPalette(colorCoord + 0.34);

      vec3 col = mainCol * bodyFill * (0.26 + u_bass * 0.22);
      col += glowCol * glow * (0.76 + u_kick * 0.32 + u_clap * 0.38);
      col += u_col3 * pow(glow * 0.52, 2.0) * (u_high * 0.35 + u_clap * 0.55 + u_mel * 0.45);
      col += u_col2 * exp(-r * 3.9) * (0.22 + u_kick * 0.34);
      col *= smoothstep(0.0, 0.035, r);
      col += mix(u_col3, vec3(1.0), 0.3) * exp(-r * 9.0) * 0.35;      // leuchtender Fluchtpunkt: Licht am Ende des Tunnels
      return col;
    }

    // WELT 1: FRAKTAL-KALEIDOSKOP (Kali-Menge, endloser Zoom in die Tiefe)
    vec3 kaliLayer(vec2 p, float s) {
      p *= s;
      vec2 c = vec2(0.82 + 0.10 * sin(u_journey * 0.21), 0.58 + 0.09 * cos(u_journey * 0.17));
      float lines = 0.0, rings = 0.0, acc = 0.0, w = 1.0;
      for (int i = 0; i < 8; i++) {
        p = abs(p) / max(dot(p, p), 0.0004) - c;
        float l = length(p);
        lines += w * 0.022 / (abs(p.y) + 0.022);
        rings += w * 0.010 / (abs(l - 0.62) + 0.010);
        acc += w * exp(-l * 1.6);
        w *= 0.62;
      }
      return vec3(lines, rings, acc);
    }
    vec3 worldFractal(float r, float aBase, float segBlendSmooth) {
      float aF = mix(rawFold(aBase, u_segA), rawFold(aBase, u_segB), segBlendSmooth);
      float sogC = clamp(u_sog, 0.0, 1.0);
      float rr = mix(r, r * (0.55 + 0.6 * r), sogC * 0.6);
      vec2 p = vec2(cos(aF), sin(aF)) * rr;
      float f = fract(u_travel * 0.20);
      vec3 L = kaliLayer(p, 1.15 * exp2(-f)) * (1.0 - f) + kaliLayer(p, 1.15 * exp2(1.0 - f)) * f;
      float cc = L.z * 0.25 + r * 0.30 + u_journey * 0.05 + melShift();
      vec3 body = customPalette(cc), lineCol = customPalette(cc + 0.34);
      float lines = clamp(L.x * 1.35 - 0.22, 0.0, 2.3);
      float rings = clamp(L.y * 1.1, 0.0, 2.0);
      vec3 col = body * clamp(L.z * 0.6, 0.0, 1.0) * (0.30 + u_bass * 0.30);
      col += lineCol * lines * (0.80 + u_clap * 0.40 + u_tension * 0.3);
      col += u_col3 * pow(lines * 0.5, 2.0) * (u_high * 0.35 + u_clap * 0.5 + u_mel * 0.45);
      col += u_col3 * rings * (0.30 + u_kick * 0.8 + u_mel * 0.4);
      col += u_col2 * exp(-r * 4.5) * (0.18 + u_kick * 0.3);
      col *= smoothstep(0.0, 0.08, r);
      return col;
    }

    // WELT 2: RAUM-TUNNEL (Raymarching: Polygon-Röhre mit Leuchtringen)
    float gRing, gSegN;
    vec2 tPath(float z) { return vec2(sin(z * 0.21) * 0.55, cos(z * 0.16) * 0.42); }
    float polyD(vec2 q, float N) {
      float an = atan(q.y, q.x), sa = 2.0 * PI / N;
      an = mod(an + sa * 0.5, sa) - sa * 0.5;
      return length(q) * cos(an);
    }
    vec3 mapParts(vec3 p) {
      vec2 q = p.xy - tPath(p.z);
      float pd = polyD(q, gSegN);
      float zr = mod(p.z, 2.5) - 1.25;
      return vec3(1.25 - pd, length(vec2(pd - 1.02, zr)) - 0.028, 100.0);   // kein Objekt mehr in der Mitte
    }
    vec3 camRay(vec2 uv, float camZ, vec2 pathNow, vec2 pathAhead, float fov) {
      vec3 ro = vec3(pathNow, camZ), ta = vec3(pathAhead, camZ + 1.6);
      vec3 fw = normalize(ta - ro), rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), up = cross(fw, rt);
      vec2 uvr = rot2(-u_rotation * 0.6) * uv;
      return normalize(uvr.x * rt + uvr.y * up + fov * fw);
    }
    vec3 worldRay(vec2 uv, float segBlendSmooth) {
      gRing = 0.0;
      gSegN = floor(mix(u_segA, u_segB, segBlendSmooth) + 0.5);
      float camZ = u_travel * 2.2;
      vec3 ro = vec3(tPath(camZ), camZ);
      vec3 rd = camRay(uv, camZ, tPath(camZ), tPath(camZ + 1.6), 1.25 + 0.25 * (1.0 - clamp(u_sog, 0.0, 2.0) * 0.5));
      float t = 0.05;
      vec3 dp = vec3(1.0);
      for (int i = 0; i < 72; i++) {
        dp = mapParts(ro + rd * t);
        float d = min(dp.x, min(dp.y, dp.z));
        gRing += exp(-dp.y * 38.0);
        if (d < 0.002 || t > 28.0 || float(i) > 72.0 * u_q) break;
        t += d * (0.8 + 0.35 * (1.0 - u_q));
      }
      vec3 p = ro + rd * t;
      float fog = exp(-t * 0.085);
      vec2 q = p.xy - tPath(p.z);
      float an = atan(q.y, q.x);
      float cc = p.z * 0.04 + an * 0.08 + u_journey * 0.05 + melShift();
      vec3 wc = customPalette(cc), gc = customPalette(cc + 0.34);
      vec3 col = vec3(0.0);
      if (dp.y < 0.01) {
        col = mix(gc, u_col3, 0.5) * (1.1 + u_kick * 1.4) * fog;
      } else {
        float segLen = 2.5 * tan(PI / gSegN);
        float u = fract(an * gSegN / (2.0 * PI) + 0.5);
        float v = fract(p.z * 0.6);
        float dl = min(min(u, 1.0 - u) * segLen, min(v, 1.0 - v) / 0.6);
        col = (wc * (0.06 + 0.14 * u_bass) + gc * 0.02 / (dl + 0.02) * 0.55 * (0.6 + u_clap * 0.5 + u_tension * 0.3)) * fog;
      }
      col += u_col3 * gRing * 0.020 * (0.55 + u_kick * 1.2);
      return col;
    }

    // (Welt 3, die alte Synthwave-Fahrt, ist seit v23 ein eigener Modus: module/08-modus-roadtrip.js)
    float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }

    // WELT 4: ORGANISCHE HÖHLE (Gyroid-Raymarching, Kanten leuchten wie Neon-Membranen)
    float gVein;
    float gyr(vec3 p) { return dot(sin(p), cos(p.yzx)); }
    float mapG(vec3 p) {
      vec2 pc = tPath(p.z * 0.8) * 0.8;
      float tube = 0.62 - length(p.xy - pc);                    // freier Flugkanal
      float g = (abs(gyr(p * 2.9 + vec3(0.0, 0.0, u_journey * 0.05))) - 0.16) / 4.6;
      return max(g, tube);
    }
    vec3 worldGyroid(vec2 uv) {
      float camZ = u_travel * 1.7;
      vec2 pn = tPath(camZ * 0.8) * 0.8, pa = tPath((camZ + 1.6) * 0.8) * 0.8;
      vec3 ro = vec3(pn, camZ);
      vec3 rd = camRay(uv, camZ, pn, pa, 1.3);
      float t = 0.02; float d = 1.0; gVein = 0.0;
      for (int i = 0; i < 70; i++) {
        vec3 p = ro + rd * t;
        d = mapG(p);
        gVein += exp(-abs(gyr(p * 5.2)) * 10.0) * 0.010;
        if (d < 0.002 || t > 14.0 || float(i) > 70.0 * u_q) break;
        t += d * (0.9 + 0.3 * (1.0 - u_q));
      }
      vec3 p = ro + rd * t;
      vec2 e = vec2(0.003, 0.0);
      vec3 n = normalize(vec3(mapG(p + e.xyy) - mapG(p - e.xyy), mapG(p + e.yxy) - mapG(p - e.yxy), mapG(p + e.yyx) - mapG(p - e.yyx)));
      float rim = pow(1.0 - abs(dot(n, rd)), 3.0);
      float fog = exp(-t * 0.16);
      float cc = p.z * 0.05 + dot(n, vec3(0.3, 0.5, 0.2)) * 0.3 + u_journey * 0.05 + melShift();
      vec3 base = customPalette(cc), edgeC = customPalette(cc + 0.34);
      float hit = step(t, 13.9);
      vec3 col = base * (0.10 + 0.25 * max(dot(n, normalize(vec3(0.3, 0.8, -0.4))), 0.0)) * (0.6 + u_bass * 0.6) * hit;
      col += edgeC * rim * 2.0 * (0.7 + u_clap * 0.5 + u_tension * 0.3) * hit;
      col += u_col2 * pow(rim, 6.0) * 0.8 * hit;
      col *= fog;
      col += u_col3 * gVein * (0.5 + u_kick * 0.9 + u_mel * 0.5) * fog;
      return col;
    }

    // WELT 5: HYPERRAUM (Sternen-Warp mit Nebel, im Kaleidoskop gefaltet)
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    vec3 worldHyper(float r, float aBase, float segBlendSmooth) {
      float aF = mix(rawFold(aBase, u_segA), rawFold(aBase, u_segB), segBlendSmooth);
      float zc = log(r + 0.02) * 2.2 - u_travel * 1.6;           // Tiefe: alles strömt gleichmäßig nach außen
      vec3 col = vec3(0.0);
      // Nebel
      vec2 np = vec2(aF * 3.0, zc * 0.8);
      float neb = vnoise(np) * 0.6 + vnoise(np * 2.1 + 3.7) * 0.3 + vnoise(np * 4.3 + 7.1) * 0.15;
      vec3 nebC = customPalette(neb * 0.6 + zc * 0.05 + u_journey * 0.05 + melShift());
      col += nebC * pow(neb, 2.6) * 0.55 * (0.6 + u_bass * 0.5) * smoothstep(0.05, 0.4, r);
      float bands = 0.5 + 0.5 * sin(zc * 3.0 + aF * 0.0);              // feine Lichtringe, die nach außen strömen
      col += customPalette(zc * 0.1 + 0.34) * pow(bands, 18.0) * 0.25 * smoothstep(0.1, 0.5, r);
      // Sterne als Lichtstreifen (radial gestreckt)
      for (int L = 0; L < 3; L++) {
        float fl = float(L);
        vec2 g = vec2(aF * (9.0 + fl * 5.0), zc * (2.0 + fl * 0.7) + fl * 13.7);
        vec2 id = floor(g), f = fract(g) - 0.5;
        float h = hash21(id + fl * 17.0);
        if (h > 0.45) {
          vec2 sp = (vec2(hash21(id + 1.3), hash21(id + 7.1)) - 0.5) * 0.6;
          vec2 dd = f - sp; dd.y *= 0.16;
          float s = 0.009 / (length(dd) + 0.009);
          s = max(0.0, s - 0.08) * 1.6;
          vec3 sc = mix(vec3(1.0), customPalette(h * 3.0 + 0.34), 0.5);
          col += sc * s * (0.45 + 0.75 * smoothstep(0.05, 0.8, r)) * (0.8 + u_high * 0.5 + u_mel * 0.4);
        }
      }
      col += u_col3 * exp(-r * 7.0) * (0.5 + u_kick * 0.6);          // gleißender Kern
      col += u_col2 * exp(-r * 2.2) * 0.12;
      return col;
    }

    void main() {
      if (u_energy < 0.004) {
        gl_FragColor = vec4(0.01, 0.01, 0.015, 1.0);
        return;
      }

      vec2 uv0 = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
      vec2 uv = uv0 + vec2(sin(u_travel * 0.16), cos(u_travel * 0.13)) * 0.035;
      float px = 2.0 / min(u_resolution.x, u_resolution.y);

      float r = length(uv);
      float a = atan(uv.y, uv.x) + u_rotation;
      float sogX = max(u_sog - 1.0, 0.0);
      a += u_asym * (0.30 * sin(a + r * 2.6 - u_journey * 0.6) + 0.55 * r * sin(u_journey * 0.21 + 1.3));
      float aPlain = a;                                              // Tunnel, Blüten, Neon-Kranz: ohne Sog-Strudel
      float aBase = a + sogX * 0.55 * log(1.0 / (r + 0.06));         // andere Welten: Strudel ab Sog > 100 %
      float sb = smoothstep(0.0, 1.0, u_segBlend);

      // ---- Welten (jede höchstens einmal berechnet) + Portal-Übergang aus der Mitte ----
      bool mixing = u_worldMix > 0.001;
      float wa = floor(u_worldA + 0.5), wb = floor(u_worldB + 0.5);
      vec3 c0 = vec3(0.0), c1 = vec3(0.0), c2 = vec3(0.0), c3 = vec3(0.0), c4 = vec3(0.0), c5 = vec3(0.0);
      if (wa == 0.0 || (mixing && wb == 0.0)) c0 = worldTunnel(r, aPlain, sb);
      if (wa == 1.0 || (mixing && wb == 1.0)) c1 = worldFractal(r, aBase, sb);
      if (wa == 2.0 || (mixing && wb == 2.0)) c2 = worldRay(uv, sb);
      if (wa == 4.0 || (mixing && wb == 4.0)) c4 = worldGyroid(uv);
      if (wa == 5.0 || (mixing && wb == 5.0)) c5 = worldHyper(r, aBase, sb);
      vec3 cA = wa == 0.0 ? c0 : wa == 1.0 ? c1 : wa == 2.0 ? c2 : wa == 3.0 ? c3 : wa == 4.0 ? c4 : c5;
      vec3 finalCol = cA;
      if (mixing) {
        vec3 cB = wb == 0.0 ? c0 : wb == 1.0 ? c1 : wb == 2.0 ? c2 : wb == 3.0 ? c3 : wb == 4.0 ? c4 : c5;
        float m = smoothstep(0.0, 1.0, u_worldMix);
        float soft = mix(0.30, 1.8, u_worldSoft);                    // Reise: breiter, nebliger Übergang aus der Mitte
        float edge = m * (2.4 + soft);
        float k = smoothstep(edge - soft, edge, length(uv0));
        finalCol = mix(cB, cA, k);
        finalCol += u_col3 * exp(-abs(length(uv0) - edge + 0.15) * 14.0) * 0.55 * sin(m * PI) * (1.0 - u_worldSoft);
      }

      // Build-up leuchtet leicht auf, Drop blitzt aus der Mitte (nur Licht, keine Bewegung)
      finalCol *= 1.0 + u_tension * 0.14 + u_drop * 0.45;
      finalCol += vec3(1.0) * u_drop * exp(-r * 2.4) * 0.30;

      // Gefaltete Koordinaten für Blüten und Neon-Kranz
      float segN = mix(u_segA, u_segB, sb);
      float halfSeg = PI / segN;
      float aRawC = mix(rawFold(aPlain, u_segA), rawFold(aPlain, u_segB), sb);
      vec3 fMain = customPalette(r * 0.25 + u_journey * 0.05 + melShift());
      vec3 fGlow = customPalette(r * 0.25 + u_journey * 0.05 + melShift() + 0.34);

      // ---- BLÜTEN (gelegentlich, im Glow-Stil der Palette) ----
      if (u_flower > 0.003) {
        float F = u_flower, prog = u_flowerProg;
        vec4 fl = vec4(0.0);
        if (u_flowerMode < 0.5) {
          float sz = mix(0.18, 0.95, smoothstep(0.0, 0.8, prog));
          float th = aPlain - u_rotation * 0.6;
          vec2 q = vec2(cos(th), sin(th)) * r / sz;
          fl = flower(q, u_flowerType, smoothstep(0.0, 0.55, prog), px / sz);
        } else {
          vec2 P = vec2(cos(aRawC), sin(aRawC)) * r;
          if (u_flowerMode < 1.5) {
            float fr = 0.07 * exp(prog * 3.3);
            float sz = fr * 0.34;
            fl = flower((P - vec2(fr, 0.0)) / sz, u_flowerType, smoothstep(0.0, 0.35, prog), px / sz);
          } else {
            for (int i = 0; i < 4; i++) {
              float fi = float(i);
              float t = fract(prog * 1.6 + fi * 0.25);
              float fr = 0.09 * exp(t * 3.0);
              float ang = mod(fi, 2.0) * halfSeg * 0.6;
              float sz = fr * 0.17;
              vec4 f2 = flower((P - fr * vec2(cos(ang), sin(ang))) / sz, u_flowerType, smoothstep(0.0, 0.25, t), px / sz);
              fl = max(fl, f2 * smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.8, t));
            }
          }
        }
        vec3 petalCol = mix(fMain, u_col1, 0.45) * mix(0.35, 0.95, fl.w);
        vec3 edgeCol = mix(fGlow, vec3(1.0), 0.18);
        finalCol = mix(finalCol, finalCol * 0.30 + petalCol * 0.75, fl.y * F * 0.82);
        finalCol += edgeCol * clamp(fl.x, 0.0, 2.0) * F * (0.85 + u_kick * 0.4 + u_clap * 0.3);
        finalCol += u_col3 * clamp(fl.z, 0.0, 1.5) * F * (0.9 + u_high * 0.4);
      }

      // ---- NEON-KRANZ: Retro-Symbole als Teil des Mandalas (Drehsymmetrie, wandern nach außen) ----
      if (u_neon > 0.003) {
        float K = clamp(floor(segN + 0.5), 6.0, 10.0);
        float sec = 2.0 * PI / K;
        float idx = floor((aPlain + sec * 0.5) / sec);
        float la = aPlain - idx * sec;
        vec2 P = vec2(cos(la), sin(la)) * r;
        float id = mod(idx, 2.0) < 0.5 ? u_neonA : u_neonB;
        vec3 neonPink = vec3(1.0, 0.16, 0.55), neonCyan = vec3(0.05, 0.85, 0.95);
        vec3 tint = mix(mix(neonPink, neonCyan, mod(idx, 2.0)), u_col3, 0.25);
        float v = 0.0;
        if (u_neonMode < 0.5) {
          float fr = 0.08 * exp(u_neonProg * 3.2);
          float sz = fr * 0.74;
          vec2 q = (P - vec2(fr, 0.0)) / sz;
          v = icon(vec2(-q.y, q.x), id);                          // Symbol steht radial ("oben" = außen)
        } else {
          for (int i = 0; i < 3; i++) {
            float t = fract(u_neonProg * 1.4 + float(i) / 3.0);
            float fr = 0.10 * exp(t * 2.9);
            float sz = fr * 0.55;
            vec2 q = (P - vec2(fr, 0.0)) / sz;
            v = max(v, icon(vec2(-q.y, q.x), mod(float(i), 2.0) < 0.5 ? id : (u_neonA + u_neonB - id)) * smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.82, t));
          }
        }
        finalCol += tint * v * u_neon * 1.25 * (0.85 + u_kick * 0.35) + vec3(1.0) * smoothstep(0.72, 1.0, v) * 0.45 * u_neon;
      }

      finalCol *= smoothstep(0.004, 0.05, u_energy);
      gl_FragColor = vec4(finalCol, 1.0);
    }`;
