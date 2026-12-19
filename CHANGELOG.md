# Changelog

## v26.2.0 – 2026-12-19

- New mode ⛷ **Ski slope**: a pixel-art mountain at night with a floodlit slope. Every detected note sends a skier down –
  colour = pitch (C red … B pink), bright and small = high, dark and big = low. The tracks paint a picture over the song.
  *Rainbow* routes give every pitch its own lane, *Free* lets everyone carve wildly. A drop sets off fireworks in the
  cover colours (everyone hops), a song change sends the snow groomer to smooth the slope.
- New note detection for this mode (its own semitone spectrum D2…C7): catches fast repeated notes, ignores kick drums
  and sidechain pumping, sorts out overtones, gets stricter on its own in dense drops. Settings: *Calm / Normal / Everything*.
- Keys in the ski slope: B = fireworks, G = snow groomer, V = switch routes, Space = pause.

## v26.1.0 – 2026-12-19

- New mode 🌊 **Stormy sea**: a brig (or a trawler) in a storm, rendered as pixel art. The big swell rolls in time
  (every 2 bars, every 4 on fast songs), bass raises the sea, a drop sends a rogue wave, lightning on the beat in the cover colours.
  The ship floats with its own physics. Lots of details: stern windows, lanterns, rigging, crew, radar, nets …
- Style **1-bit** for the sea – a homage to the look of *Return of the Obra Dinn*: two colours, outlines, dithering.
  On every drop time stands still and the camera circles the frozen ship. Space stops time, Z freezes a moment.
- New filter **◐ 1-bit** for every mode (Settings → Light & colour → Filter).
- Song title field now shows its status texts in English too.

## v26.0.0 – 2026-12-17

- Project moved to GitHub: releases are built automatically, installed apps update themselves on start.
- English user interface (German can be switched on in the settings: 🌐 Language).
- New folder layout: `Kaleidoscope.exe`, `app/` (the visualizer), `data/` (your settings, GIFs, Spotify login).
  An old `daten` folder is picked up automatically.
- Settings → Updates: automatic on/off, “Check now”.
- New app icon.

## v25.1 – 2026-12-16

- CRT filter: curved tube, scanlines, shadow mask, halation; switching modes turns the TV off and on with a channel display.

## v25 – 2026-12-16

- Performance levels Full / Medium / Light (+ Auto, remembered per computer), road trip much cheaper to render.
- CCTV filter with on-screen display.
- Portable folder with data next to the exe.

## v24 – 2026-12-15

- GIF party mode: dancing GIFs in sync with the beat, disco stage, chaos moment (1 : 1000 per bar).

## v23 – 2026-12-14

- Modes instead of worlds: Kaleidoscope, Synthwave road trip, ASCII cover. Code split into modules.
