# Himmelsflut · Fünf Wellen im Aschenhof

Ausgangspunkt war der über Git abgeglichene Stand `04dee9204e86` auf `feature/special-enemies-v1`. Das Spiel hatte bereits Solo und Koop, Waffen und Kräfte, die animierte Horde und den Eisenrichter. Gegnerstaffelung und Inventar waren an eine Zeitpartie mit freier Waffenwahl gebunden. Gefehlt haben Wellenabschlüsse, Kaufentscheidungen und ein gemeinsamer, freischaltbarer Stadtteil.

## Wer entscheidet was?

- Die Raumsimulation verwaltet Gegner, Treffer und Tod. Sie vergibt Flutmarken für Abschüsse, Beteiligung und abgeschlossene Wellen. Sie prüft Eingaben, Distanz, Guthaben und Besitz vor jedem Kauf. Der Kauf des Tors setzt einmalig den Startzeitpunkt der Öffnung für den ganzen Raum.
- Die gemeinsamen Definitionen enthalten die Wellenbesetzung, Angebote, Kosten und Positionen. Die Vorhersage des Clients und die Bewegung des Servers verwenden dieselbe Torsperre. Der Client interpoliert das Fallgitter aus der Serverzeit.
- Nach dem letzten Gegner verschwinden aktive Säureflächen und Singularitäten. Die Kaufpause dauert zehn Sekunden. Besiegte Spieler können zuschauen. Ein Neustart setzt Inventar, Marken, Perks und Zugang zurück.
- Die Spielwelt nutzt die vorhandenen Shader und gebündelte Geometrie. Der Altmarkt ist ein 40 × 56 Meter großer Bereich mit Gassen, Ständen, Brunnen und erhöhtem Seitenweg. Gebäude haben keine Innenräume.

## Prüfungen zur Abnahme

| Prüfung | Beobachtung |
| --- | --- |
| `npm run build` | TypeScript und Vite erfolgreich. Vite meldet ein großes Spielpaket mit rund 1,67 MB vor gzip. |
| `npm test` | 93 bestanden. Die fünf neuen Tests decken unter anderem den Wellenwechsel, Kaufprüfungen, gleichzeitige Torkäufe, Kamera, Verfolgung über die Gebietsgrenze, Assists und Neustart ab. Die Prüfung der Wellenübergänge leert Gegnerlisten gezielt. |
| `npm run test:online -- http://127.0.0.1:3006` | Zwei echte Colyseus-Verbindungen. Übereinstimmende Zustände nach Welle 1, getrennte Konten, eine Abbuchung, gemeinsamer Durchgang und Start der zweiten Welle im Altmarkt. Zusätzlich die bisherigen Kampf- und Bewegungsprüfungen in den jeweiligen Testszenarien. |
| `npm run test:browser -- http://127.0.0.1:3006` | Zwei Chrome-Prozesse. Solo-Bewegung auf dem bisherigen Testparcours, Koop im neuen Standardmodus mit HUD, gemeinsamem Abschuss, Niederlage, Revanche und Verbindungsabbruch. |
| Separater Koop-Durchlauf | Zwei lokale SDK-Clients spielten mit automatisierten Eingaben alle fünf Wellen durch. Beide kauften eine Schrotflinte und zu verschiedenen Zeitpunkten Titanherz. Der erste Spieler bezahlte das Tor. Nach 58 Abschüssen waren die Ergebniszustände identisch. Bei der Revanche waren beide Konten leer und das Tor wieder gesperrt. |
| Solo-Aufnahme | Browser mit automatisierten Tastatur- und Mauseingaben und lesender Spielstandserfassung. Keine Änderung der Spielzustände für die Aufnahme. Alle 43 Gegner besiegt, Schrotflinte, Tor und Titanherz gekauft, Ergebnis und neue erste Welle geprüft. |

Die Tests liefen lokal. Internetlatenz, mehrere physische Rechner und eine längere Balanceprüfung mit menschlichen Spielern bleiben offen. Preise und Munitionsvorräte sind Startwerte für den Spieltest. Die weiteren Meilensteine sind noch offen.
