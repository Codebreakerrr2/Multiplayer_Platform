# Ashen Valley · Functional World V1

Basis ist `feature/power-progression-v1` bei `a95cb2edcaee`. Der Meilenstein
umfasst den Rastplatz am Diner, das Kraftwerk und die Richterglocke im Windhof.
Die normale Partie hat weiterhin fünf Wellen, sieben kaufbare Tore und getrennte
Konten für Kraft-XP und Flutmarken.

## Route und Entscheidungen

**M** öffnet die Karte. **G** bedient die Station in Reichweite. Für Munition und
Schmiede zuerst mit **2** die Schusswaffe ziehen. Die maximale Distanz zur
Stationsmitte beträgt 3,65 m. Der Server prüft Position, Hindernisse, Guthaben,
Waffenstatus und den gemeinsamen Zustand der Partie.

| Ort | Flutmarken | Wirkung |
| --- | ---: | --- |
| Diner | 250 | Füllt die Reserve der gezogenen Schusswaffe auf 60, 90 oder 35 Schuss. Der Magazinstand bleibt gleich. Bei voller Reserve entfällt der Kauf. |
| Kraftwerk, Generator | 0 | Schaltet die Schmiede und die Stromfalle für das Team frei. |
| Kraftwerk, Runenschmiede | 1.350 | 60 % mehr Schaden für die eigene aktuelle Schusswaffe. Die Rune bleibt für diesen Waffentyp beim Wechsel erhalten. Leuchtende Einlagen und das HUD kennzeichnen sie. |
| Kraftwerk, Stromfalle | 350 | Radius 8 m, sechs Sekunden aktiv, frühestens 22 Sekunden nach Aktivierung wieder verfügbar. Nur Gegner mit freier Sicht zur Zonenmitte, bis 3 m über dem Boden. |
| Windhof, Richterglocke | 0 | Vor Welle fünf einmal pro Run. Das Team hat 42 Sekunden. Ein Sieg bringt jedem Spieler 900 Marken anstelle der regulären Bossprämie. |

In Welle eins sind solo ohne Kopftreffer 1.000 Marken erreichbar. Das reicht
für das Brückentor (950) oder die Schrotflinte (700). Der Weg durch den
Waldtunnel (600) lässt genug für die Versorgung am Diner. Wer über die
Passstraße (650) zum Kraftwerk (900) reist, muss danach zwischen Titanherz
(1.200) und Schmiede (1.350) abwägen. Die bestehenden Preise bleiben erhalten.

Die Glocke beginnt eine freiwillige Begegnung mit dem normalen Eisenrichter.
In einer Wellenpause hält sie den Wellenwechsel bis zur Entscheidung an.
Bei Erfolg bleiben mindestens drei Sekunden bis zur nächsten Welle.
Bei Zeitablauf verschwindet der zusätzliche Gegner. Ein zweiter Versuch
ist ausgeschlossen. Die reguläre fünfte Welle hat ihren eigenen Boss.
Eine Revanche verwirft alle Stationszustände.

## Gestaltung und Leistungsbudget

| Bestand | Befund | Umfang des Eingriffs |
| --- | --- | --- |
| Diner | Wiederholte Fensterreihen und flache Wandflächen | Backsteinfassade mit Giebel, Rundbögen, Stoffmarkise, beschädigten Fenstern, Neon und Versorgungsdepot |
| Tankstelle | Gleichförmige Säulen, quaderförmige Pumpen und Dachplatte | Verwitterte Werkstatt, gerundetes Vordach, zwei modellierte Zapfsäulen und Leuchtreklame |
| Kraftwerk | Die Transformatoren waren Kulisse, der Hof ohne nutzbare Geräte | Aggregat, leuchtendes Runenrad und Spule mit markierter Entladungszone |
| Windhof | Die Scheune bot keine Interaktion | Glocke im Holzgestell am Straßenrand |

Der visuelle Pilot bleibt auf den Straßenzug am Diner beschränkt.
Alle sechs GLBs werden lokal geladen. Die vier kleinen Stationsmodelle
werden jenseits von 64 m ausgeblendet. Straßen und Torpositionen bleiben
unverändert. Die Navigation verwendet dieselben einfachen Kollisionskörper
wie die Spielfiguren. Herkunft und Import sind in [ASSET_CREDITS.md](../ASSET_CREDITS.md)
dokumentiert.

## Spätere Orte · Nur Konzepte

- **Maisfeld** – Ein sichtbarer Fundort für eine seltene Rune löst beim Öffnen eine kurze Begegnung zwischen den Pflanzenreihen aus. Wer auf der Straße bleibt, vermeidet das Risiko.
- **Waldtunnel** – Ein verstecktes Wartungsfach belohnt einen kurzen Umweg in einer schlecht einsehbaren Nische. Die Abkürzung bleibt auch ohne Suche benutzbar.
- **Brücke** – Ein gemeinsamer Schalter betätigt eine zeitlich begrenzte Sperre gegen Verfolger. Das gekaufte Tor bleibt für Spieler passierbar.
- **Aschenstadt** – Weitere Perks könnten am Standort des Titanherzens um dasselbe Budget konkurrieren. Neue Perks sind in diesem Meilenstein nicht aktiv.

## Abnahme am 15.12.2026

### Aufnahme

Der Film zeigt einen durchgehenden Solo-Lauf in Chrome auf einem lokalen
Produktionsserver. Ein Skript bediente Maus und Tastatur anhand der lesbaren
Spielstatistiken. Es gab keine Gutschriften, Teleports, Testgegner oder
Änderungen an der Serverzeit. Das Skript richtet die Kamera schneller und
präziser aus als ein typischer Spieler. Die Aufnahme endet nach dem Sieg
über den freiwilligen Eisenrichter vor der regulären fünften Welle.

| Zeit | Beobachtung |
| --- | --- |
| 00:04 | Abschüsse und erste verdiente Flutmarken |
| 00:15 | Waldtunnel als Zugang zum Rastplatz geöffnet |
| 00:33 | Diner, Kauf für 250. Die Reserve steigt von 40 auf 60, das Magazin bleibt bei 6. |
| 00:38 | Passstraße in Richtung Stadt geöffnet |
| 01:49 | Tor am Kraftwerk für 900 geöffnet |
| 01:52 | Generator eingeschaltet |
| 01:54 | Pistole an der Schmiede verbessert. Guthaben von 2.110 auf 760. |
| 01:59 | Stromfalle aktiviert. Die Serverereignisse weisen neun Abschüsse durch die Falle aus. |
| 02:07 | Maisfeldtor in Richtung Windhof geöffnet |
| 02:11 | Richterglocke betätigt |
| 02:14 | Sieg und einmalige Gutschrift von 1.970 auf 2.870 Marken |

Im Lauf wurden insgesamt 7.520 Marken verdient, davon 900 als Belohnung.
Die vier Tore kosteten 2.700, die drei bezahlten Stationsaktionen 1.950.
So blieb auch ohne weitere Käufe eine Reserve für Welle fünf.
Die im Film automatisierte Zielausrichtung ist kein Nachweis für menschliche
Schwierigkeit oder die optimale Höhe der Preise.

### Vorher und nachher

Die beiden Bildpaare laufen durch das normale Babylon-Spiel mit der echten
Schulterkamera und demselben festgesetzten Spielerzustand. Für diesen Vergleich
wurden die Gegner ausgeblendet. Die Standbilder sind gesonderte Renderprüfungen.
Der Film enthält die laufende Simulation mit Gegnern.

| Blickpunkt bei 1.440 × 810 | Draw Calls vorher / nachher | Dreiecke vorher / nachher | Browser-rAF/s vorher / nachher |
| --- | ---: | ---: | ---: |
| Diner | 18 / 23 | 92.163 / 122.046 | 120,1 / 120,1 |
| Tankstelle | 27 / 28 | 121.140 / 137.872 | 120,2 / 120,0 |

Jeweils 180 nach der Aufwärmphase gezählte Browser-Frames. Dies ist ein
lokaler Vergleich an zwei festen Positionen, keine GPU-Zeitmessung und
keine FPS-Zusage für Kämpfe oder andere Geräte. Die sechs GLBs belegen
zusammen 3.828.600 Byte. Die Zahl der Dreiecke und Zeichenaufrufe steigt.

### Tests

- `npm run build` einschließlich TypeScript bestanden. Vite weist auf JS-Bundles über 500 kB hin.
- `npm test` mit 127 bestandenen Tests. Besondere Fälle sind voller Vorrat,
  fehlendes Guthaben, falsche Position, Doppelabbuchung, Teamstrom,
  persönliche Rune, tatsächlicher Schadensbonus, Gruppenschaden, Abklingzeit,
  Sieg, Zeitablauf, Belohnung und der unabhängige reguläre Boss.
- Alle sieben Tore wurden von beiden Seiten geschlossen, während des Öffnens
  und offen getestet. Geprüft wurden auch die Pfosten, der komplette Rundweg
  in beiden Richtungen, die Erreichbarkeit aller Stationen sowie die
  Zombie-Verfolgung durch den Waldtunnel und ins Marktviertel.
- `npm run test:online -- http://127.0.0.1:3014` bestanden. Zwei lokale
  Colyseus-Clients öffnen Brücke und Kraftwerk, teilen sich den Generator,
  prüfen eine doppelte Anfrage an der Schmiede und vergleichen nach der
  Fallenaktivierung den kompletten Zustand desselben Servertakts.
- `npm run test:browser -- http://127.0.0.1:3014` bestanden. Der Browser-Test
  umfasst den klassischen Solo-Ablauf und zwei Chrome-Instanzen in Ashen
  Valley mit Kraftwahl, Tastenbelegung, Zeitablauf, Revanche und Trennung.
- Die komplette Route bis zum freiwilligen Sieg wurde solo aufgenommen.
  Die gemeinsame Windhof-Belohnung und der Zeitablauf wurden in der
  Zwei-Spieler-Simulation getestet, nicht als weiterer gefilmter Koop-Lauf.
  Es gab keinen Test über das öffentliche Internet.
