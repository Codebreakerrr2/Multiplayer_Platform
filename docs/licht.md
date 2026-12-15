# Flutbruch · Licht am Fährterminal

Stand 15. Dezember 2026 auf `feature/flutbruch-art`. Beide Varianten verwenden dieselben Figuren, dieselbe Kamera und dieselbe begehbare Arena. Die Lichtwahl liegt im Browser. Bei einem direkten Aufruf hat `?look=a` oder `?look=b` Vorrang vor der im Menü gespeicherten Wahl. Der Einladungslink lässt diesen Parameter weg.

## Vergleich im Spiel

Bei laufendem Server [den Bildvergleich öffnen](http://localhost:3000/licht/index.html). Die Trennlinie lässt sich mit der Maus oder mit den Pfeiltasten verschieben. Die Schaltflächen A und B zeigen jeweils das ganze Bild.

| Blick | A · Abendrot | B · Mondlicht |
| --- | --- | --- |
| [Vorplatz A](../public/licht/abendrot.jpg) · [B](../public/licht/mondlicht.jpg) | Das Gegenlicht betont die Kanten der Bohlen. Zwischen dem rostigen Unterbau und dem grauen Beton ist der Übergang gut sichtbar. | Die nassen Flächen wirken kälter. Vor der dunklen Fläche fällt der karminrote Schal auf. Holz und Metall liegen im Schatten farblich näher zusammen. |
| [Himmelsmeer A](../public/licht/abendrot-himmel.jpg) · [B](../public/licht/mondlicht-himmel.jpg) | Über dem Wrack ist die Unterseite der Wellen fast anthrazit. Am Horizont hebt sich der rostige Brückenträger vom Dunst ab. | Die violetten Wellen senken sich optisch über das Wrack. Die wenigen Lampen an der Fährhalle ziehen den Blick stärker an. |
| [Tiefpunkt A](../public/licht/abendrot-tiefpunkt.jpg) · [B](../public/licht/mondlicht-tiefpunkt.jpg) | Der schwarze Kern und die cyanfarbenen Lichtspuren heben sich deutlich vom warmen Kai ab. Die Spiegelung markiert den Bereich des Sogs. | Der Kern bleibt erkennbar. Die violetten Bahnen gehen am hellen Horizont leichter im Hintergrund auf. |

**Empfehlung für die erste Partie ist Abendrot.** Holz, Rost und Beton bleiben deutlicher unterscheidbar, und der Sog fällt sofort auf. Mondlicht eignet sich besonders für den Blick über die Brücke zum umgekehrten Meer.

Die sechs JPEGs sind direkt aufgezeichnete Bilder aus Chromium mit Spielanzeige, 1280 × 720 Pixeln und der Einstellung „Hoch“. Playwright hat normale Solo-Runden gestartet, für die zweite Perspektive die Maus bewegt und für die dritte Szene Q gedrückt. Die Kamera steht bei jedem Bildpaar am selben Ort. Regen, Gegner, Bewegungsphasen und Timer unterscheiden sich zwischen den Runden. Es gab keine nachträgliche Farbkorrektur, keine angehaltene Simulation und keine Sonderbefehle an den Server.

## Umsetzung und Grenzen

- [Hafenbeleuchtung](../client/harborLight.ts) und [Boden](../client/terminalSurface.ts) kombinieren einen vorgezeichneten Belag mit animierten Regentropfen und vereinfachten Spiegelungen. Der Boden reagiert auf fünf Lampen, zwei aktive Tiefpunkte und den jeweils stärksten kurzen Lichtimpuls. Das Licht von Stoß, Sog und Raumriss klingt innerhalb von 300 ms ab.
- Die [Figurenschatten](../client/castShadows.ts) folgen den Gelenken und werden auf Stege, Rampen und Boden projiziert. Sie bilden Silhouetten angenähert ab. Gebäude werfen vorgezeichnete Schatten. Kleine Trümmer und beschädigte Kanten ändern die Kollisionen nicht.
- Die [Spielfigur](../client/hero.ts) trägt Karminrot, der Partner Salbeigrün. Für [Treiber und Läufer](../client/actors.ts) gibt es vier bzw. zwei Erscheinungsbilder. Die Gegner-ID legt das Outfit auf beiden Clients fest.
- Die Dateien in `server/` und `shared/` sowie Bewegung, Eingaben, Kamera und Kampfregeln blieben unverändert.

## Prüfungen

Node 24.22.3 und Chromium 156 unter Linux. Für die Browserprüfungen lief der Produktionsbuild auf Port 3000.

```sh
npm test
npm run build
# In einem zweiten Terminal nach npm start
export CHROMIUM_PATH=/usr/bin/chromium
npm run test:online
npm run test:browser
npm run bench:browser -- 'http://127.0.0.1:3000/?look=a'
npm run bench:browser -- 'http://127.0.0.1:3000/?look=b'
```

- Alle 33 Tests und der TypeScript-Build bestanden. Vite weist auf die Größe des separat geladenen 3D-Pakets hin, etwa 1,37 MB bzw. 356 kB gzip.
- Zwei Chromium-Prozesse liefen gemeinsam mit **A und B im selben Raum**. Der Test bestätigte die gespeicherte Wahl beim Wiedereinstieg, Tiefpunkt, Raumriss, einen gemeinsamen Abschuss, dieselbe Niederlage, Revanche und Partnerverlust. Ein erster Durchlauf wartete auf einen bereits verschwundenen Knopf „Weiterspielen“. Nach Abgleich mit der tatsächlichen Mausbindung vor dem Klick bestand der vollständige Test. Es gab keine gemeldeten WebGL- oder Shaderfehler.
- Zwei lokale SDK-Clients bestätigten dieselben Gegner im Sog, Tod, Kollaps, Neustart, die drei Katana-Stufen, Verbindungsabbruch und erneuten Beitritt.
- Das entpackte lokale Startpaket wurde mit Node auf Port 3114 geprüft. Der Server lieferte Startseite, Zustandsprüfung und Vergleich. In Chromium funktionierten sechs Originalbilder, Szenenwechsel, Schieberegler, gespeicherte Lichtwahl sowie Solo mit Tiefpunkt. Die Startdateien für Windows und macOS wurden unter Linux nicht ausgeführt.

**Leistung auf der CPU.** Im 1280 × 720 großen Browserfenster wählte die Automatik 768 × 432 Renderpixel. Einzelmessungen über rund zwölf Sekunden mit SwiftShader ergaben 9,4 Bilder/s für A und 9,1 für B. In beiden Läufen lag das 95. Perzentil der Bildzeiten bei rund 133 ms. Der frühere lokale Build erreichte in einem Vergleichslauf 16,9 Bilder/s. Die neue Darstellung ist auf dieser Maschine spürbar langsamer. Schnelle Aktionen sind so schwer zu beurteilen. Messungen mit einer dedizierten GPU und Tests an zwei physischen Rechnern stehen aus.
