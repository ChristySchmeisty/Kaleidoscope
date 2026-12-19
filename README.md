<p align="center"><img src="assets/icon.png" width="120" alt=""></p>

<h1 align="center">Kaleidoscope</h1>

<p align="center">A relaxed, music-reactive visualizer for Spotify – made for watching on a big TV.<br>
Nothing flickers fast; shapes breathe, flow and dance with the beat.</p>

<p align="center"><img src="docs/images/kaleidoscope.jpg" width="49%"> <img src="docs/images/road-trip.jpg" width="49%"><br>
<img src="docs/images/ascii-cover.jpg" width="49%"> <img src="docs/images/gif-party.jpg" width="49%"><br>
<img src="docs/images/stormy-sea.jpg" width="49%"> <img src="docs/images/stormy-sea-1bit.jpg" width="49%"><br>
<img src="docs/images/ski-slope.jpg" width="49%"> <img src="docs/images/ski-slope-fireworks.jpg" width="49%"></p>

## Modes

Switch with **O** (or in the settings). The app never switches modes on its own.

| Mode | What you see |
|---|---|
| 🔮 **Kaleidoscope** | Endless flight through tunnel, fractal, space tunnel, organic cave and hyperspace worlds. Long, calm chapters; the music tints light and colour. |
| 🌴 **Synthwave road trip** | An 80s car cruising through beach, desert, city, bridge and forest. Grid speed locked to the song’s BPM, billboards with pop-culture easter eggs, storms, diners, UFOs … |
| ⌨ **ASCII cover** | The current album cover as a slowly turning 3D object made of characters, with a matrix-rain transition on every new song. |
| 🐾 **GIF party** | Your own dancing GIFs on a disco stage, each one synced to the beat. Very rarely (1 : 1000 per bar) every GIF shows up at once – the chaos moment. |
| 🌊 **Stormy sea** | A brig or trawler in a pixel-art storm. Swell in time with the music, rogue wave on drops, lightning in the cover colours. Optional 1-bit style (homage to *Return of the Obra Dinn*): on drops time freezes and the camera circles the ship. |
| ⛷ **Ski slope** | A pixel-art mountain at night. Every detected note sends a skier down in its own colour (C red … B pink), the tracks paint a picture over the song. Fireworks on drops, the snow groomer smooths the slope on every new song. |

Want to try the GIF party right away? `examples/gifs` has a few test dancers.

**Filters:** 📹 CCTV, 📺 CRT (curved tube, scanlines; switching modes turns the TV off and on) and ◐ 1-bit.
**Performance levels:** Full / Medium / Light, chosen automatically per computer – Light runs on old laptops with Intel HD graphics.

## Install (Windows)

1. Download `Kaleidoscope-<version>-win-x64.zip` from **[Releases](../../releases/latest)**.
2. Extract it into a folder of your choice (e.g. `C:\Kaleidoscope` or `D:\Apps\Kaleidoscope`) and start **`Kaleidoscope.exe`**.
   Windows may warn that the app is unknown (it is not code-signed): *More info → Run anyway*.
3. Play music in Spotify. The app listens to the system audio automatically.

Optional: **E → Spotify → Connect** for song titles, cover colours, the ASCII cover and safe song changes
(needs a free app on [developer.spotify.com](https://developer.spotify.com) – the settings explain how).

### Updates

The app checks GitHub on every start and updates itself (only the visualizer files in `app/`, a few hundred KB).
Settings → **Updates**: turn automatic updates off, or “Check now”.
Only when a release says so do you need to download the full ZIP again (when the `.exe` itself changed).

### Your data

Everything personal lives in the `data` folder next to the exe: settings, Spotify login, GIFs, taste notes.
Copy the whole folder to take everything with you. The performance level is remembered per computer.

## Keys

| Key | | Key | |
|---|---|---|---|
| **O** | next mode | **E** | settings |
| **Space** | hover / stop the car / freeze the dancers | **Double-click** | fullscreen |
| **W** | next world (kaleidoscope) | **B** | bloom / road-side event / swap a dancer / lightning / fireworks |
| **C** | chaos moment (GIF party) | **L / K** | taste note: like / dislike |
| **S / P / Z** | sea: ship / style / freeze a moment | **G / V** | ski slope: snow groomer / switch routes |
| **T** | tap the beat | **D** | analysis scope |
| **N** | new song | **R** | calibration recording (M / X = markers) |

## Development

Requirements: [Node.js](https://nodejs.org) 20+ and Git.

```bash
npm install
npm start            # run the desktop app in a window (loads app/index.html directly)
npm run check        # syntax + version check (also runs on GitHub for every push)
npm run single       # one self-contained HTML file in dist/ (open it in Chrome to test without Electron)
npm run dist         # build the Windows ZIP + app-update.json locally (on Windows)
```

**Releasing:** `npm run bump -- 26.1.0`, write a few lines in `CHANGELOG.md`, commit, then
`git tag v26.1.0 && git push --follow-tags`. GitHub Actions builds the release; every installed app picks it up on its next start.
If `desktop/` changed, bump with `--shell` so old apps are asked to download the new exe. Details: [docs/SETUP.md](docs/SETUP.md).

### Project structure

```
app/index.html            page, styles and settings panel
app/module/               the visualizer, one file per job (loaded in this order):
  00-version.js           app version + update settings
  00-i18n.js              English/German texts
  00-leistung.js          performance levels, CCTV/CRT filters
  01-audio-analyse.js     beat, tempo, key and melody detection (AudioWorklet)
  02-regie.js             the "director": worlds, chapters, transitions
  03-aufnahme.js          calibration recordings
  04-farben-neon.js       colour palettes, neon shapes
  05-spotify.js           Spotify Web API (PKCE login, now playing, cover)
  06-kaleidoskop-shader.js  main kaleidoscope shader
  07-grafik-kern.js       WebGL core, post-processing, keys
  08-modus-roadtrip.js    synthwave road trip
  09-modus-ascii.js       ASCII cover
  09-modus-gifparty.js    GIF party (decoder, beat detection, stage)
  09-modus-see.js         stormy sea (waves, ship physics, pixel / 1-bit style)
  09-modus-ski.js         ski slope (pixel-art mountain, note detection, skiers)
  10-modi.js              mode switching
  11-audio-songs.js       audio input, song changes
  12-einstellungen.js     settings, presets
  13-render.js            render loop
desktop/                  Electron shell: window, system audio, Spotify login, data folder, updater
tools/                    build, release and test helpers
```

Code comments are mostly German (that is how the project grew); everything on screen is English by default
and German can be switched on under **Settings → 🌐 Language**.

## Notes

- Spotify’s design guidelines don’t allow distorting album art in public apps – this is a personal project for your own screen.
  Please don’t publish recordings that show other people’s cover art or GIFs.
- The road-trip billboards contain fictional pop-culture references; no real persons.
