# Katana V1 · Gameplay-Abnahme

[Gameplay mit Spielton öffnen](katana-v1.mp4)

Der Zombie im gelben Mantel überlebt die ersten beiden Treffer. Beim ersten Schlag zuckt er zur Seite. Beim zweiten dreht sich sein Oberkörper und das Gewicht verlagert sich auf ein Bein. Der dritte Treffer trennt den Oberkörper ab.

| Zeit im Video | Ansicht |
| --- | --- |
| 0,00 bis 3,55 s | Reguläre Spielkamera in Echtzeit. Die Treffer liegen bei etwa 0,98, 1,44 und 1,94 Sekunden. |
| 3,55 bis 7,05 s | Erhöhte Kamera in Echtzeit. Beide Teile landen sichtbar auf dem Pflaster. |
| Ab 7,05 s | Seitliche Nahansicht mit halber Wiedergabegeschwindigkeit. Der tödliche Kontakt liegt bei etwa 9,85 Sekunden. |

Drei separate Solo-Partien auf dem lokalen Server mit der ersten regulären Welle. Chrome erhielt Tastatur- und Mauseingaben. In den letzten zwei Einstellungen änderte die Aufnahme nur die Kamera. Die Aufnahme verwendet den Web-Audio-Mix des Spiels. Bild und Ton der letzten Einstellung laufen langsamer. Die Kamera im Spiel bleibt unverändert.

## Umsetzung

Ausgangspunkt ist `integration/flutbruch-art-motion` bei `8df2785`. Der Server löst pro Schwung einmal die vorhandene Sektorprüfung aus. Reichweite, Zeitfenster und Schaden von 26, 28 und 49 bleiben erhalten. Richtung, Stufe und Reaktion kommen mit dem Treffer vom Server. Bereits der erste Schlag kann einen geschwächten Gegner teilen. Jede überlebte zweite oder dritte Stufe löst ein Taumeln aus.

Der Client setzt die Klingenpose beim bestätigten Kontakt auf den entsprechenden Animationsschlüssel. Die Lichtspur verbindet die animierte Spitze mit einem bestätigten Ziel. Bei mehreren Gegnern hat ein tödlicher Treffer Vorrang. Weitere Ziele erhalten ihre eigenen Trefferpartikel. Die Spielmechanik prüft weiterhin einen Schlagbereich. Die sichtbare Stahlklinge berührt daher nicht zwingend jedes Ziel in einer Gruppe.

Die sechs Outfits verwenden denselben Shader und je zwei wiederverwendbare Schnittmuster. Eine feste Diagonale durch Mantel und Ausrüstung erhält beidseitig eine geschlossene, dunkelrote Innenfläche. Kleine Beschläge bleiben an einem der Teile. Beide Teile übernehmen die letzte Skelettpose, drehen sich um eigene Schwerpunkte und folgen einer Fallkurve. Die jeweils tiefsten verformten Vertices bestimmen die Auflage. Nach 1,48 Sekunden räumt der Client die Instanzen auf. Die Teile sind rein visuell und kollidieren nicht miteinander.

Für Schwung und Kontakt bleiben die vorhandenen CC0-Aufnahmen aktiv. Für den tödlichen Treffer und die beiden zeitversetzten Landungen gibt es eigene Mischungen aus externen Aufnahmen. Das mitgelieferte Readme des Pakets von Vehicle bestätigt CC0. [Dateien, Quellen und Lizenzen](../ASSET_CREDITS.md)

## Prüfprotokoll

- `npm test` bestand mit 52 von 52 Tests. Geprüft wurden unter anderem die Trefferfenster, kein doppelter Schaden pro Gegner und Schwung, die Gegenrichtung des zweiten Schlags und zwei unterschiedliche Trefferarten im gleichen Schwung. Push und Pull erzeugten keine Schnittteile.
- Zwei Babylon-Testinstanzen spielten dieselbe Serverkombo mit 30 und 90 Bildern pro Sekunde ab. Beide erzeugten zwei getrennte Teile und räumten sie wieder auf.
- Vier Durchläufe mit je sechs Outfits im Babylon NullEngine prüften 48 Teil-Landungen auf ebenem Boden und auf einer Rampe. Nach einer Sekunde betrug der gemessene Bodenabstand jeweils weniger als einen Millimeter. Nach Ausblenden oder Reset blieben die Anzahlen von Meshes, Geometrien, Transformationsknoten, Skeletten und Materialien auf dem Stand des ersten Durchlaufs. Das ist eine Ressourcenprüfung über vier Durchläufe, kein Langzeitprofil des GPU- oder Heap-Speichers.
- `npm run test:online -- http://127.0.0.1:3001` bestand. Zwei Colyseus-Clients verglichen die vollständigen Katana-Ereignisse einschließlich Reaktionsart und prüften eindeutige Treffer pro Ziel und Schwung.
- `npm run test:browser -- http://127.0.0.1:3001` bestand beim zweiten unveränderten Lauf in Chrome. Der erste Lauf überschritt beim Sprung zum Laufweg das Zeitlimit. Im zweiten Lauf funktionierten Solo, dreistufige Kombo, Koop, Revanche und Verbindungsabbruch. Die zusätzliche Rampenprüfung folgte im abschließenden Testlauf.
- `npm run build` einschließlich TypeScript bestand. Vite meldete die Größenwarnung für das Spielpaket über 500 kB. Die exportierte MP4 ließ sich vollständig mit FFmpeg dekodieren.
