# Testbericht · Flutbruch 0.3

Stand 15. Dezember 2026. Branch `feature/flutbruch` ab [9b68fcb](https://github.com/Codebreakerrr2/Multiplayer_Platform/commit/9b68fcbaa8e4c3d9a78830a48a903110da95222a) auf `rework/anime-survival`. Alle Läufe fanden auf einer Linux-Cloud-Maschine mit Node 24.22.3 und Chromium 156.0.8078.79 statt. WebGL 2 lief über SwiftShader auf der CPU.

## Aufgezeichnete Abnahme

[12 Sekunden im Browser mit Spielton](flutbruch/abnahme.mp4) · [Steg](flutbruch/sprung.jpg) · [Katana](flutbruch/katana.jpg) · [Raumriss](flutbruch/raumriss.jpg) · [Halle](flutbruch/halle.jpg) · [Kai](flutbruch/kai.jpg)

[Der Test](../test/sequence.ts) steuert den Produktionsclient per Maus und Tastatur. Er liest Serverbestätigungen über `?stats=1`. Es gibt keine Sonderbefehle an den Server, keine veränderten Gegner und keine angehaltene Spielzeit. Die Tabelle bezieht sich auf den im Video gezeigten Versuch.

| Schritt | Beobachtung |
| --- | --- |
| Sprint, Absprung, Landung | Vom Vorplatz bei X 8 und Z −4 auf den 1,35 m hohen Steg gesprungen. Der Server meldete Bodenkontakt bei Z −10,22. |
| Annäherung und drei Klicks | Zurück auf dem Platz lag der nächste Gegner 2,5 m entfernt. Die Kombo erreichte Stufe 3 und erzielte insgesamt 16 Kontakte mit der Gruppe. |
| Ausweichen | Ein Läufer holte in 4 m Entfernung aus. Der bestätigte Rückwärts-Dash brachte die Figur von X −0,55 auf 4,78. Sie behielt während des Angriffs alle 100 Lebenspunkte. Beim erneuten Zulaufen verlor sie anschließend 25. |
| Sog und Dimensionsschnitt | Vier bestätigte Sogtreffer, vier bestätigte Treffer mit Raumriss. |
| Weiterlaufen | Direkt nach der Bestätigung wurde W gedrückt. Die nächste geprüfte Position lag 0,54 m weiter vorn. Ein separater Simulationstest prüft Bewegung im ersten Schritt nach dem Treffer. |

Die Aufnahme stammt aus dem Chromium-Screencast mit Zeitmarken und der Web-Audio-Ausgabe derselben Seite. Die Ladephase ist gekürzt. H.264 mit 30 Ausgabebildern pro Sekunde enthält wiederholte Bilder. Aufnahme und Ton können durch die Softwaregrafik leicht versetzt sein. Der MP4-Export wurde vollständig dekodiert. Die Screenshots stammen aus mehreren Spieldurchläufen.

Bei den Probeläufen verfehlte der Sog einmal die Gruppe am Rand des Sichtfelds. Bei spätem Loslassen lief die Figur über den Steg hinaus. Ein weiterer Dash kam nach dem Treffer an. Der Test lässt die Sprintbewegung früher auslaufen und liest die Angriffsankündigung vor dem Dash in einer einzigen Browserabfrage. Zwei Wiederholungen ohne Aufnahme bestanden mit 18 bzw. 17 Katana-Kontakten und vier bzw. drei Gegnern in Sog und Raumriss. Unter hoher Last bleibt dieser Echtzeittest timingabhängig.

## Technische Prüfungen

| Bereich | Ergebnis |
| --- | --- |
| Bewegung und Animation | Derselbe 30-Hz-Schritt läuft auf Server und Client. Die Vorhersage spielt unbestätigte Eingaben nach. Getestet wurden Beschleunigung, Bremsen, Richtungswechsel, Luftsteuerung, drei Schritte Absprungtoleranz, fünf Schritte Eingabepuffer, Kanten, Dash und Partnerinterpolation. Die Skelettanimation fixiert den Standfuß und berechnet die Knieposition aus Hüfte und Fußziel. |
| Katana | Treffer nach 3, 4 und 6 Schritten ab Beginn des jeweiligen Schlags, bei schneller Folge also nach 3, 14 und 27 Schritten ab dem ersten Klick. Der Server prüft pro Schlag einmal die aktuelle Position, Blickrichtung beim Ausholen, Höhe, Reichweite und freie Sicht. Tests decken mehrere Ziele, Abbruch, zwei gepufferte Folgeeingaben, gehaltenes F und die Aufladezeit von E ab. |
| Level | 140.800 Stichproben im 10-cm-Raster vergleichen die tatsächliche Babylon-Bodengeometrie mit den Serverhöhen und den fünf Aussparungen. Die Verfolgung über beide Seiten des Stegs ist getestet. Die Sichtprüfung umfasste auch die Halle, die überflutete Spur und die Kamerafahrt an den Wänden. |
| Koop | Zwei getrennte SDK-Clients erhielten bei gleichen Simulationsschritten identische Zustände und Trefferfolgen, auch beim Sprung, beim Tod eines Gegners und bei allen drei Katanaschlägen. Der Lauf bestand direkt sowie über einen lokalen HTTPS/WSS-Proxy mit 120 ms zusätzlicher Verzögerung je Richtung. |
| Browser | Zwei Chromium-Prozesse mit getrennten Profilen bestanden Solo, Sprung, Kombo, Kräfte, Niederlage, Raumcode, Einladungslink, gemeinsames Ergebnis, Revanche und Partnerverlust. Ein zweiter SDK-Client konnte nach einem Abbruch mit demselben Code wieder beitreten. |
| Volle Minute | Ein SDK-Client mit automatischer Zielwahl siegte mit 86 Leben, 69 besiegten Gegnern und sechs Katana-Treffern. Er sendete reguläre Eingaben. Seine sofortige Zielwahl begünstigt ihn gegenüber Menschen. |
| Ton | Chromium dekodierte alle 42 lokalen MP3-Dateien. Die isolierte Prüfung umfasste Entfernung, Stereoposition, Stummschaltung, Stimmenlimit und beide Umgebungsschleifen. [Quellen und Lizenzen](../ASSET_CREDITS.md). |

## Reproduzieren

`npm ci --include=dev`, `npm run build` einschließlich TypeScript und alle 33 Tests bestanden auch in einem frischen Verzeichnis. Vite warnt vor dem nachgeladenen 3D-Paket mit 1,34 MB und rund 343 kB gzip. Die Produktionsinstanz lieferte auf Port 3000 das gebaute HTML und unter `/__healthcheck` den Status `OK`.

Für die Integrationstests den [Spielserver starten](../README.md#lokal-starten). Standardadresse ist `http://127.0.0.1:3000`. Bei Chrome kann die Umgebungsvariable für den Chromium-Pfad entfallen.

```sh
npm test
npm run bench
npm run test:online
npm run test:survival
export CHROMIUM_PATH=/usr/bin/chromium
npm run test:browser
npm run test:sequence
npm run bench:browser
```

Optional erzeugt `CAPTURE_DIR=/tmp/flutbruch npm run test:sequence` Einzelbilder, eine FFmpeg-Schnittliste, den Seitenklang und dessen Startversatz. Ein neues Verzeichnis pro Versuch verwenden. Beispiel für den vollständigen Export ab dem Menü mit FFmpeg.

```sh
cd /tmp/flutbruch
ffmpeg -f concat -safe 0 -i frames.txt -itsoffset "$(cat offset.txt)" -i audio.webm \
  -vf fps=30 -c:v libx264 -pix_fmt yuv420p -crf 21 -c:a aac -b:a 160k \
  -shortest -movflags +faststart abnahme.mp4
```

## Leistung und Spielgefühl

Pro Modus wurden nach einer Aufwärmrunde 18.000 Aufrufe von `Simulation.step()` ohne Netzwerk und Serialisierung gemessen. Nur für diesen Lasttest wurden die Leben vor jedem Schritt aufgefüllt.

| Modus | Höchstzahl Gegner | Median | 95. Perzentil | 99. Perzentil |
| --- | ---: | ---: | ---: | ---: |
| Solo | 16 | 0,040 ms | 0,118 ms | 0,276 ms |
| Koop | 22 | 0,055 ms | 0,198 ms | 0,570 ms |

Die Simulation blieb im 99. Perzentil weit unter den verfügbaren 33,33 ms. Im Browser lagen über 12,08 Sekunden bei 1.280 × 720 Fenstergröße und automatisch gewählten 768 × 432 Renderpixeln **15,15 Bilder/s** an. Das 95. Perzentil der Bildzeiten lag bei 116,7 ms. Spitzenwerte waren 30 Zeichenaufrufe, 99.020 Dreiecke und acht aktive Gegner im Messlauf. Der Test deckt keine volle Koop-Gruppe mit 22 Gegnern auf echter Grafikhardware ab.

**Kritische Einschätzung aus Aufnahme und Messwerten.** Der Sprung verändert tatsächlich die Route. Die Landung geht ohne erzwungenen Stillstand in den Rückweg über. In der Aufnahme sind die drei Trefferimpulse, das Zurückweichen und die lange violette Schnittlinie unterscheidbar. Bei dicht gedrängten Gegnern verdecken die Trefferblitze zeitweise die Klinge. Auf dem Software-Renderer kann eine einzige Bildzeit das gesamte Ausholen des ersten Schlags beanspruchen. Das erschwert gezieltes Ausweichen.

Für die nächste Abstimmung sind kurze Richtungswechsel auf Rampen, die Sicht auf die Klinge in großen Gruppen und der Abstand zwischen lokalem Ausholen und bestätigtem Treffer besonders interessant. Die Lichtspur folgt einer angenäherten Bahn. Beim Lösen des Standfußes kann es noch zu kurzem Gleiten kommen. Fracht und Mauerreste verwenden vereinfachte Sperrflächen, kleine Trümmer bleiben Dekoration. Menschliche Spiel- und Hörtests, eine Messung auf einer Gaming-GPU sowie zwei physische Rechner über unabhängige Internetanschlüsse stehen aus.
