# Black Hole V3 · Gravitational Ascension

Basis ist der Aschenhof auf `integration/flutbruch-art-motion` bei `8df2785`. Der Feature-Branch ändert die Fähigkeit auf **Q**. Karte, Katana und übrige Fähigkeiten bleiben erhalten.

## Aufnahme

[18 Sekunden Gameplay mit Spielton](ascension/gameplay.mp4) aus drei lokalen Koop-Partien. Chrome steuert die Spielfigur, der zweite Client tritt über das Colyseus-SDK bei. Alle Gegner stammen aus der regulären ersten Welle.

| Ab | Ansicht |
| --- | --- |
| 0 s | Normale Spielkamera, acht Gegner, Aufstieg und Kollaps |
| 6 s | Separate Partie mit seitlicher Aufnahmekamera. Die Kamera fährt von der Hand zur Totalen. |
| 12 s | Zwei versetzt ausgelöste Singularitäten in einem Raum |

Für die Seitenansicht wurde nur die Kamera während der Aufnahme überschrieben. Das Video kombiniert die drei Aufnahmen in Echtzeit. Keine nachträglich hinzugefügten Spieleffekte oder Tonspuren.

![Links ohne und rechts mit Raumkrümmung](ascension/lens.png)

Beide Ausschnitte stammen aus demselben Spielzustand. Links ist ausschließlich die Verschiebung der Bildkoordinaten abgeschaltet. Rechts sieht man die gebogene Fuge unterhalb der Fackeln und die Krümmung des Himmels an den Zinnen.

## Ablauf

- Die linke Hand hebt sich 21 Server-Ticks lang. Der Client liest Gelenk 5 nach der Pose aus. Über fünf Ticks geht die Darstellung zum autoritativen Kern über. Der Server erhält nur die regulären Eingaben und prüft Zielrichtung, Energie, Abklingzeit und Hindernisse.
- Die Kamera bleibt frei steuerbar. Der Kern fliegt zunächst 0,5 Sekunden auf Handhöhe, steigt in zwei Sekunden auf 14 m und hält dort 0,5 Sekunden. Bis zum Kollaps zieht er alle freien Gegner mit freier Sicht zum Kern aus bis zu 10 m Abstand zur bisherigen Flugbahn an. Die Höhe des Kerns spielt für die Aufnahme keine Rolle. Jeder Gegner kann nur einem Kern gehören.
- Eine gedämpfte Feder mit Geschwindigkeitsvorsteuerung folgt einer individuellen Umlaufbahn. Nach dem Kollaps treffen 76 Schaden und ein radialer Impuls die erfassten Gegner. Überlebende fallen unter Schwerkraft bis zum Bodenkontakt. Bei tödlichen Treffern endet die Serverfigur sofort und der Client animiert den Fall zu Ende.
- Kugel, geneigte Plasmascheibe, Partikel und expandierende Druckfront liegen im 3D-Raum. Ein gemeinsamer Postprozess für bis zu zwei Kerne liest Farbe und Tiefe des Kamerabilds. Er schützt Vordergrund und Bildränder und wird außerhalb der Fähigkeit abgehängt. Die HTML-Oberfläche bleibt unverändert. [Audioquellen und Phasen](../ASSET_CREDITS.md).

## Prüfungen

Produktionsbuild und Typprüfung erfolgreich. Vite weist auf die Größe des Spielbundles hin. 51 Tests bestanden, einschließlich später Erfassung, stetiger Höhe, Landung, Wandabschirmung und doppelter Aktivierung. Der Online-Test vergleicht beide Clients auch am 14-m-Scheitelpunkt.

Lokaler Produktionsbuild, Chrome mit WebGL 2, GeForce GTX 660, 1280 × 720, jeweils 4,5 Sekunden ohne Videoaufnahme. Der Test vergleicht die vollständigen Zustände des Browserclients mit denen des SDK-Clients für dieselben Ticks.

| Aktive Kerne | Identische Zustände | Bilder/s im Mittel | 95. Perzentil der Bildzeit |
| --- | ---: | ---: | ---: |
| 1 | 45 von 45 | 107,4 | 16,6 ms |
| 2 | 45 von 45 | 106,2 | 16,7 ms |

Reproduzierbar mit `npm test`, `npm run build`, dann `npm start` und in einem zweiten Terminal `npm run test:online` sowie `npx tsx test/ascension.ts`. Die Tests akzeptieren eine abweichende Serveradresse als letztes Argument.

Die Messungen gelten für diese lokale Szene. Die Linsenwirkung hat nur Zugriff auf bereits sichtbare Pixel. An den Bildschirmrändern klingt sie aus. Die Kollisionsprüfung verwendet konservativ die bestehenden Gebäudegrundrisse auch oberhalb der Mauerkrone. Die schwebenden Splitter sind visuelle Partikel ohne eigene Physik.
