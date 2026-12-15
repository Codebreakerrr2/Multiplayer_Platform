# Aschenstadt · erste spielbare Fassung

88 × 48 m, dreifache Grundfläche des Terminals. Die Partie dauert weiterhin 60 Sekunden.

## Rundweg

- **Markt** – Brunnen, [Markthalle](aschenstadt/halle.jpg) mit vier Eingängen und eine 1,35 m hohe Promenade. Die erste Gruppe steht in Reichweite des Sogs.
- **Westhof** – Am Brunnen vorbei durch die Gasse zum Schild [WESTHOF](aschenstadt/westhof.jpg). Die Hausruine hat einen Seiteneingang und einen schmalen Ausgang zum Hof. Zwei Rampen führen auf ein [2,90 m hohes Flachdach](aschenstadt/dach.jpg).
- **Gießerei** – Hinter der Markthalle ostwärts laufen, vor der Laderampe in die breite Schneise einbiegen. Container trennen das [offene Feld](aschenstadt/werk.jpg) von den Flanken. Zwischen Kessel und Osttor führt der direkte Rückweg zum Markt.

## Eine Runde in Bildern

Der [Start](aschenstadt/markt.jpg) und der [Tiefpunkt am Markt](aschenstadt/sog.jpg) stammen aus einer Live-Solopartie in Chrome. Die folgenden Einzelbilder zeigen vom Spielclient gerenderte Serverzustände aus dem automatisierten Rundweg in [test/city.test.ts](../test/city.test.ts). Die vier Ansichten oben verwenden feste Beobachtungspunkte.

| Zeit | Abschnitt |
| --- | --- |
| 2 s | [Nach dem Dash am Brunnen](aschenstadt/lauf-63.jpg) |
| 3 s | [Westgasse und Dachzugang](aschenstadt/lauf-90.jpg) |
| 5 s | [Sprung vom Dach](aschenstadt/lauf-160.jpg) |
| 8 s | [Verbindungsstraße](aschenstadt/lauf-240.jpg) |
| 14 s | [Eintritt in den Industriehof](aschenstadt/lauf-429.jpg) |
| 16 s | [Tiefpunkt zwischen den Containern](aschenstadt/lauf-496.jpg) |
| 20 s | [Zurück auf dem Markt](aschenstadt/lauf-600.jpg) |

## Umsetzung und Tests

- `shared/level.ts` definiert Grundrisse, Höhen und 24 Eingänge für Verstärkungen. `server/simulation.ts` prüft die Sichtwege an allen Rampen. Verstärkungen erscheinen höchstens 23 m von einem lebenden Spieler und mindestens 6 m von allen Spielern entfernt.
- `client/city.ts`, `scenery.ts`, `world.ts` und `terminalSurface.ts` erzeugen Fassaden, Dächer, Pflaster und Trümmer. Die Stadt ist in 16-m-Sektoren aufgeteilt. Schutt nutzt Babylon Thin Instances. `camera.ts` begrenzt die Kamera an Dach und Stadtrand. Licht und Schatten liegen in `harborLight.ts` und `castShadows.ts`. Die alten Hafenmodule verwenden den ausgelagerten Geometriehelfer und sind im Spiel inaktiv.
- `index.html`, `client/main.ts` und `client/game.ts` verwenden den neuen Ortsnamen. Die Laufstrecke in `test/heroMotion.test.ts` wurde am Brunnen vorbeigelegt.
- Keine neuen Fremdassets. Stadtgeometrie und Oberflächen sind prozedural erstellt. Bestehende [CC0-Bewegungen und Audioquellen](../ASSET_CREDITS.md) bleiben erhalten.
- Produktionsbuild, 49 Tests und Online-Test mit zwei SDK-Clients bestanden. Der Rundweg prüft Sprint, Dash, Katana, Sprünge, Gegnergruppe, Tiefpunkt und Rückkehr. Separate Verfolgungstests prüfen die Hausruine und beide erhöhten Außenbereiche. Im lokalen Serverbenchmark lag das 95. Perzentil pro Schritt bei 0,39 ms solo und 0,50 ms im Koop bei 33,33 ms Zeitbudget. Diese Werte messen keine Browser-FPS.

## Offen

Das Westhaus ist eine offene Ruine. Nur das niedrige Flachdach ist begehbar. Hohe Dächer und Balkone sind Kulisse. Die Kollisionen verwenden vereinfachte Grundrisse, auch am runden Brunnen. Ein längerer Spieltest mit zwei Menschen und Messungen auf schwächeren GPUs stehen aus. Vite warnt beim Build vor der Größe des Spielbundles.
