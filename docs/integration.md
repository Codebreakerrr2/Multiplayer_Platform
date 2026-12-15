# Flutbruch · Abnahme von Grafik und Bewegung

Geprüft am 15. Dezember 2026 auf `integration/flutbruch-art-motion`, ausgehend von Merge-Commit `564f3b3786fe44d89acf36dabb49f0f494391c23`. Die Arbeit gehört zu [PR #1](https://github.com/Codebreakerrr2/Multiplayer_Platform/pull/1).

## Korrekturen

- **Versetzte Figurenschatten.** Die Projektion las Skelettmatrizen vor der Auswertung des aktuellen Renderdurchlaufs. In einem Test änderte sich die Hüfte um 30 cm, der Schatten verwendete noch den Wert 0. Die Projektion läuft jetzt vor dem Zeichnen mit den Matrizen desselben Frames. Die Schuhsilhouetten der Gegner ziehen mit den Knöcheln mit. Die vorhandenen Weltmatrizen werden verwendet. Das spart eine erzwungene Neuberechnung pro Schattenwerfer. [Regressionstest](../test/castShadows.test.ts)
- **Fehlende Trefferreaktion bei frisch erschienenen Gegnern.** Ein Trefferereignis kann vor dem ersten sichtbaren Snapshot eines Gegners eintreffen. Der Client verwirft den Treffereintrag jetzt erst nach Verwendung oder nach einer halben Sekunde. Das betrifft die Darstellung. Gegner, Schaden und Tod bleiben Entscheidungen des Servers. [Regressionstest](../test/crewMotion.test.ts)
- **Instabile Sprungprüfung auf dem Software-Renderer.** Der Browser kann beim Warten auf einen einzelnen Animationsframe den oberen Teil des Sprungs verpassen. Der Test prüft Aufstieg, Höhe, Fall und Landung anhand der tatsächlich empfangenen Serverzustände. Beim Aufzeichnen registriert er auch MP3-Dateien, die Web Audio tatsächlich startet. [Bewegungstest](../test/motionSequence.ts)

Die beiden Regressionstests wurden mit der jeweiligen früheren Implementierung rot und mit der Korrektur grün ausgeführt. Szenengeometrie, Farbpaletten, Stoff-, Metall- und Bodenmaterialien, die sechs Zombie-Outfits, das Spieler-Rig und die Quaternius-Clips sind aus den Feature-Branches übernommen. `server/` und `shared/` sind zum Merge-Commit bytegleich.

## Gameplay und Sichtprüfung

[Browseraufnahme mit Spielton](integration/gameplay.mp4) · [Abendrot](integration/abendrot.jpg) · [Mondlicht](integration/mondlicht.jpg)

Der 20,5 Sekunden lange Clip verbindet zwei reguläre Solo-Runden. Bei 0:11 wechselt er auf Mondlicht. In Abendrot läuft die Figur aus dem Stand in den Ninja-Sprint, wechselt die Richtung, bremst, springt, landet und weicht seitlich aus. Die Kombo trifft laut Server 8, 8 und 7 Gegner. Acht Gegner fallen. In Mondlicht sieht man langsames Gehen, Angriffe der Gruppe, Tiefpunkt, Sog, Kollaps, Dimensionsschnitt und Stoß. Die zusätzliche Bewegungsprüfung in Mondlicht bestätigt 7, 7 und 7 Treffer. In beiden Durchläufen meldet der Server eine maximale Sprunghöhe von rund 1,72 m.

In den Browserbildern sind rostige Träger, dunkles Holz, nasser Stein, der karminrote Mantel, die unterschiedlichen Zombie-Outfits und die Figurenschatten und die lokalen Lichtimpulse sichtbar. Abendrot setzt wärmere Highlights. Mondlicht lässt denselben Hafen violett und kühler erscheinen. Kern und Schnitt bleiben gegenüber dem Untergrund erkennbar. Spielfigur und Gegner behalten beim Beschleunigen, Aufsetzen und Zurücktaumeln ihre Silhouetten. Die automatisierten Sohlen-, Klingenkontakt-, Angriffs- und Falltests ergänzen die Bildprüfung bei hohen Bildraten.

Die Livebilder stammen aus Chromium bei 960 × 540 Anzeigepixeln mit 768 × 432 Renderpixeln. Playwright steuerte mit Tastatur und Maus. Es gab keine eingespeisten Spielzustände. FFmpeg erhält die ungleichmäßigen Zeitabstände aus den Browser-Zeitstempeln. Der 30-fps-Export enthält wiederholte Frames.

## Tests

| Befehl | Ergebnis |
| --- | --- |
| `npm ci` | 119 Pakete installiert. npm meldet Hinweise zu den Installationsskripten von esbuild und msgpackr-extract. |
| `npm run build` | TypeScript und Vite erfolgreich. Das separat geladene 3D-Paket liegt bei rund 1,42 MB bzw. 374 kB gzip. |
| `npm test` | 46 Tests bestanden, einschließlich der beiden neuen Regressionen. |
| `npm run test:online` | Zwei SDK-Clients bestätigen dieselben Gegner, Fähigkeiten, Treffer, Todesfälle und Katana-Stufen. Neustart, Verbindungsabbruch und Wiedereinstieg funktionieren. |
| `npm run test:browser` | Solo und zwei getrennte Chromium-Prozesse auf demselben Server. Die Clients behalten im selben Raum A und B, bestätigen Kräfte und Abschuss und können gemeinsam neu starten. |
| `npm run test:motion` | Stand, Ninja-Sprint, Richtungswechsel, Stopp, Sprung, Landung, Dash und drei bestätigte Schläge in beiden Lichtstimmungen. |
| Audio | 36 Prüfsummen stimmen. Web Audio startete in den aufgenommenen Runden Schritte, Sprint, Sprung, Landung, Dash, alle drei Katana-Schnitte, Klingen- und Gegnertreffer, Sog, Stoß, Tiefpunkt, Kollaps und Dimensionsschnitt. |

Die Tonspur enthält die tatsächlich gemischte Ausgabe aus Web Audio. Die [Quellen und CC0-Nachweise](../ASSET_CREDITS.md) gelten auch für diese Fassung. Es wurden keine Audiodateien ergänzt. Für die Funktionsprüfung des Browsers wurde Chromium 156 mit Node 24.22.3 unter Linux verwendet.

## Leistung

Je zwölf Sekunden im laufenden Spiel mit `npm run bench:browser`, SwiftShader, 1280 × 720 Browserfenster und 768 × 432 Renderpixeln. Pro Lauf waren maximal acht Gegner aktiv. Die Endmessung lief ohne parallele Videoaufzeichnung.

| Build und Licht | Bilder/s | p95 Bildzeit | Max. Draw Calls | Max. sichtbare Dreiecke |
| --- | ---: | ---: | ---: | ---: |
| Merge-Commit · Abendrot | 9,5 | 133 ms | 33 | 110.201 |
| Merge-Commit · Mondlicht | 8,5 | 133 ms | 33 | 110.273 |
| Korrigierter Build · Abendrot | 8,8 | 133 ms | 33 | 109.975 |
| Korrigierter Build · Mondlicht | 9,4 | 150 ms | 35 | 114.501 |

Die Messungen zeigen schwankende Bildzeiten. Unterschiedliche Kampfsituationen verändern die Zahl der sichtbaren Partikel und Modelle. Der frühere Art-Branch lag auf dem Software-Renderer bei 9,4 bzw. 9,1 Bildern/s. Ein eindeutiger neuer Engpass durch die Integration ist aus diesen Läufen nicht ableitbar. Eine probeweise Beschleunigung der Reflexionsberechnung brachte keinen wiederholbaren Vorteil und blieb außerhalb des Builds.

Im Mondlicht lag der belegte JS-Heap nach Garbage Collection bei 27,8 MiB vor und 29,3 MiB nach der Fähigkeitssequenz. Während der Aufnahme zeigte die Stichprobe 33,2 MiB. Der Servertest `npm run bench` lief mit 18.000 gemessenen Ticks pro Modus und erreichte die Gegnergrenze von 16 bzw. 22. Das 95. Perzentil lag in beiden Fällen bei 0,124 ms gegenüber einem Tickbudget von 33,3 ms.

## Offene Prüfungen

Die CPU-Grafik liefert spürbar ungleichmäßige Bildzeiten. Ein Hardwaretest mit einer dedizierten GPU und ein Koop-Test über zwei unabhängige Internetanschlüsse stehen aus. Die Speicherstichprobe misst Chromiums JavaScript-Heap. Sie umfasst weder den Grafikspeicher noch einen Langzeittest über viele Runden.
