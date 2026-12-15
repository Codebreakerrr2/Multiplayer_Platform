# Bewegung und Animation · Flutbruch

Stand vom 15. Dezember 2026 auf `feature/flutbruch-motion`. Der Ausgangspunkt ist [feature/flutbruch bei 1536571](https://github.com/Codebreakerrr2/Multiplayer_Platform/commit/153657136241d11d3878785d90e3b33a06a3bf1a). Die separate Lichtstudie gehört nicht zu diesem Stand. Karte, Spielregeln, Server, Übertragungsformat, Bewegungssimulation und Vorhersage blieben unverändert.

## Was die Videos zeigen

- [Gameplay mit Ton, 10,30 Sekunden](bewegung/gameplay.mp4). Playwright steuerte eine reguläre Solo-Partie im Chromium-Browser mit Tastatur und Maus. Das Video enthält das Browserbild mit HUD, die Spielgeräusche und die tatsächlichen Wartezeiten. Der Client erhielt keine vorgegebenen Positionen, Gegner oder Treffer.
- [Seitenansicht, 9,97 Sekunden](bewegung/seite.mp4). Diese stumme Wiederholung zeigt die Fußarbeit mit derselben Figur und Spielwelt. Dazu hat Babylon.js die [150 gespeicherten Serverzustände und zugehörigen Ereignisse](bewegung/trace.json) erneut gezeichnet. Der Sitzungsname ist durch `solo` ersetzt. Zwischen den Zuständen interpoliert die Testkamera mit einem Bild pro Simulationsschritt. Die Kamera schwenkt beim Dash zur Seite der Gruppe. Es gibt keine lokale Eingabevorhersage und kein HUD in dieser Ansicht. Ereignisse liegen auf dem nächsten empfangenen Zustand. Der Bildausschnitt und der genaue Kontaktzeitpunkt können von der Liveansicht abweichen.

| Ungefähre Zeit im Gameplay | Beobachtung |
| --- | --- |
| 0–2,4 s | Stand, Beschleunigung, Sprint mit beiden Armen hinten bei 9,5 m/s |
| 2,4–4,5 s | Wechsel von W auf S + D, Auslaufen mit S, vollständiger Stopp |
| 4,9–5,9 s | Sprung aus dem Stand bis 1,72 m, Strecken der Beine und Abfedern |
| 6,1–6,7 s | A + C, seitliches Ausweichen um 5,15 m |
| 7,2–7,8 s | Der vorhandene Sog bringt die Gruppe vor die Klinge |
| 8,1–10,3 s | Dreierkombo, Taumeln, Rückstoß und Stürze. Der Server bestätigt 8, 8 und 7 Katana-Treffer sowie acht besiegte Gegner. Die vier Treffer durch den Sog zählen separat. |

Die Liveaufnahme enthält 233 vom Browser gelieferte Bilder bei 960 × 540. Der Software-Renderer liefert ungleichmäßige Bildzeiten mit bis zu 217 ms Abstand. FFmpeg erhält die Dauer jedes Bildes über Zeitstempel und wiederholt bei Bedarf Bilder für den 30-fps-Export. Die zweite Ansicht hat 299 einzeln gerenderte Bilder bei 1280 × 720 und 30 fps. Ihre Bildrate ist kein Leistungswert des Spiels.

## Vom Eingabesignal zur Pose

Im Ausgangsstand steuerten berechnete Gangzyklen die Gliedmaßen. Ein eigener Zeitgeber bestimmte die Schrittgeräusche. Bei Geländewechseln, abrupten Stopps und Tempowechseln konnten Schuh, Oberfläche und Geräusch auseinanderlaufen.

1. **Eingabe.** V + WASD nutzt die vorhandenen analogen Achsen mit 32 Prozent Ausschlag. Diagonalen sind normalisiert, Shift hat Vorrang. Der Ninja-Sprint entsteht bei gehaltenem Sprint in Laufrichtung mit zunehmender Körperneigung und nach hinten geführten Armen. Die Höchstgeschwindigkeit bleibt 9,5 m/s.
2. **Laufen.** [Das Mischsystem](../client/motionClips.ts) liest benachbarte Schlüsselbilder und mischt die Schulterrotationen entlang des kurzen Quaternionenbogens. [Der Gangzyklus](../client/heroMotion.ts) folgt der zurückgelegten Strecke. Gehen, Laufen und Sprint teilen sich die Stützphase. Bei der Wende drehen Hüfte und Schultern mit begrenzter Geschwindigkeit. Beim Bremsen sinkt der Schwerpunkt.
3. **Bodenkontakt.** Der Fuß merkt sich beim Aufsetzen Ort und Richtung in Weltkoordinaten. Hüfte, Knie und Knöchel werden über eine analytische Zweigelenkkette an den Boden angepasst. Die Hüfthöhe berücksichtigt beide Beine. Bei großen Korrekturen oder einer scharfen Drehung darf der Fuß lösen und neu aufsetzen. [Schrittgeräusche](foley.md) und Spritzer folgen dem Kontakt. Sechs zusätzliche Stiefel- und Metallmischungen unterscheiden den Stahlsteg und die Rampen vom restlichen Terminal.
4. **Sprung und Dash.** Höhe über dem lokalen Boden und Vertikalgeschwindigkeit steuern Aufstieg, Flug und Landung. Beim Abfangen bleiben die Füße nahe der letzten Flugpose. Während des Dash wechseln Stützbreite, Neigung und Armhaltung. Die Bewegungsdistanz stammt aus der Spielsimulation.
5. **Angriff.** [Jeder der drei Schnitte](../client/heroBlade.ts) besitzt sechs Schlüsselposen. Kubische Kurven verbinden Ausholen, Kontakt, Durchziehen und Erholung. Der Kontakt liegt auf dem zugehörigen Trefferzeitpunkt der gemeinsamen Spielregeln. Der nächste Schlag übernimmt die aktuelle Pose. Die Beine können weiterlaufen. Die Klinge folgt der Hand und die kurz aufleuchtenden Treffer bleiben sichtbar.
6. **Gegner.** [Eigene Animationsfolgen](../client/crewMotion.ts) trennen den schleppenden Gang der Treiber und den Vorstoß der Läufer. Treffer richten Oberkörper und Kopf nach dem Impuls aus. Der Server bestimmt den Rückstoß. Nach dem Tod bleibt das Modell für die 0,88 Sekunden lange Fallbewegung sichtbar und hat keinen Einfluss auf Kollisionen. Die Sprungvorbereitung des Läufers nutzt die Distanz zum nächsten Spieler als Anhaltspunkt, bis der Server den Sprung bestätigt.

## CC0-Animationen und Übertragung

Geprüft wurden [Quaternius’ Paketbeschreibung](https://quaternius.com/packs/universalanimationlibrary.html), [die Veröffentlichung bei itch.io](https://quaternius.itch.io/universal-animation-library), die [verwendete glTF-Kopie der Standard-Ausgabe](https://github.com/J-Ponzo/gltf-universal-animation-library/tree/e24c23cf2a1323488a3faa226ea7ea21f644b73e) und deren [beigefügter Lizenztext](licenses/quaternius-cc0.txt). Quaternius veröffentlicht die **Universal Animation Library** unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.de). Die verwendete kostenlose Standard-Ausgabe erlaubt Bearbeitung, kommerzielle Nutzung und Weitergabe. Es wurden weder kostenpflichtige Zusatzclips noch ein fremdes Charaktermodell eingebunden.

[Der Importer](../tools/retarget.py) nimmt `A_TPose` als Referenz für Achsen und Proportionen. Er berechnet die vollständige Gelenkhierarchie, spiegelt die seitliche Achse und rekonstruiert die Gelenkbasis des [24-Knochen-Rigs der Spielfigur](../client/hero.ts). Drei Wirbelsäulensegmente werden in einen Rumpfkanal zusammengeführt. Schulter und Ellenbogen folgen der Beugeebene, die Unterarmrichtung wird vor dem Runden numerisch überprüft. Die Beinlängen der Spielfigur bestimmen die endgültigen Gelenkwinkel. Die Laufzeitdaten enthalten 268 Schlüsselbilder mit je 31 Werten. Berücksichtigt werden 24 Abtastungen pro Sekunde des Originals.

| Laufzeitspur | Quelldaten |
| --- | --- |
| Stand und Gehen | `Idle_Loop`, `Walk_Loop` |
| Laufen und Sprint | `Jog_Fwd_Loop`, `Sprint_Loop` |
| Absprung, Flug und Landung | `Jump_Start`, `Jump_Loop`, `Jump_Land` |
| Spielertreffer | `Hit_Chest` |

Die SHA-256-Prüfsummen für glTF und Binärpuffer sind im Importer fest hinterlegt. Der Import ist nur bei einer Änderung der Animationsdaten erforderlich. Er wurde mit Python 3.12.14, NumPy 2.3.5 und SciPy 1.17.0 wiederholt. `cmp` bestätigte ein bytegleiches Ergebnis für [locomotion.json](../client/locomotion.json) mit SHA-256 `c44f7b7acd29b78197e11a71458784f5e6d2ca1188fae88f6242a572a2318b50`.

```sh
d=$(mktemp -d)
base=https://raw.githubusercontent.com/J-Ponzo/gltf-universal-animation-library/e24c23cf2a1323488a3faa226ea7ea21f644b73e/glTF
name=AnimationLibrary_Godot_Standard
for ext in gltf bin; do curl -fsSL "$base/$name.$ext" -o "$d/$name.$ext"; done
python3 tools/retarget.py "$d/$name.gltf" | cmp - client/locomotion.json
sha256sum --check docs/licenses/foley.sha256
```

[Alle Quellen und Bearbeitungen](../ASSET_CREDITS.md) · [Prüfung der 36 Geräusche für Bewegung und Kampf](foley.md)

## Prüfung des Builds

| Prüfung | Ergebnis |
| --- | --- |
| `npm run build` | TypeScript und Vite bestanden. Vite weist auf den separat geladenen 3D-Block mit rund 1,39 MB vor gzip hin. |
| `npm test` | 44 von 44 Tests bestanden. Darunter sind drei Klingentests, sechs Tests für Gegner und zwei Tests an der animierten Spielfigur. |
| [Fußkontakt](../test/heroMotion.test.ts) | Ein tatsächlich verformter Sohlenpunkt pro Fuß wurde bei 1,5, 5,4 und 9,5 m/s auf beiden Rampen und dem Laufweg geprüft. Bei 30, 60 und 120 Hz betrug die maximale Verschiebung zwischen zwei Messungen in der Stützphase 0,0020 mm. |
| Landung beim Loslassen nach Sprintabsprung | Bei 120 Hz sank der horizontale Versatz des auffälligeren Fußes relativ zur Figur im Landeframe von 22,3 auf 3,5 cm. Der Test begrenzt das Tempo beim Aufsetzen und prüft beide Sohlen auf Bodenkontakt. |
| `npm run test:online` | Zwei SDK-Clients im selben Raum. Sprint, Sprung, Dash, Fähigkeiten, identische Treffer und Todesfälle, drei Schnitte, Neustart, Abbruch und Wiederbeitritt bestanden. |
| `npm run test:browser` | Solo sowie Koop in zwei Chromium-Prozessen bestanden. Enthalten sind Stegsprung, Kombo, Einladung, gemeinsamer Abschuss, Revanche und Partnerverlust. Im Solo-Kampf bei 900 × 540 wurden in den ersten acht Sekunden durchschnittlich 14,6 Animationsframes pro Sekunde gemessen. |
| `npm run test:motion` | Alle Eingaben und Treffer der Videoabnahme bestanden. Separat im Browser gemessen wurden 1,728 m/s beim geraden und diagonalen Gehen, 9,5 m/s beim Angriff aus dem Ninja-Sprint und 0 m/s nach dem Bremsen. |
| Medien | Beide MP4s vollständig dekodiert. Das Livevideo hat eine AAC-Tonspur. Alle 36 SHA-256-Prüfsummen für Bewegung und Kampf stimmen. |

Die Tests liefen auf einem Rechner. Latenz zwischen getrennten Internetanschlüssen, eine dedizierte GPU und das subjektive Spielgefühl wurden nicht geprüft. Die Sohlenwerte beziehen sich auf die gemessenen Stützintervalle. Bei scharfen Wenden, an Kanten oder nach Netzwerkkorrekturen kann der Fuß neu ansetzen.

## Aufnahme wiederholen

Nach `npm ci`, `npm run build` und `npm start` in einem weiteren Terminal ausführen. Für eine andere Chrome-Installation den Pfad anpassen. Ohne `CAPTURE_DIR` prüft `test:motion` nur den Ablauf.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
export CAPTURE_DIR=$(mktemp -d)
npm run test:motion
(
  cd "$CAPTURE_DIR" || exit 1
  ffmpeg -f concat -safe 0 -i frames.txt -itsoffset "$(cat offset.txt)" -i audio.webm \
    -map 0:v:0 -map 1:a:0 -vf fps=30 -c:v libx264 -crf 16 -pix_fmt yuv420p \
    -c:a aac -b:a 160k -movflags +faststart -shortest gameplay.mp4
)
```

Für die zweite Ansicht den Entwicklungsserver mit `PORT=3100 npm run dev` in einem weiteren Terminal starten. Mit demselben `CAPTURE_DIR` die neue Aufnahme wiedergeben. Für die dokumentierte Runde stattdessen vorher `cp docs/bewegung/trace.json "$CAPTURE_DIR/trace.json"` in einem leeren Aufnahmeordner ausführen.

```sh
npm run test:angle
ffmpeg -framerate 30 -i "$CAPTURE_DIR/side/%04d.jpg" -c:v libx264 \
  -crf 17 -pix_fmt yuv420p -movflags +faststart "$CAPTURE_DIR/seite.mp4"
```
