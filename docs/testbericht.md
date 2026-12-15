# Testbericht · Himmelsflut 0.2

Stand 15. Dezember 2026, Branch `rework/anime-survival`. Alle Läufe fanden auf derselben Linux-Cloud-Maschine mit Node 24.22.3 statt. Für die Browserprüfungen lief Chromium 156.0.8078.79 ohne sichtbares Fenster mit WebGL 2 und SwiftShader.

## Änderungen gegenüber dem bisherigen Prototyp

Ausgangspunkt war Commit `24f300e`. Die Browser-Architektur konnte bleiben. Der größte Umbau betraf Kamera, Eingaben, Kampf und Spielzustand.

| Bereich | Übernommen | Geändert |
| --- | --- | --- |
| Client und Netzwerk | Babylon.js, Colyseus, private Raumcodes, Bereitschaft und die Interpolation gepufferter Zustände | Solomodus, Rundenzähler, Kräfte und neue Ereignisse, Vorhersage des Dashs, getrennte Eingabe- und Zeichenfrequenz |
| Server | Feste Simulationsschritte, Wege um Hindernisse und Kollisionen | 60 Sekunden in drei Phasen, zwei Gegnertypen, Ausholen, Sprung, Treffer, Impulse, Wandaufprall und Kollaps |
| Kamera und Figuren | Maßstab und Grundriss von Anleger 7 | Schwenkbare Kamera, animierte 3D-Heldin mit 24 Gelenken und zwei Farbvarianten, zwei Gegnerformen mit eigenen Bewegungen und kurzen lokalen Todesanimationen |
| Gestaltung | Hafenmotiv, Kiosk und schwebendes Meer | Überarbeitete Gebäude, Brücke, Kutter, Wetter, Licht und gebündelte Effektgeometrie. [Import aus der Cartoon Engine](cartoon-engine.md) |
| Audio | Lautstärke- und Mauseinstellungen | 29 lokale Audiodateien, räumliche Wiedergabe mit bis zu 16 priorisierten Stimmen plus Hafenatmosphäre. [Lizenznachweise](../ASSET_CREDITS.md) |

Die gemeinsame Kraftentabelle definiert Kosten, Abklingzeit, Vorbereitung und Reichweite. Bewegung, Auslösen und Trefferauswertung liegen auf dem Server. Die Clients bekommen bestätigte Ereignisse und spielen hierzu Posen, Licht, Kamerabewegung, Ton und Partikel ab. Gegenüber dem älteren Prototyp hat sich das Nachrichtenformat geändert. Client und Server gemeinsam aktualisieren.

## Installation und Build

- `npm ci --include=dev` in einem frischen Verzeichnis mit Kopie der Quelldateien und Lockdatei verlief erfolgreich.
- `npm run build` im Arbeitsverzeichnis bestand einschließlich `tsc --noEmit`. Vite meldet den großen, beim Betreten nachgeladenen 3D-Block mit rund 1,30 MB bzw. 327 kB gzip. Das kann den Erststart auf langsamen Anschlüssen verzögern.
- Die Produktionsinstanz lieferte auf der Netzwerkschnittstelle des Rechners unter Port 3000 das neue HTML und unter `/__healthcheck` den Status `OK`. Der SDK-Test lief über diese Adresse. Der Browserablauf lief auch gegen den Entwicklungsserver mit frischem Vite-Cache.

## Automatisierte Tests

| Prüfung | Beobachtung |
| --- | --- |
| `npm test` | 20 Tests bestanden. Darunter normalisierte Bewegung, Kameraabstand und Sicht, Hindernisse, Vorhersage, Interpolation, ungültige Pakete, Kosten, Begrenzung der Ziele, Sog, Aufprall, Mehrfachtreffer, Kollaps, Gegnerwege, Sprung und Ausweichen, Zeitlimit und Revanche. Der isolierte Zeitlimittest setzt die Lebenspunkte pro Schritt zurück. |
| `npm run test:online` | Solo und zwei getrennte SDK-Clients bestanden. Ungelisteter Raum, abgewiesener dritter Beitritt, gleicher Zustand bei übereinstimmenden Ticks, gleiche Ereignisfolge und Treffer, identische Gegner im Sog, gemeinsamer Tod eines Gegners, Niederlage, zwei Stimmen zur Revanche, Abbruch und Wiedereinstieg mit demselben Code. |
| Lokaler HTTPS/WSS-Proxy | Zusätzlicher SDK-Lauf mit künstlich verzögerten Nachrichten, zuletzt 120 ms pro Richtung. Auch hier stimmten beide Sichtweisen überein. Kein Test mit realem Paketverlust oder unabhängigen Internetanschlüssen. |
| `npm run test:browser` | Zwei Chromium-Prozesse mit getrennten Profilen bestanden Solo, Sog, Stoß, Schnitt, Dash, Niederlage, Neustart, Verlassen, falschen und gültigen Code, Einladungslink, Abbruch vor dem Start, Koop mit Tiefpunkt, gemeinsamen Abschuss, gleiches Ergebnis, Revanche und Partnerverlust. |
| `npm run test:survival` | Ein SDK-Client überlebte alle drei Phasen der vollständigen Minute mit 86 Leben und 71 besiegten Gegnern. Er blieb stehen, wählte das nächste sichtbare Ziel automatisch und schickte reguläre Eingaben. Hier wurden keine Lebenspunkte oder Gegner manipuliert. Die automatische Zielwahl ist kein Maß für die Schwierigkeit für Menschen. |
| Isolierte Audioprüfung | Chromium dekodierte alle 29 Dateien. Geprüft wurden das Auslösen der Einzelklänge, Kanalpegel bei Drehung und Distanzänderung, drei Sekunden Kernklang, Stimmenlimit, Stummschalten und Freigabe am Rundenende. |
| Isolierte Grafikprüfungen | Beide Outfits, Lauf und Sprint, Kräfte, Dash, Treffer und Niederlage gerendert. Ein Effekttest mit zehn Gegnern und zwei aktiven Kernen zeigte über die geprüften Aktionen konstante Anzahlen an Meshes, Materialien und Lichtern. |

Die Integrationstests erwarten einen laufenden Server. Chrome wird lokal benötigt. Für Chromium unter Linux kann man die ausführbare Datei explizit setzen. Die URL nach `--` ist optional und lässt sich durch die eigene Serveradresse ersetzen.

```sh
npm test
npm run test:online -- http://127.0.0.1:3000
npm run test:survival -- http://127.0.0.1:3000
CHROMIUM_PATH=/usr/bin/chromium npm run test:browser -- http://127.0.0.1:3000
```

## Leistung

### Serversimulation

`npm run bench` misst pro Modus nach einer Aufwärmrunde zehn vollständige Runden mit je 1.800 Schritten. Der Lasttest füllt die Lebenspunkte vor jedem Schritt auf, damit die maximale Gegneranzahl erreicht wird. Die Zeiten umfassen den Aufruf von `Simulation.step()` ohne Netzwerk, Serialisierung und Browser. Für einen Schritt bei 30 Hz stehen 33,33 ms zur Verfügung.

| Modus | Gegnermaximum | Schritte am Limit | Median | 95. Perzentil | 99. Perzentil |
| --- | ---: | ---: | ---: | ---: | ---: |
| Solo | 16 | 11.970 von 18.000 | 0,019 ms | 0,046 ms | 0,138 ms |
| Koop | 22 | 11.440 von 18.000 | 0,032 ms | 0,071 ms | 0,186 ms |

### Browser

Zwei getrennte Messläufe im Produktionsbuild. Das Browserfenster war jeweils 1.280 × 720 Pixel groß. Nach dem ersten Spielbild hielt der Test den Stoß und löste Tiefpunkt aus. In beiden Durchläufen waren bis zu acht Gegner aktiv, sieben wurden besiegt. Die Messung erfasst `requestAnimationFrame` über jeweils rund zwölf Sekunden. Die Werte hängen von der Auslastung der Cloud-Maschine ab.

| Einstellung | Interne 3D-Auflösung | Bilder | Ø Bilder/s | 95. Perzentil der Bildzeit | Max. Draw Calls pro Bild |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hoch | 1280 × 720 | 73 | 6,1 | 266,6 ms | 25 |
| Automatisch | 768 × 432 | 222 | 18,4 | 100,1 ms | 24 |

```sh
CHROMIUM_PATH=/usr/bin/chromium npm run bench:browser -- http://127.0.0.1:3000 high
CHROMIUM_PATH=/usr/bin/chromium npm run bench:browser -- http://127.0.0.1:3000
```

Auf SwiftShader kosteten hohe Pixelzahl und Mehrfachabtastung viel Zeit. Die Automatik reduziert dort die Auflösung und deaktiviert die Mehrfachabtastung beim Erzeugen des WebGL-Kontexts. Das HUD bleibt in Fensterauflösung. Die Eingaben laufen zusätzlich zum Zeichnen mit eigenem Takt. Auf Hardware-Grafik setzt die Automatik eine Obergrenze von rund 2,1 Millionen Pixeln. Umgebungsteile sind zusammengefasst, Gegner teilen Geometriedaten, kurzlebige Effektspuren nutzen gemeinsame Puffer.

**18,4 Bilder/s bleiben für ein schnelles Actionspiel niedrig.** Es gibt keinen gemessenen Wert für eine dedizierte Grafikkarte. Die Browserläufe mit acht Gegnern decken die maximale Horde beim Rendering nicht ab.

## Interaktive Sichtprüfung und manuelle Spieltests

In einer zusätzlichen Runde habe ich die Befehle schrittweise anhand von Bildschirmaufnahmen gewählt und über Playwright an Chromium geschickt. Mit gehaltenem Stoß, Sog, Raumriss, Tiefpunkt, Sprint, Blickwechsel und Dash erreichte die Figur Flut 03. Der Ergebnisbildschirm zeigte 56 Sekunden und 63 besiegte Gegner. Die [Aufnahmen im Repository](rework/) stammen aus laufenden Browserpartien.

Dabei und in den gesonderten Aufnahmen fielen verdeckte Figuren, der steile Blick am Kiosk und eine kurz auf 0,0 Sekunden gerundete Restzeit auf. Gegner direkt zwischen Kamera und Figur werden jetzt durchsichtig. Die Kamera hebt sich an engen Stellen und begrenzt den Neigungswinkel. Der Hinweis zum Sog steht unter der Uhr. Eine erneute Aufnahme beim Dash gegen den Kiosk zeigte die Figur frei zwischen Uhr und Aktionsleiste. Abklingzeiten runden auf die nächste Zehntelsekunde auf.

**Ein menschlicher Spiel- und Hörtest steht aus.** Die schrittweise Bedienung erlaubt keine verlässliche Beurteilung von Reaktionsgefühl, Audiomischung, Lesbarkeit unter Zeitdruck oder Wiederspielwert. Zwei Menschen an getrennten PCs sollten die erste Minute ohne Hilfen versuchen, dieselbe Gruppe im Sog und nach einem Treffer vergleichen, gemeinsam neu starten und danach einen Client trennen.

## Beobachtete Probleme und Grenzen

- Während der Entwicklung löste ein neuer Babylon-Import eine Vite-Neuoptimierung samt Reload aus. Bei zwei gleichzeitigen Entwicklungsservern kollidierte außerdem der Vite-WebSocket auf Port 24678. Beide Chromium-Prozesse meldeten dabei einen WebSocket-Fehler. Der Ablauf mit einem einzelnen Entwicklungsserver, leerem Cache und frischer Installation bestand ebenso wie der Produktionslauf.
- Bei Ausstieg oder Verbindungsverlust wird die Runde abgebrochen. Neubeitritt startet keinen gespeicherten Spielstand. Ein Raum ohne Spieler verschwindet.
- Die Karte verwendet ebene Kollisionen und kontrollierte Flugkurven. Eine vollständige Ragdoll-Physik, Höhenwege, Wiederbelebung und zeitliche Rückrechnung von Treffern bei hoher Latenz fehlen.
- Der Test über zwei physische Rechner, ein öffentlicher Serverbetrieb, vier gleichzeitige Spieler und eine Messung mit Gaming-GPU sind offen. Die Cloud-Vorschau ist eine persönliche, zeitlich begrenzte Testmöglichkeit.
