# Himmelsflut · Combat A

Stand für die Gameplay-Abnahme auf Basis von `feature/dimension-slice-v1` bei `54e1cfec917a`. Aschenhof bleibt unverändert. Phase B ist offen.

## Spielen

Mit **4** wählst du das automatische Gewehr mit 30 + 90 Schuss. Halte die linke Maustaste für eine Serie gedrückt. Die Kamera bleibt für alle Waffen in der Katana-Perspektive.

Mit **1** wählst du das Katana, mit **2** die Pistole und mit **3** die Schrotflinte. Linksklick greift einmal an. **R** lädt nach. Bei leerer Waffe startet auch der nächste Klick den Ladevorgang, solange Reserve vorhanden ist. Waffenwechsel und Dash brechen ihn ab. Die Schrotflinte lässt sich während des Nachladens abfeuern, sobald eine Patrone geladen ist.

Die Pistole startet mit 12 + 60 Schuss. Die Schrotflinte hat 5 + 15 und lädt alle 0,6 Sekunden eine Patrone. Die bisherigen Kräfte bleiben auf RMT, F, E und Q.

## Ursprüngliche Aufnahme vor der Kamera- und Tonänderung

[Gameplay mit Spielton](Himmelsflut-Combat-A.mp4) aus drei lokalen Solo-Runden im Chrome-Browser. Die Eingaben wurden automatisiert. Zielpunkte wurden aus der schreibgeschützten Spielansicht gewählt. Weder Gegner noch Schaden oder Zeitablauf der Simulation wurden verändert.

- Ab 0 s wechselt die Figur vom Katana zur Pistole. Gegner 2 überlebt 34 Körperschaden und stirbt am Kopftreffer mit 110 Schaden. Danach folgen Magazinwechsel, Katana und Stoß.
- Ab 5,3 s zeigt eine nur für diese Aufnahme gesetzte Seitenkamera die Schrotflinte mit 68 % Wiedergabegeschwindigkeit.
- Ab 7,2 s folgt die normale Spielkamera. Der erste Schuss trifft drei Gegner mit 6, 4 und 2 Projektilen. Nach dem zweiten Schuss lädt die Figur zweimal einzeln nach, wechselt zum Katana und setzt den Raumriss ein.

## Technik und Prüfungen

Colyseus prüft Runde und fortlaufende Eingabenummer, Feuerrate, Munition und Nachladen. Server und Kamera verwenden dieselbe Sichtachse. Der Server prüft pro Strahl die nächste Kopfkugel oder Körperbox einschließlich Höhe und Deckung. Die Zonen folgen der Figur, bilden aber einzelne animierte Knochen nicht exakt ab. Die Schrotflinte wertet 18 Strahlen aus und summiert den Schaden pro Ziel. Ein Kopftreffer unter den Treffern dieses Ziels bestimmt die Reaktion. Die HUD-Zahl zeigt berechneten Schaden vor Begrenzung auf die verbleibenden Lebenspunkte.

- `npm run build` und TypeScript erfolgreich. Vite meldet einen großen Spiel-Chunk von rund 1,59 MB vor Kompression.
- `npm test` bestand mit 66 Tests und prüft unter anderem doppelte Eingaben, Trefferzonen, Deckung, Distanz, Luftziele, Mehrfachtreffer, Blut am Kontaktpunkt, Reserve und unterbrochenes Nachladen.
- `npm run test:online -- http://127.0.0.1:3001` mit zwei echten Clients. Beide sahen dieselben Schuss- und Trefferereignisse sowie korrekte Munitionsstände. Das dreifach gesendete Pistolenpaket löste einen Schuss aus. Der erste Gesamtlauf hatte einen Timeout beim Sprint. Der vollständige Wiederholungslauf bestand alle Prüfungen. Im ergänzten Test meldeten beide Clients nach drei Gewehrschüssen 27 Schuss im Magazin.
- `npm run test:browser -- http://127.0.0.1:3001` bestand in Chrome mit Solo, Koop, Kräften, Bewegung, Katana-Kombo, Revanche und Partnerverlust. Zwei weitere Durchläufe hatten beim Sprung auf den Laufweg einen Timeout. Der Test wartet jetzt auf den bestätigten Neustart und springt etwas früher ab. Der abschließende Lauf bestand vollständig. Kein Test über eine reale Internetverbindung mit hoher Latenz.

## Modelle und Ton

Die drei Ausrüstungsmodelle sind eigene facettierte Meshes im bestehenden Figurenrig mit dem Cel-Shader der Hafenwacht. Die neuen Audiodateien sind bearbeitete externe Aufnahmen. Bearbeitet wurden Schnitt, Pegel, Filterung, Tonhöhe und MP3-Kompression. Die Quellseiten nennen [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| Spieldateien | Quelle und Bearbeitung |
| --- | --- |
| pistol-1 bis -3, shotgun-1 bis -2 und rifle-1 bis -4 | [Gunshot Sounds](https://opengameart.org/content/gunshot-sounds) von Tabasco, Ausschnitte aus cz.wav, shotty.wav, mosin.wav und sks.wav, getrennt gefiltert und abgemischt. Das Archiv enthält zusätzlich den Vermerk © 2009 Vincent Sevedge, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Dieser Urheber- und Lizenzhinweis bleibt deshalb erhalten. |
| magazine.mp3 und rifleReload.mp3 | [Gun Reload Sounds](https://opengameart.org/content/gun-reload-sounds) von SpringySpringo, gekürzt aus gunreload1.wav und assaultriflereload1_0.wav. |
| shell.mp3 und der mechanische Nachklang von shotgun-1 und -2 | [Shotgun Reload Sound Effects](https://opengameart.org/content/shotgun-reload-sound-effects) von zer0_sol, Ausschnitte aus Subsequent Shells.mp3 und Rack.mp3. |
