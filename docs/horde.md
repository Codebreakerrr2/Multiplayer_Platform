# Die Testgruppe in Himmelsflut

Mit `/?horde=1` eine Solo-Runde oder einen privaten Raum starten. Der Server stellt sechs normale, zwei schnelle und zwei schwere Gegner auf. Die beiden großen Taucher stehen in der ersten Reihe. In regulären Runden bleibt die Besetzung erhalten. Der Raum des Gastgebers bestimmt die Gruppe.

Kurz nach dem Start mit der rechten Maustaste ziehen und ungefähr 0,8 Sekunden später mit F wegstoßen. Die Läufer heben ab. Die schweren Taucher senken das Becken, setzen die Arme ein und machen kurze Ausgleichsschritte. Mit Q lässt sich beobachten, wie die Füße mit wachsender Höhe den Bodenkontakt verlieren.

## Aufbau

- [Gewichte und Zeiten](../shared/crew.ts) legen unter anderem die Schrittgeschwindigkeit und den Impuls fest. Ein schwerer Gegner erhält 36 % des normalen Zugs, 43 % des Stoßes und 18 % des vertikalen Impulses. Die Faktoren der Läufer liegen bei 107 %, 112 % und 124 %. Die Singularität kann alle drei Typen anheben.
- [Stilwahl](../client/crewStyle.ts) bestimmt aus der ID Schrittlänge, Phase, Schulterhaltung, Rhythmus, Angriff, Rückstoß und Fallvariante. Für neue Rollen müssen die gemeinsame Definition und die typgeprüfte Clipauswahl ergänzt werden. Spucker, Panzerzombie und Hammer-Boss sind nur als Namen reserviert.
- Der Server sendet die Laufstrecke, bei schweren Gegnern die Ausgleichsschritte sowie Beginn und Dauer eines Angriffs. Der Client interpoliert die Strecke und hält Standfüße in Weltkoordinaten fest. Bei starken Positionskorrekturen setzt er den Fuß neu auf. Die Animation verwendet die vorhandenen zwölf Knochen, dieselben Materialien und geteilte Clipdaten.
- [Bewegung](../client/crewMotion.ts) kombiniert die importierten Oberkörperkanäle mit eigenen Posen. Normale Gegner schwingen seitlich, Läufer springen vor und schwere Taucher holen mit beiden Armen aus. Der Trefferzeitpunkt liegt am Ende der Vorbereitung. Kopf und Körper haben unterschiedliche Reaktionen. Der lokale Trefferwinkel steuert Seitneigung und Fallrichtung. Bei tödlichen Spezialtreffern bleiben die bestehenden Segmentanimationen aktiv.

## Herkunft der Bewegungen

Die [Universal Animation Library Standard von Quaternius](https://quaternius.com/packs/universalanimationlibrary.html) steht unter [CC0](licenses/quaternius-cc0.txt). Der [Importablauf](bewegung.md) enthält den festen Quellstand und den Download. Der Importer überprüft beide SHA-256-Werte. Für die zusätzlichen Spuren nach dem Download ausführen.

```sh
python3 tools/retarget.py "$d/$name.gltf" --crew > client/crewClips.json
```

| Einsatz | Originalclips |
| --- | --- |
| Geduckter Stand, Schleichen und schwerer Gang | Crouch_Idle_Loop, Crouch_Fwd_Loop, Walk_Formal_Loop |
| Vorstoß und Halten | Punch_Cross, Punch_Jab, Push_Loop |
| Kopfreaktion und Zusammenbrechen | Hit_Head, Death01 |

Stand, Gehen, Laufen, Sprint, Flug und Brusttreffer verwenden außerdem die bereits importierten gemeinsamen Spuren. Die Beine folgen den eigenen Schrittkurven und der Bodenanpassung. Es werden keine zusätzlichen Figurenmodelle geladen.

## Reproduzierbare Prüfungen

- `npm test` prüft unter anderem zehn verschiedene Knochenposen bei identischem Typ, erneute Auswahl derselben Pose für dieselbe ID, Fußkontakt bei 30, 60 und 120 Hz, Angriffskontakt, Richtungswechsel nach Treffern, Massenwirkung sowie das Aufräumen der Todesanimationen.
- `npm run test:online -- http://127.0.0.1:3001` vergleicht bei zwei verbundenen Clients einen gemeinsamen Snapshot mit zehn Gegnern während eines Angriffs und die Trefferlisten beider Kräfte.
- `npm run test:browser -- http://127.0.0.1:3001` startet normale Solo- und Koop-Partien in Chrome. Die Testgruppe wird über den oben genannten Link separat gespielt.
- Der Fußtest misst die Standphase auf festem Untergrund und eine Rampe. Er deckt keine beliebigen Netzwerkkorrekturen oder jede mögliche Kollision in einer dichten Gruppe ab.

## Ergebnis der Abnahme

Am 15. Dezember 2026 bestanden 72 von 72 Tests, der Typecheck, der Produktionsbuild und beide Integrationstests. Vite meldete die Größe des Spielepakets. Im ersten Browserdurchlauf ging beim Verlassen des Raums der Diagnoseparameter verloren. Nach der Korrektur gelang der komplette Durchlauf einschließlich Revanche und Partnerverlust. In der Aufnahme trafen Pull und Push jeweils alle zehn Gegner. Die ersten beiden Ausschnitte verwenden eine erhöhte Aufnahmekamera und Zeitlupe, der letzte zeigt die normale Spielansicht in Echtzeit.
