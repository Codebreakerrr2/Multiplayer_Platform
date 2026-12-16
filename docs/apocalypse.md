# Ashen Valley · Horde und Gewitter

Der Server zählt pro Welle nur erfolgreich platzierte Gegner. Ein freier Platz wird nach dem nächsten Intervall besetzt. Bei weniger als 55 % Auslastung kommen bis zu drei Gegner auf einmal. Die Warteschlange bleibt als Anzahl im Snapshot. Nur aktive Figuren haben KI und Physik. Die optional gerufene Windhof-Begegnung zählt separat.

| Welle | Gegner | Aktivlimit | Wetter | Prognose bei 1 Abschuss/s | Lasttest Solo und Duo |
|---|---:|---:|---|---:|---:|
| 1 | 30 | 20 | Bewölkt | 0:30 | 0:40 |
| 2 | 90 | 21 | Regen setzt ein | 1:30 | 1:00 |
| 3 | 270 | 22 | Starkregen und erste Blitze | 4:30 | 2:00 |
| 4 | 810 | 23 | Gewitter bis zum Sturm | 13:30 | 5:00 |
| 5 | 2.430 | 24 | Katastrophensturm | 40:30 | 14:00 |

Die Prognose teilt das Budget durch die angenommene Gruppenleistung und lässt Laufwege und Pausen aus. Bei zwei Abschüssen pro Sekunde dauert Welle 5 rechnerisch 20:15. Ein vollständiger manueller Durchlauf steht aus.

## Messverfahren

`node --import tsx test/horde.ts` lässt die tatsächliche Serversimulation mit 30 Ticks pro Spielsekunde beschleunigt laufen. Die Spieler werden geheilt. Jede Welle hat 30 Sekunden Vorlauf zum Füllen, danach löst der Test alle zehn Ticks einen tödlichen Treffer über die Schadensroutine aus. Das ergibt je Modus 3.630 verschiedene besiegte Gegner, darunter 18 Sturmriesen und ein regulärer Eisenrichter. Gesamtzeit im Test ca. 23:20 mit vier Pausen. Jeder Tick prüft Budget, Warteschlange, aktive Gegner und Abschüsse. Der Messwert p95 umfasst die Simulation mit künstlichem Schaden, ohne Netzwerk und Rendering.

Im Chrome-Mitschnitt mit 1.152 × 648 Pixeln, 20 bis 23 aktiven Gegnern und Gewitter wurden rund 82 Browser-Framecallbacks pro Sekunde gemessen (4,5 Sekunden). Die Aufzeichnung selbst hat eine niedrigere Bildrate. Das Ergebnis gilt für den Testrechner. 40 gleichzeitige Gegner wurden nicht als stabil abgenommen.

## Kampf und Fortschritt

Der erste Einschlag folgt acht Sekunden nach Beginn der vierten Welle. Die drei Eliteplätze sind vorab reserviert. In Welle 5 werden bis zu fünf Dreiergruppen bei 0, 480, 960, 1.440 und 1.920 erzeugten Gegnern ausgelöst, sobald die vorherige Gruppe besiegt ist. Die Riesen teilen den schweren Grundtyp mit dem Eisenrichter. Eigene Mesh-Erweiterungen, Silhouette, beidarmiger Angriff, verlangsamter Ansturm, 0,9 bis 1,2 Sekunden Warnzeit und 1,2 Sekunden Verwundbarkeit unterscheiden sie. Der Richter behält seinen Hammer und seine Bossanzeige.

Jeder Riese zahlt jedem Spieler 240 Flutmarken. Die ersten 6, 8, 9, 11 und 9 Abschüsse der jeweiligen Welle behalten die bisherigen Grundbeträge. Danach sinken reguläre Prämien auf 24, 12, 5, 2 und 1 Prozent, aufgerundet. XP-Bruchteile werden gesammelt. Pro Wellenende gibt es höchstens eine Kartenwahl. Preise für Tore, Waffen, Munition, Titanherz und Schmiede bleiben gleich. Die lange fünfte Welle muss noch mit menschlichen Spielern auf Ressourcenverbrauch getestet werden.

## Abnahme

129 Unit-Tests, 54 Online-Prüfungen mit zwei Clients und Chrome-Test mit zwei Browsern. Der Online-Test spielt die ersten zwei Wellen bis zum Kraftwerk. Separater Koop-Test mit direktem Einstieg in Welle 4 und erhöhter Gesundheit, 16 identische Snapshots vom Blitz bis zum Erscheinen der drei Riesen. Die Browser- und Online-Suiten liefen vor der letzten Korrektur der Platzreservierung. Danach wurden der spezielle Koop-Test, die Unit-Tests und der Lasttest ausgeführt.

Der Solo-Mitschnitt beginnt als Testszenario in Welle 4 mit 1.600 LP in Aschenstadt. Der Regen verstärkt sich, der Blitz folgt bei etwa 0:10 und mehrere Riesen sind bei 0:20 zu sehen. Reguläre KI, Treffer, Eingaben und Spielton. Die Testkonfiguration ist im normalen Server nicht enthalten.

In Welle 5 lagen 95 % der gemessenen Simulationsschritte im Solo bei höchstens 0,67 ms und im Duo bei höchstens 1,09 ms. Vite meldet weiterhin große JavaScript-Chunks.
