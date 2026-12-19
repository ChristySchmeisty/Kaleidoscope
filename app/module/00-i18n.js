// Kaleidoscope – language (English by default, German selectable).
// The code and the HTML are written in German; this module translates everything the user sees on screen.
// It watches the page (MutationObserver) and swaps known German text for English – static HTML, notifications,
// the status line, lists. Song titles, GIF names and anything marked data-noi18n are never touched.
// Adding a text: put the exact German string and its English version into I18N_EN (or a pattern into I18N_PATTERNS).

const I18N_EN = {
  // ---------- general / top bar ----------
  'Noch keine GIFs da.': 'No GIFs yet.',
  'E → Einstellungen → „📁 GIF-Ordner wählen“': 'E → Settings → “📁 Choose GIF folder”',
  'oder GIFs einfach ins Fenster ziehen.': 'or just drag GIFs into the window.',
  '🎵 Reise starten': '🎵 Start journey',
  '✅ Verbunden': '✅ Connected',
  'Takt manuell tippen (oder Taste T)': 'Tap the beat manually (or key T)',
  'Analyse-Scope (Taste D)': 'Analysis scope (key D)',
  'Kalibrier-Aufnahme starten/stoppen (Taste R). Während der Aufnahme: M = hier fehlte eine Reaktion, X = falsche Reaktion':
    'Start/stop calibration recording (key R). While recording: M = a reaction was missing here, X = wrong reaction',
  'Einstellungen: Stil, Welten, Blüten, Muster, Licht (Taste E)': 'Settings: style, worlds, blooms, patterns, light (key E)',
  'Bereit • Spotify-Tab Audio teilen': 'Ready • share the Spotify tab audio',
  'Warte auf Systemton …': 'Waiting for system audio …',
  'Erkannte Tonart': 'Detected key',
  'Erkannte Melodie / Gesang (Tonhöhe)': 'Detected melody / vocals (pitch)',
  'Farbwelt & Harmonie': 'Colour world & harmony',
  'Farben aus dem Album-Cover (Spotify-Verbindung nötig)': 'Colours from the album cover (needs Spotify connection)',
  'Nicht verbunden': 'Not connected',
  'Titel, Cover-Farben & sichere Songwechsel': 'Title, cover colours & reliable song changes',
  'Verbinden': 'Connect', 'Trennen': 'Disconnect',
  'Client-ID aus dem Spotify-Dashboard': 'Client ID from the Spotify dashboard',
  'Gleicher Wert wie in Spotify unter Einstellungen > Wiedergabe > Crossfade': 'Same value as in Spotify under Settings > Playback > Crossfade',
  'Regler (grün = Standard)': 'Sliders (green = default)',
  'Alle Einstellungen': 'All settings',
  '⚙ Mehr': '⚙ More',
  'Gleichmäßige Fahrt in die Tiefe. Die Musik verändert diese Bewegung nie – nur Licht, Farbe und Muster.':
    'Steady flight into the depth. The music never changes this motion – only light, colour and patterns.',
  'Reise-Tempo': 'Journey speed',
  'Helligkeit des Aufblitzens bei Kick, Clap, Melodie und Drop. 0 % = kein Blitzen, nur ruhiges Leuchten.':
    'Brightness of the flashes on kick, clap, melody and drop. 0 % = no flashing, just a calm glow.',
  'Beat-Blitz': 'Beat flash',
  'Nachzieh-Spuren entlang der Flugrichtung und weiches Leuchten. 0 % = klares Bild ohne Spuren.':
    'Motion trails along the flight direction and soft glow. 0 % = clear image without trails.',
  'Nachglühen': 'Afterglow',
  'O = Modus (Kaleidoskop / Roadtrip / ASCII / GIF-Party / See / Piste) • Leertaste = Schweben/Anhalten • Doppelklick = Vollbild • T = Tap • D = Scope • N = neuer Song • E = Einstellungen • W = nächste Welt • B = Blüte • L/K = gefällt/stört • R = Aufnahme (M/X = Marker) • Doppelklick auf Regler = Standard •':
    'O = mode (Kaleidoscope / Road trip / ASCII / GIF party / Sea / Ski slope) • Space = hover/stop • Double-click = fullscreen • T = tap • D = scope • N = new song • E = settings • W = next world • B = bloom • L/K = like/dislike • R = recording (M/X = markers) • Double-click a slider = default •',
  // ---------- settings ----------
  '⚙ Einstellungen': '⚙ Settings',
  'Alles auf Standard (Farben & Spotify bleiben)': 'Everything back to default (colours & Spotify stay)',
  '↺ Standard': '↺ Default',
  'Modus': 'Mode',
  'GIF-Party': 'GIF party', 'Synthwave-Roadtrip ': 'Synthwave road trip',
  '🔮 Kaleido': '🔮 Kaleido', '🌴 Roadtrip': '🌴 Road trip', '⌨ ASCII': '⌨ ASCII', '🐾 GIF-Party': '🐾 GIF party',
  'Taste': 'Key',
  'wechselt den Modus. Unten stehen nur die Einstellungen des gewählten Modus.': 'switches the mode. Below you only see the settings of the selected mode.',
  'Eigene': 'Custom',
  'Aktuelle Einstellungen im gewählten Platz speichern (überschreibt)': 'Save current settings into the selected slot (overwrites)',
  'L = gefällt mir, K = stört mich. Jede Notiz merkt sich Welt, Song, Einstellungen und was gerade passiert.':
    'L = I like this, K = this bothers me. Each note remembers world, song, settings and what is happening.',
  '⬇ Exportieren': '⬇ Export',
  'Preset = alle Einstellungen auf einmal. Eigene Plätze: leerer Platz speichert, belegter Platz lädt, 💾 überschreibt den gewählten.':
    'Preset = all settings at once. Custom slots: an empty slot saves, a filled slot loads, 💾 overwrites the selected one.',
  'Stil': 'Style',
  '🌿 Reise (entspannt)': '🌿 Journey (relaxed)', '⚡ Lebendig': '⚡ Lively',
  'Reise:': 'Journey:',
  'lange Kapitel (Welt, Form, Symmetrie bleiben eine Weile), sehr langsame Übergänge, die Musik färbt Licht und Farbe.':
    'long chapters (world, shape and symmetry stay for a while), very slow transitions, the music tints light and colour.',
  'Lebendig:': 'Lively:',
  'reagiert auf Drops, Abschnitte und Phrasen.': 'reacts to drops, sections and phrases.',
  'Welten': 'Worlds',
  'Wie lange ein Kapitel im Reise-Modus dauert (Welt, Form und Symmetrie bleiben so lange).': 'How long a chapter lasts in journey style (world, shape and symmetry stay that long).',
  'Kapitel-Länge': 'Chapter length',
  'Welt-Wechsel': 'World changes',
  'Selten': 'Rare', 'Ab und an': 'Now and then', 'Oft': 'Often',
  'Sog in Fraktal, Raum-Tunnel, Höhle und Hyperraum (über 100 % Strudel). Ändert NICHT die Geschwindigkeit.':
    'Pull in Fractal, Space tunnel, Cave and Hyperspace (above 100 % = vortex). Does NOT change the speed.',
  'Sog (Welten)': 'Pull (worlds)',
  'Blüten': 'Blooms', 'Häufigkeit': 'Frequency', 'Aus': 'Off', 'Retro / Neon': 'Retro / neon', 'Passend': 'Matching', 'Immer': 'Always',
  'Synthwave-Roadtrip': 'Synthwave road trip',
  'Wie viele Gitterlinien pro Schlag unter dem Auto durchlaufen. Das Tempo folgt der BPM des Songs und beschleunigt/bremst sanft zwischen Songs.':
    'How many grid lines pass under the car per beat. The speed follows the song’s BPM and gently speeds up/slows down between songs.',
  'Fahrt-Tempo': 'Driving speed',
  'Wie oft am Straßenrand und am Himmel etwas passiert (seltene Dinge bleiben selten).': 'How often something happens by the road and in the sky (rare things stay rare).',
  'Ereignisse': 'Events',
  'Eigene Werbetafeln – eine pro Zeile im Format': 'Your own billboards – one per line in the format',
  'OBEN | UNTEN | Quelle': 'TOP | BOTTOM | source',
  '(Quelle darf fehlen). Sie kommen öfter als die eingebauten.': '(source is optional). They show up more often than the built-in ones.',
  'Übernehmen': 'Apply',
  'Leertaste hält das Auto an (nochmal = weiter). B = sofort etwas am Straßenrand.': 'Space stops the car (again = drive on). B = something by the road right now.',
  'ASCII-Cover': 'ASCII cover',
  'Das Cover des laufenden Songs aus Zeichen. Ein Objekt auf ruhigem Hintergrund wird freigestellt und dreht sich als 3D-Körper, vollflächige Cover drehen sich als Token.':
    'The current song’s cover made of characters. An object on a plain background is cut out and spins as a 3D body, full-bleed covers spin as a token.',
  'Darstellung': 'Display', 'Objekt': 'Object', 'Welle': 'Wave', 'Zeichen': 'Characters', 'Grob': 'Coarse', 'Blöcke': 'Blocks',
  'Farbe': 'Colour', 'Dichte': 'Density', 'Mittel': 'Medium', 'Fein': 'Fine', 'Sehr fein': 'Very fine', 'Drehung': 'Rotation', 'Langsam': 'Slow', 'Schnell': 'Fast',
  'Noch keine GIFs. Lege einen Ordner mit tanzenden GIFs an und wähle ihn hier aus – oder zieh GIFs einfach ins Fenster.':
    'No GIFs yet. Make a folder with dancing GIFs and choose it here – or just drag GIFs into the window.',
  '📁 GIF-Ordner wählen': '📁 Choose GIF folder', '↻ Neu einlesen': '↻ Rescan',
  'Tänzer': 'Dancers', 'Wechselnd': 'Varying', 'Bühne': 'Stage', 'Kaleidoskop': 'Kaleidoscope', 'Dunkel': 'Dark',
  'Tanzen auf': 'Dance to', 'jeden Schlag': 'every beat', 'halbes Tempo': 'half tempo',
  'Wechsel': 'Swap', 'Ruhig': 'Calm', 'pro Song': 'per song', 'Nie': 'Never', 'Bilder': 'Frames', 'Weich': 'Smooth',
  'Liste: 🐢/🐇 = halb/doppelt so schnell tanzen · 🖼 = Hintergrund behalten · 👁 = jetzt zeigen · Haken = mittanzen. B = Tänzer wechseln, Leertaste = Freeze.':
    'List: 🐢/🐇 = dance half/double speed · 🖼 = keep background · 👁 = show now · tick = joins the party. B = swap a dancer, Space = freeze.',
  'Chaos-Moment': 'Chaos moment',
  'Ganz selten tauchen alle GIFs gleichzeitig auf. Taste C löst es sofort aus.': 'Very rarely all GIFs show up at once. Key C triggers it right away.',
  'halb so schnell tanzen': 'dance half as fast', 'doppelt so schnell tanzen': 'dance twice as fast',
  'Hintergrund behalten (im Rahmen zeigen) an/aus': 'keep background (show in a frame) on/off', 'jetzt zeigen': 'show now', 'mittanzen lassen': 'let it dance',
  'Muster & Bewegung': 'Patterns & motion',
  'Wie stark und wie oft die Formen ins Flüssige zerfließen (Spaghettisierung).': 'How strongly and how often the shapes melt into liquid (spaghettification).',
  'Verzerrung': 'Distortion',
  'Hoch = strenge geometrische Figuren (Sterne, Vielecke, Ringe). Niedrig = fließende, organische Formen wie am Anfang.':
    'High = strict geometric figures (stars, polygons, rings). Low = flowing organic shapes like in the beginning.',
  'Geometrie': 'Geometry',
  'Ab und zu fließen die Formen im Tunnel für eine Weile zu feinen Fäden zusammen (Spaghetti) und lösen sich wieder.':
    'Every now and then the shapes in the tunnel flow together into fine threads (spaghetti) for a while and dissolve again.',
  'Fäden': 'Threads',
  'Wie schnell sich Muster und Farben verwandeln.': 'How fast patterns and colours transform.',
  'Wandel': 'Change',
  'Drehgeschwindigkeit des Kaleidoskops (gleichmäßig, nie musikgesteuert).': 'Rotation speed of the kaleidoscope (steady, never driven by the music).',
  'Spiegelachsen, die vorkommen dürfen:': 'Mirror axes that may appear:',
  'Leistung (nur dieser Rechner)': 'Performance (this computer only)',
  'Voll': 'Full',
  'Light: kleineres Bild, 30 fps, weniger Details – für schwache Laptops.': 'Light: smaller image, 30 fps, fewer details – for weak laptops.',
  'Licht & Farbe': 'Light & colour', '📺 Röhre': '📺 CRT', 'Helligkeit': 'Brightness', 'Sättigung': 'Saturation',
  'Audio-Modus': 'Audio mode', '3s Vorblick': '3 s look-ahead',
  'Vorblick aktiv:': 'Look-ahead active:',
  'Spotify-Tab per Rechtsklick auf den Tab →': 'right-click the Spotify tab →',
  '„Tab stummschalten“': '“Mute tab”',
  '. Den Ton hörst du dann verzögert über diese Seite – Bild und Ton laufen synchron, die Analyse „sieht“ aber Drops und Breaks schon vorher.':
    '. You then hear the sound delayed through this page – picture and sound stay in sync, but the analysis “sees” drops and breaks in advance.',
  'Automatisch': 'Automatic', 'An': 'On', '↻ Jetzt prüfen': '↻ Check now', 'prüfe …': 'checking …',
  // ---------- Stürmische See ----------
  '🌊 See': '🌊 Sea', 'Stürmische See': 'Stormy sea', 'Schiff': 'Ship', 'Brigg': 'Brig', 'Kutter': 'Trawler', 'Pixel': 'Pixel', '1-Bit': '1-bit',
  '1-Bit-Farben': '1-bit colours', 'Papier': 'Paper', 'Bernstein': 'Amber', 'Phosphor': 'Phosphor', 'Cover': 'Cover', 'Auflösung': 'Resolution',
  'grob': 'coarse', 'mittel': 'medium', 'fein': 'fine', 'sehr fein': 'very fine', 'Einfrieren bei Drop': 'Freeze on drop', '◐ 1-Bit': '◐ 1-bit',
  'Ein Schiff im Sturm als Pixel-Bild. Die große Welle läuft im Takt, Bass hebt den Seegang, ein Drop schickt eine Riesenwelle, Blitze kommen in den Cover-Farben.':
    'A ship in a storm as pixel art. The big swell rolls in time, bass raises the sea, a drop sends a rogue wave, lightning comes in the cover colours.',
  '1-Bit ist eine Hommage an den Look von „Return of the Obra Dinn“: Bei jedem Drop bleibt die Zeit stehen und die Kamera fährt um das Schiff. Tasten: B = Blitz, S = Schiff, P = Stil, Z = Moment einfrieren, Leertaste = Zeit anhalten.':
    '1-bit is a homage to the look of “Return of the Obra Dinn”: on every drop time stands still and the camera circles the ship. Keys: B = lightning, S = ship, P = style, Z = freeze the moment, Space = stop time.',
  '❄ Zeit angehalten – Leertaste: weiter': '❄ Time stopped – Space: continue',
  'AUSGUCK': 'CROW’S NEST', 'SEE': 'SEA',
  // ---------- Skipiste ----------
  '⛷ Piste': '⛷ Slope', 'Skipiste': 'Ski slope', 'Routen': 'Routes', 'Regenbogen': 'Rainbow', 'Frei': 'Free', 'frei': 'free', 'Spuren': 'Tracks',
  'Verblassen': 'Fade', 'Bis Songende': 'Until song end', 'Notenerkennung': 'Note detection', 'Alles': 'Everything', 'Notennamen': 'Note names',
  'Nachts am Berg: Jede erkannte Note schickt einen Skifahrer los. Farbe = Ton (C rot … H pink), hell und klein = hoch, dunkel und groß = tief. Die Spuren malen über den Song ein Bild, ein Drop zündet ein Feuerwerk, beim Songwechsel walzt die Pistenraupe alles glatt.':
    'A mountain at night: every detected note sends a skier down. Colour = pitch (C red … B pink), bright and small = high, dark and big = low. Over the song the tracks paint a picture, a drop sets off fireworks, and on a song change the snow groomer smooths everything out.',
  '„Regenbogen“: jeder Ton hat seine eigene Bahn. „Ruhig“ zeigt weniger, aber sicherere Noten, „Alles“ erwischt mehr. Tasten: B = Feuerwerk, G = Pistenraupe, V = Routen wechseln, Leertaste = anhalten.':
    '“Rainbow”: every pitch has its own lane. “Calm” shows fewer but surer notes, “Everything” catches more. Keys: B = fireworks, G = snow groomer, V = switch routes, Space = pause.',
  '🎆 Feuerwerk': '🎆 Fireworks', '🚜 Pistenraupe': '🚜 Snow groomer', '⏸ Piste angehalten – Leertaste: weiter': '⏸ Slope paused – Space: continue',
  'GIPFEL': 'SUMMIT', 'PISTE': 'SLOPE',
  // ---------- names ----------
  'Fraktal': 'Fractal', 'Raum-Tunnel': 'Space tunnel', 'Organische Höhle': 'Organic cave', 'Hyperraum': 'Hyperspace',
  'Lilie': 'Lily', 'Hibiskus': 'Hibiscus', 'Zackenstern': 'Spiky star', 'Dahlie': 'Dahlia', 'Kirschblüte': 'Cherry blossom', 'Sonnenblume': 'Sunflower', 'Orchidee': 'Orchid',
  '3D-Objekt': '3D object',
  'Strand': 'Beach', 'Wüste': 'Desert', 'Stadt': 'City', 'Brücke': 'Bridge', 'Wald': 'Forest',
  'Panne am Rand': 'Breakdown on the shoulder', 'Band-Bus': 'Band bus', 'Tuner-Gruppe': 'Tuner crew', 'Tankstelle': 'Gas station', 'Werkstatt': 'Garage',
  'Werbetafel': 'Billboard', 'Tofu-Lieferwagen': 'Tofu delivery van', 'Sternschnuppe': 'Shooting star', 'Polarlicht': 'Aurora', 'Delfin': 'Dolphin',
  'Regen': 'Rain', 'Gewitter': 'Thunderstorm',
  'Hört zu …': 'Listening …', 'weich': 'soft', 'Treiber': 'driver', 'hell': 'bright', 'Organisch': 'Organic', 'Hochenergie': 'High energy',
  'Klassik': 'Classical', 'Orchester': 'orchestra',
  'Stille': 'Silence', 'Ruhe': 'Calm', 'Ruhe-Modus': 'Idle', 'Schwebt': 'Hovering',
  'frei': 'free', 'Standbild': 'still image', 'defekt': 'broken',
  'Synthwave': 'Synthwave',
  '🌿 Chill-Reise': '🌿 Chill journey', '🌀 Fraktal-Traum': '🌀 Fractal dream', '🌌 Tiefenflug': '🌌 Deep flight', '🏛 Klassisch': '🏛 Classic',
  'Chill-Reise': 'Chill journey', 'Fraktal-Traum': 'Fractal dream', 'Tiefenflug': 'Deep flight', 'Klassisch': 'Classic',
  'Tunnel & Fraktal, sanfte Pulse, lange Kapitel': 'Tunnel & fractal, gentle pulses, long chapters',
  'Nur Fraktal, sehr langsam, viel Nachglühen': 'Fractal only, very slow, lots of afterglow',
  'Tunnel, Fraktal, Höhle, Hyperraum': 'Tunnel, fractal, cave, hyperspace',
  'Wie die erste Version: nur Tunnel, organisch, keine Blüten': 'Like the first version: tunnel only, organic, no blooms',
  'Nur der Synthwave-Roadtrip: Strand, Wüste, Stadt, Brücke und seltene Ereignisse': 'Only the synthwave road trip: beach, desert, city, bridge and rare events',
  'Lebendig, alle Welten, kräftige Beats': 'Lively, all worlds, strong beats',
  'SERVERRAUM': 'SERVER ROOM', 'TANZFLÄCHE': 'DANCE FLOOR', 'KALEIDOSKOP': 'KALEIDOSCOPE',
  // ---------- notifications ----------
  'Tänzerwechsel': 'Dancer swap',
  '⏸ Angehalten – Leertaste: weiterfahren': '⏸ Stopped – Space: drive on', '▶ Weiter geht’s': '▶ Off we go',
  '🧊 Freeze! – Leertaste: weitertanzen': '🧊 Freeze! – Space: keep dancing', '💃 Weiter geht’s': '💃 Keep dancing',
  'Erst GIFs hinzufügen 🙂': 'Add some GIFs first 🙂',
  'Cover-Farben brauchen die Spotify-Verbindung – bis dahin bleiben die aktuellen Farben.': 'Cover colours need the Spotify connection – until then the current colours stay.',
  "Kein Audio erhalten – beim Teilen den Tab wählen und 'Tab-Audio teilen' aktivieren.": "No audio received – pick the tab when sharing and enable 'Share tab audio'.",
  'Audio-Verbindung getrennt – bitte „Reise starten“ erneut klicken.': 'Audio connection lost – please click “Start journey” again.',
  'Erst „Reise starten“, dann aufnehmen.': 'First “Start journey”, then record.',
  '⏺ Aufnahme läuft – M = hier fehlte eine Reaktion, X = falsche Reaktion, R = stoppen': '⏺ Recording – M = a reaction was missing here, X = wrong reaction, R = stop',
  '📍 Marker: hier fehlte eine Reaktion': '📍 Marker: a reaction was missing here', '📍 Marker: falsche Reaktion': '📍 Marker: wrong reaction',
  'Mindestens eine Welt muss aktiv bleiben.': 'At least one world has to stay active.',
  'Spotify-Login funktioniert in der Desktop-App oder wenn die Seite über': 'Spotify login works in the desktop app or when the page runs via',
  'läuft.': '.',
  'App auf developer.spotify.com anlegen (Web API), als Redirect-URI eintragen:': 'Create an app on developer.spotify.com (Web API) and enter this redirect URI:',
  'Bitte zuerst die Client-ID eintragen.': 'Please enter the client ID first.',
  'Spotify-Login geht nur in der Desktop-App oder über http://127.0.0.1:PORT.': 'Spotify login only works in the desktop app or via http://127.0.0.1:PORT.',
  'Login ungültig – bitte erneut verbinden.': 'Login invalid – please connect again.',
  'nicht verbunden': 'not connected',
  'Spotify verbinde …': 'Spotify connecting …', 'Spotify verbunden': 'Spotify connected',
  '🎉🐾 CHAOS! 🐾🎉': '🎉🐾 CHAOS! 🐾🎉',
};

// Texts with changing parts. Each entry: [regex on German text, function(match, tr) -> English]
const I18N_PATTERNS = [
  [/^Welt: (.+)$/, (m, t) => 'World: ' + t(m[1])],
  [/^Schiff: (.+)$/, (m, t) => 'Ship: ' + t(m[1])],
  [/^Stil: (.+)$/, (m, t) => 'Style: ' + t(m[1])],
  [/^Blüte: (.+)$/, (m, t) => 'Bloom: ' + t(m[1])],
  [/^Modus: (.+)$/, (m, t) => 'Mode: ' + t(m[1])],
  [/^Routen: (.+)$/, (m, t) => 'Routes: ' + t(m[1])],
  [/^(\d+) Fahrer$/, (m) => `${m[1]} skiers`],
  [/^Roadtrip: (.+)$/, (m, t) => 'Road trip: ' + t(m[1])],
  [/^Preset: (.+)$/, (m, t) => 'Preset: ' + t(m[1])],
  [/^Leistung: (.+)$/, (m, t) => 'Performance: ' + t(m[1])],
  [/^(Voll|Mittel|Light) \(Auto\)$/, (m, t) => t(m[1]) + ' (auto)'],
  [/^Läuft gerade: (.+?)( · .*)?$/, (m, t) => 'Running: ' + t(m[1]) + (m[2] || '')],
  [/^♥ gemerkt: gefällt \((.+)\)$/, (m, t) => '♥ noted: like (' + t(m[1]) + ')'],
  [/^✕ gemerkt: stört \((.+)\)$/, (m, t) => '✕ noted: dislike (' + t(m[1]) + ')'],
  [/^Geschmacks-Notizen: (\d+)$/, (m) => 'Taste notes: ' + m[1]],
  [/^(\d+) GIFs gespeichert\.?$/, (m) => m[1] + ' GIFs saved'],
  [/^(\d+) GIFs gespeichert – „↻ Neu einlesen“ holt neue aus dem Ordner$/, (m) => m[1] + ' GIFs saved – “↻ Rescan” fetches new ones from the folder'],
  [/^(\d+) GIFs im Ordner „(.*)“( \((\d+) neu\))?$/, (m) => `${m[1]} GIFs in folder “${m[2]}”` + (m[3] ? ` (${m[4]} new)` : '')],
  [/^(\d+) GIFs eingelesen( \((\d+) neu\))?$/, (m) => `${m[1]} GIFs loaded` + (m[2] ? ` (${m[3]} new)` : '')],
  [/^(\d+) GIFs? hinzugefügt$/, (m) => `${m[1]} GIF${m[1] === '1' ? '' : 's'} added`],
  [/^(\d+) Schläge · (\d+) BPM( · im Rahmen)?$/, (m) => `${m[1]} beats · ${m[2]} BPM` + (m[3] ? ' · framed' : '')],
  [/^(frei|Standbild|defekt)( · im Rahmen)?$/, (m, t) => t(m[1]) + (m[2] ? ' · framed' : '')],
  [/^(\d+) tanzen$/, (m) => m[1] + ' dancing'],
  [/^(\d+) Achsen$/, (m) => m[1] + ' axes'],
  [/^wartet auf Musik( \(Spotify pausiert\))?$/, (m) => 'waiting for music' + (m[1] ? ' (Spotify paused)' : '')],
  [/^Sync-Feintuning (.+) ms$/, (m) => `Sync fine-tune ${m[1]} ms`],
  [/^Spotify-Crossfade (.+) s$/, (m) => `Spotify crossfade ${m[1]} s`],
  [/^Standard: (.+) \(Doppelklick\)$/, (m) => `Default: ${m[1]} (double-click)`],
  [/^Eigenes Preset (\d+) geladen$/, (m) => `Custom preset ${m[1]} loaded`],
  [/^Aktuelle Einstellungen in Platz (\d+) gespeichert$/, (m) => `Current settings saved to slot ${m[1]}`],
  [/^Platz (\d+) überschrieben$/, (m) => `Slot ${m[1]} overwritten`],
  [/^(\d+) eigene Werbetafeln gespeichert$/, (m) => `${m[1]} custom billboards saved`],
  [/^Verbindung fehlgeschlagen: (.*) – Spotify-Tab wählen, 'Tab-Audio teilen' aktivieren \(Chrome\/Edge\)\.$/, (m) => `Connection failed: ${m[1]} – pick the Spotify tab and enable 'Share tab audio' (Chrome/Edge).`],
  [/^(Aufnahme-Limit erreicht – gespeichert\.|Audio getrennt – Aufnahme gespeichert\.|Aufnahme gespeichert\.) \((\d+) s, (\d+) Marker\)$/, (m) => ({
    'Aufnahme-Limit erreicht – gespeichert.': 'Recording limit reached – saved.', 'Audio getrennt – Aufnahme gespeichert.': 'Audio disconnected – recording saved.', 'Aufnahme gespeichert.': 'Recording saved.' })[m[1]] + ` (${m[2]} s, ${m[3]} markers)`],
  [/^Spotify hat abgelehnt: (.*)$/, (m) => 'Spotify refused: ' + m[1]],
  [/^Fehler: (.*)$/, (m) => 'Error: ' + m[1]],
  [/^(v[\d.]+) · Quelle: (.+)$/, (m) => `${m[1]} · source: ${m[2]}`],
  [/^(v[\d.]+) · keine Update-Quelle$/, (m) => `${m[1]} · no update source`],
  [/^Spotify Fehler: (.*)$/, (m) => 'Spotify error: ' + m[1]],
  [/^(.+?) \((.*)\)$/, (m, t) => { const a = t(m[1]); return a === m[1] ? null : `${a} (${m[2]})`; }],   // „Wüste (Ortsname)“
];

const I18N = {
  lang: (() => { try { return localStorage.getItem('kal.lang') || 'en'; } catch (e) { return 'en'; } })(),
  tr(s) {
    if (this.lang === 'de' || !s) return s;
    const m0 = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m0[2];
    if (!core || !/[A-Za-zÄÖÜäöüß]/.test(core)) return s;
    const out = this.trCore(core, 0);
    return out === core ? s : m0[1] + out + m0[3];
  },
  trCore(core, depth) {
    if (Object.prototype.hasOwnProperty.call(I18N_EN, core)) return I18N_EN[core];
    const t = (x) => this.trCore(x, depth + 1);
    for (const [re, fn] of I18N_PATTERNS) { const m = re.exec(core); if (m) { const r = fn(m, t); if (r !== null && r !== undefined) return r; } }
    if (depth < 3) for (const sep of [' • ', ' · ']) {                 // Statuszeile & Co.: Teile einzeln übersetzen
      if (core.includes(sep)) { const parts = core.split(sep), tp = parts.map(t); if (tp.some((x, i) => x !== parts[i])) return tp.join(sep); }
    }
    return core;
  },
  skip(node) {
    for (let el = node.nodeType === 1 ? node : node.parentElement; el; el = el.parentElement) {
      if (el.hasAttribute && el.hasAttribute('data-noi18n')) return el.getAttribute('data-noi18n') === 'exact' ? 'exact' : true;
      if (el.classList && (el.classList.contains('gif-name') || el.id === 'ver')) return true;
      const tg = el.tagName; if (tg === 'SCRIPT' || tg === 'STYLE' || tg === 'TEXTAREA') return true;
    }
    return false;
  },
  textNode(n) {
    const sk = this.skip(n);
    if (this.busy || sk === true) return;
    const cur = n.data;
    if (this.lang === 'de') { if (n.__orig !== undefined && n.__tr === cur) { this.set(n, n.__orig); n.__tr = undefined; } return; }
    if (n.__tr === cur) return;                                       // schon übersetzt
    const tr = sk === 'exact' ? (Object.prototype.hasOwnProperty.call(I18N_EN, cur.trim()) ? I18N_EN[cur.trim()] : cur) : this.tr(cur);   // Songtitel-Felder: nur feste Statustexte
    if (tr !== cur) { n.__orig = cur; n.__tr = tr; this.set(n, tr); }
  },
  set(n, v) { this.busy = true; n.data = v; this.busy = false; },
  attrs(el) {
    if (!el.getAttribute || this.skip(el)) return;
    for (const a of ['title', 'placeholder']) {
      const v = el.getAttribute(a); if (!v) continue;
      const key = '__o_' + a;
      if (this.lang === 'de') { if (el[key] !== undefined && el['__t_' + a] === v) { this.busy = true; el.setAttribute(a, el[key]); this.busy = false; el['__t_' + a] = undefined; } continue; }
      if (el['__t_' + a] === v) continue;
      const tr = this.tr(v); if (tr !== v) { el[key] = v; el['__t_' + a] = tr; this.busy = true; el.setAttribute(a, tr); this.busy = false; }
    }
  },
  walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { this.textNode(root); return; }
    if (root.nodeType !== 1) return;
    this.attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? this.textNode(n) : this.attrs(n);
  },
  apply() {
    this.walk(document.body);
    document.title = this.lang === 'de' ? 'Spotify Kaleidoskop – The Journey' : 'Kaleidoscope – The Journey';
    document.documentElement.lang = this.lang;
    document.querySelectorAll('#langToggle button').forEach(b => b.classList.toggle('active', b.dataset.v === this.lang));
  },
  setLang(l) {
    // Rückweg auf Deutsch: Originale wiederherstellen; dann neu übersetzen
    this.lang = l; try { localStorage.setItem('kal.lang', l); } catch (e) {}
    this.apply();
  },
  start() {
    new MutationObserver((list) => {
      if (this.busy || this.lang === 'de') return;
      for (const m of list) {
        if (m.type === 'characterData') this.textNode(m.target);
        else if (m.type === 'attributes') this.attrs(m.target);
        else for (const n of m.addedNodes) this.walk(n);
        if (m.type === 'childList' && m.target.nodeType === 1 && !m.addedNodes.length) continue;
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
    // Sprach-Umschalter oben in den Einstellungen
    const head = document.querySelector('#settings .ctrl-head') || document.querySelector('.ctrl-head');
    if (head && !document.getElementById('langToggle')) {
      const row = document.createElement('div'); row.className = 'lookahead-row'; row.setAttribute('data-noi18n', '');
      row.innerHTML = '<span>🌐 Language</span><div class="seg-toggle" id="langToggle"><button data-v="en">English</button><button data-v="de">Deutsch</button></div>';
      head.after(row);
      row.querySelectorAll('button').forEach(b => b.addEventListener('click', () => this.setLang(b.dataset.v)));
    }
    this.apply();
  },
};
// Spielernamen, Songtitel, GIF-Namen nie übersetzen
document.addEventListener('DOMContentLoaded', () => {
  for (const id of ['ownAds', 'cctvInfo']) { const e = document.getElementById(id); if (e) e.setAttribute('data-noi18n', ''); }
  for (const id of ['spTitle', 'spArtist']) { const e = document.getElementById(id); if (e) e.setAttribute('data-noi18n', 'exact'); }
  I18N.start();
});
