# Himmelsflut · Aschenstadt

**Überlebe fünf Wellen zwischen Aschenhof und Windhof.** Solo und Koop mit bis zu vier Personen starten am Busdepot. Am Ende jeder Welle bleiben zehn Sekunden für Käufe und einen Positionswechsel. Die Wellen umfassen 30, 60, 120, 240 und 480 Gegner. Wer noch steht, erhält bis zu 25 Lebenspunkte zurück. Gefallene Teammitglieder kehren in der Wellenpause mit voller Gesundheit und ihren Käufen bei der Gruppe zurück. Fällt das ganze Team, ist der Run vorbei. **X** wirft eine Granate. Jede Welle beginnt mit zwei Granaten pro Spieler. In Welle fünf kommt der Eisenrichter.

In Ashen Valley ist **F** für Almighty Push reserviert. Nach einer abgeschlossenen Welle mit genügend XP wählst du eine von drei Karten. **K** öffnet die Belegung für Rechtsklick, **Q** und **E**. Wähle eine freigeschaltete Kraft oder einen Eintrag in der Reserve und anschließend den Zielplatz. Die Welle läuft dabei weiter.

| Kraft | Wirkung | Energie | Abklingzeit |
| --- | --- | ---: | ---: |
| Blitzkette | Bis zu sechs Ziele in Sichtweite. Kettenreaktion erhöht das Limit auf acht. Überladung erhöht Folgeschaden um 30 %. | 28 | 3,67 s |
| Flammenwelle | Feuerfächer bis 11 m. Höllenfeuer verlängert den Brand von drei auf fünf Sekunden. Flammenübertragung entzündet je einen weiteren Gegner. | 32 | 4,5 s |

Die Karte **Gewitterkern** setzt Blitzkette und Schwarzes Loch voraus. Sie lässt elektrische Entladungen durch die gefangenen Gegner laufen. Mit Flammenwelle kann die Karte **Inferno-Stoß** erscheinen. Sie verstärkt den Rückstoß von F und entzündet getroffene Gegner.

Ab Welle vier taucht der **Aschenmagier** auf. Verlasse die markierte Fläche, bevor der Feuerball einschlägt oder der Boden aufbricht. Die Barriere kannst du an beiden Enden umlaufen. Mit F kannst du den Magier beim Ausholen unterbrechen. Er ist gegen Feuer widerstandsfähig.

Du startest mit Katana und Pistole. **1** zieht das Katana, **2** die aktuelle Schusswaffe. Der Waffenstand liegt vor dem Tor auf der linken Seite. Ein Kauf ersetzt deine bisherige Schusswaffe. Der Munitionsvorrat gilt pro Waffe für die ganze Partie.

| Ort | Taste | Flutmarken | Wirkung |
| --- | --- | ---: | --- |
| Waffenstand | G | 700 | Schrotflinte |
| Waffenstand | B | 1.100 | Sturmgewehr |
| Waffenstand | H | 1.500 | Maschinengewehr, 80 Schuss |
| Altstadttor | G | 950 | Öffnet den Weg zum Altmarkt für das gesamte Team |
| Titanherz am Altmarkt | G | 1.200 | Heilt dich und erhöht dein maximales Leben auf 150 |

Jeder Abschuss bringt je nach Gegner 100 bis 1.500 Flutmarken. Ein tödlicher Kopftreffer bringt weitere 35. Wer beim Ausschalten geholfen hat, bekommt 60 % des Grundwerts. Dazu kommen für alle pro Welle 350 plus 50 mal die Wellennummer. Die Revanche setzt Guthaben, Ausrüstung, Tor und Titanherz zurück.

Im Altmarkt führen Gassen zwischen sechs Häusern zu Marktständen, einem Brunnen und einem erhöhten Weg. Am Brunnen teilt sich die Straße. Links geht es über den gedeckten Nordsteg, rechts durch Stollen 07. Beide Wege führen zum Windhof. Die Scheune hat vorne und hinten ein offenes Tor. Die glühenden Risse im Asphalt sind rein optisch.

[Abnahme der fünf Wellen](docs/ashen-survival-m1.md) · [Übersicht und Spielbilder](docs/aschenhof.md) · [Abendrot](http://localhost:3014/?look=a) · [Mondlicht](http://localhost:3014/?look=b)

![Vom Nordkai zum Windhof](docs/nordkai.jpg)

## Lokal starten

Du brauchst Node.js ab 22.12, npm und einen aktuellen Desktop-Browser mit WebGL 2, Maus und Tastatur. Für einen frischen Checkout im Terminal ausführen.

```sh
git clone --branch feature/ashen-overland https://github.com/Codebreakerrr2/Multiplayer_Platform.git
cd Multiplayer_Platform
npm ci
npm run dev
```

Im vorhandenen Checkout genügen auf diesem Branch die letzten beiden Befehle. Öffne [localhost auf Port 3014](http://localhost:3014) und wähle **Solo starten**. Vite liefert den Babylon.js-Client aus. Der Colyseus-Server läuft im selben Prozess. Auch Solo benötigt diesen Server. Starte lokal nur einen Entwicklungsserver gleichzeitig, da Vite einen eigenen WebSocket-Port belegt. Nach Serveränderungen den Prozess neu starten.

## Der erste Versuch

Lass die erste Gruppe ein Stück herankommen. Zieh sie mit der **rechten Maustaste** zusammen. Klicke für jeden Schlag einmal links. Auf Querschnitt, Konter und Diagonalschnitt folgen Wirbelhieb, Aufwärtsschnitt und der schwere Abschluss. Im Testmodus erreichst du die **Klingenprobe** mit viermal **T**. Geh nach dem Wirbel einen Schritt vor, um die zweite Reihe zu treffen. **N** stellt die Gruppe neu auf. Der erste Treffer lässt Gegner zusammenzucken, der zweite bringt sie aus dem Gleichgewicht. Ein [tödlicher Katana-Treffer](docs/katana-v1.md) trennt den Oberkörper diagonal ab. Sobald ein Läufer ausholt, halte eine Richtung und drücke **C**. Richte die Kamera auf die nächste Gruppe und drücke **E** für den [Dimensionsschnitt](docs/dimensionsschnitt.mp4). Die Umgebung verschiebt sich auf beiden Seiten der leuchtenden Risse. Tödliche Treffer trennen den Oberkörper diagonal ab. Du kannst dabei weiterlaufen.

| Eingabe | Aktion | Energie | Wieder bereit nach |
| --- | --- | ---: | ---: |
| Maus und WASD | Umsehen und relativ zur Kamera laufen | – | – |
| V + WASD | Gehen mit 1,73 m/s | – | – |
| Shift + WASD | Sprint bis 9,5 m/s, Übergang in den Ninja-Sprint | – | – |
| Leertaste | Springen, in der Luft erneut drücken für den Doppelsprung. Mit WASD nachsteuern | – | bei Bodenkontakt |
| Strg links oder C | Dash in Bewegungsrichtung, im Stand nach vorn | 0 | 1,2 s |
| Linksklick | Katana, sechs Schläge am Boden oder ein eigener Luftschnitt im Sprung | 0 | je nach Schlag |
| Rechtsklick | **Sog** zieht Gegner aus bis zu 13 m vor dir zusammen | 12 | 2,5 s |
| F | **Stoß** bis 8 m, zum Wiederholen halten | 0 | 0,87 s |
| Q | **Tiefpunkt** bis 12 m entfernt, mit Blick zum Boden näher platzieren | 38 | 8 s |
| E | **Raumriss** führt den Dimensionsschnitt durch eine 3,7 m breite Bahn bis 16 m weit | 22 | 3,1 s |
| Esc | Maus lösen, weiterspielen oder verlassen. Die Welle läuft weiter. | – | – |

**C** ist bei Vorwärtsbewegung die verlässlichere Wahl, weil manche Browser Strg+W zum Schließen des Tabs reservieren. Ein Dash kann einen laufenden Katanaschwung vor dem Treffer abbrechen. Die Anzeige am unteren Rand zeigt Kombostufe und Abklingzeiten. Ein roter Pfeil warnt vor Gegnern außerhalb des Blickfelds.

Jede Figur startet mit 100 Leben und 100 Energie. Pro Sekunde kommen zehn Energie zurück. Katana-Treffer erstatten bis zu zehn Punkte pro Schlag, Stoß, Sog und Raumriss bis zu zwölf pro Einsatz. [Tiefpunkt V3](docs/ascension.md) lädt 0,7 Sekunden an der linken Hand. Der Kern bewegt sich nach vorne und steigt 14 m auf. Bis zum Kollaps erfasst er alle freien Gegner mit Sicht zum Kern bis zu 10 m entlang beider Seiten seiner Flugbahn. Du behältst die Kontrolle über die Kamera. Drei Sekunden nach dem Loslassen kollabiert der Kern und schleudert sie nach außen. [Gameplay mit Ton](docs/ascension/gameplay.mp4)

### Rundweg durch Aschenstadt

[Route mit Bildern und Testablauf](docs/aschenhof.md)

Unter **Optionen** stellst du Lautstärke, Mausempfindlichkeit und 3D-Auflösung ein. Die Automatik begrenzt auf erkannten Software-Renderern die Pixelzahl stärker. Wenn die Mausfreigabe des Browsers blockiert ist, klicke **Weiterspielen** und drehe die Kamera mit gedrücktem Mausrad.

## Koop mit zwei bis vier Spielern

1. Alle öffnen dieselbe Spieladresse. Im lokalen Netz funktioniert die LAN-Adresse des Rechners mit dem Server und Port 3014, sofern die Firewall dies zulässt. Auf jedem Rechner verweist `localhost` auf das eigene Gerät.
2. Wähle **Koop-Raum erstellen**. Teile den Link oder den zehnstelligen Code. Mit **Raum beitreten** können bis zu drei andere Spieler den Code eingeben.
3. Wartet, bis die Lobby alle gewünschten Plätze zeigt. Sobald alle Anwesenden **Bereit machen** gewählt haben, startet das Spiel ab zwei Personen. Neue Beitritte sind während der Runde gesperrt.
4. Plätze S1 bis S4 behalten ihre Farben während der Partie. Wer ausscheidet, sieht einem lebenden Teammitglied zu. Die übrigen Spieler können weiterspielen, solange mindestens zwei verbunden sind. Bleibt nur eine Person übrig, öffnet sich die Lobby wieder mit demselben Code.
5. Für die **Revanche** stimmen wieder alle zu. Der Vierer-Browsertest läuft mit `npm run test:squad` gegen den lokalen Spielserver. `node --import tsx test/horde.ts --squad` prüft alle fünf Wellen mit vier simulierten Spielern und automatisierten Abschüssen.

## Über das Internet bereitstellen

Auf einem für alle erreichbaren Node-Host im Projektverzeichnis ausführen.

```sh
npm ci --include=dev
npm run build
npm start
```

Der Server lauscht auf `0.0.0.0` und dem Port aus `PORT` (Standard 3014). Eine dauerhaft laufende Instanz liefert die gebaute Webseite, das Matchmaking und WebSockets an derselben Adresse aus. Statisches Hosting allein reicht dafür nicht. Ein HTTPS-Reverse-Proxy muss alle Pfade einschließlich `/matchmake/` weiterleiten und WebSocket-Upgrades erlauben. Beispiel für Caddy mit eigener Domain und lokalem Spielserver.

```caddyfile
spiel.example.org {
    reverse_proxy 127.0.0.1:3014
}
```

Die Domain muss auf den Host zeigen. Für Caddy müssen die öffentlichen Ports 80 und 443 erreichbar sein. Den internen Spielport auf dem Host belassen. `/__healthcheck` sollte `OK` liefern. Beide Spieler öffnen die HTTPS-Adresse, damit auch der Einladungslink auf diesen Host verweist. Der Client verwendet dann WSS.

## Technik und aktueller Stand

- Der Colyseus-Server simuliert mit 30 Schritten und verschickt 15 Zustände pro Sekunde. Er entscheidet über Bewegung, Treffer, Gegner, Leben, Energie, Abklingzeiten und Runde. Der Client sagt auch Sprung und Dash voraus, gleicht offene Eingaben ab und interpoliert fremde Figuren. Kamera, Skelett, Partikel, Licht und räumliches Audio laufen lokal in Babylon.js.
- [Leveldaten](shared/level.ts) und [Bewegung](shared/game.ts) verbinden Gelände, Kollisionen und Navigation. Die [Cartoon Engine](docs/cartoon-engine.md) liefert Farben, Laufparameter und Maße. Figuren, Katana, Halle und Wrack sind eigene 3D-Modelle. Die 50 lokalen Tondateien verwenden [externe CC0-Quellen](ASSET_CREDITS.md).
- [Der Testbericht der vorherigen Fassung](docs/testbericht.md) dokumentiert 33 Tests, eine aufgezeichnete Spielsequenz, zwei SDK-Clients, Koop in zwei Chromium-Prozessen, eine vollständige Solo-Runde und Messwerte. Für den nächsten Spieltest bleiben insbesondere Hardware mit dedizierter GPU, zwei unabhängige Internetanschlüsse und die Beurteilung von Eingabegefühl und Klang durch Menschen offen.
- Das Spiel umfasst einen befestigten Friedhof mit zwei Außenhöfen, zwei Gegnertypen und bis zu 16 Gegner allein oder 22 im klassischen Koop. Die Kollisionen folgen vereinfachten Grundrissen. Es gibt keinen Doppelsprung, kein Luftkampfsystem, keine Wiederbelebung und keine rückwirkende Trefferberechnung. Räume leben im Arbeitsspeicher. Alte Clients müssen nach dem Serverwechsel neu laden.

## Ausgangsmaterial

[Ursprünglicher Entwurf](Himmelsflut.md) · [Konzeptheft](Himmelsflut.pdf) · [Kartenplan](Kartenplan.svg) · [Konzeptbild](Anleger-7.png)

Die Entwürfe beschreiben auch Mechaniken des älteren Ego-Prototyps. Für die Spielregeln dieses Branches gelten die oben aufgeführten Kräfte.
