# Himmelsflut · Flutbruch

**60 Sekunden am zerstörten Fährterminal.** Überlebe allein oder zu zweit drei Angriffswellen. Vom erhöhten Steg siehst du die ganze Gruppe. In der Lagerhalle kannst du Gegner durch einen der vier Zugänge auf eine Linie ziehen. Wenn dir ein Läufer den Weg abschneidet, spring über die Kante oder weiche seitlich aus.

## Zwei Lichtstimmungen

Im Hauptmenü wählst du vor der Partie **A · Abendrot** oder **B · Mondlicht**. Die Auswahl bleibt in deinem Browser gespeichert. Beim ersten Start ist Abendrot aktiv. Beide Spieler können im selben Koop-Raum unterschiedliche Varianten nutzen. Die Auswahl ändert weder Gelände und Kollisionen noch die Spielregeln.

[Interaktiver Bildvergleich auf dem laufenden lokalen Server](http://localhost:3000/licht/index.html) · [Mit Abendrot starten](http://localhost:3000/?look=a) · [Mit Mondlicht starten](http://localhost:3000/?look=b)

| A · Abendrot | B · Mondlicht |
| --- | --- |
| [![Steg, Fährhalle und Wrack im warmen Gegenlicht](public/licht/abendrot.jpg)](public/licht/abendrot.jpg) | [![Fährterminal unter violettgrauem Himmelsmeer](public/licht/mondlicht.jpg)](public/licht/mondlicht.jpg) |
| Holz, Rost und Beton sind am Vorplatz besser zu unterscheiden. Die Lampen spiegeln sich in den Rissen und Pfützen. | Die kühlen Schatten betonen den roten Schal und die Silhouette der Spielfigur. Nasser Stein und Stahl liegen farblich näher zusammen. |
| [![Tiefpunkt zieht die erste Gruppe zusammen](public/licht/abendrot-tiefpunkt.jpg)](public/licht/abendrot-tiefpunkt.jpg) | [![Tiefpunkt unter kaltem Licht](public/licht/mondlicht-tiefpunkt.jpg)](public/licht/mondlicht-tiefpunkt.jpg) |
| Das Cyan des Sogs fällt vor dem rostbraunen Kai sofort auf. Deshalb ist A die Empfehlung für Kämpfe. | Das warme Licht an der Halle hebt sich deutlicher von der Umgebung ab. Die violetten Bahnen um den Kern sind vor dem Himmel dezenter. |

[Himmelsmeer in A](public/licht/abendrot-himmel.jpg) · [Himmelsmeer in B](public/licht/mondlicht-himmel.jpg) · [Prüfbericht zu beiden Varianten](docs/licht.md) · [Quellen und Lizenzen](ASSET_CREDITS.md)

Die Aufnahmen und das [Video des früheren Spieltests](docs/flutbruch/abnahme.mp4) im [Testbericht zu Flutbruch 0.3](docs/testbericht.md) zeigen die vorherige Gestaltung.

## Animationen und Bewegungen

Diese Integration verbindet den düsteren Art-Rework mit den neuen Bewegungs- und Zombieanimationen.

[Gameplay der Bewegungsfassung](docs/bewegung/gameplay.mp4) · [Seitenansicht](docs/bewegung/seite.mp4) · [Animationsanalyse und Tests](docs/bewegung.md) · [Lizenzen](ASSET_CREDITS.md)

Die importierten CC0-Clips, das Fußkontakt-System und die Katana-Bewegungen stammen aus `feature/flutbruch-motion`. Die Lichtvarianten, Materialien, Schatten und sechs unterschiedlichen Zombie-Outfits stammen aus `feature/flutbruch-art`.

Der [Integrationsbericht](docs/integration.md) dokumentiert die Fehlerkorrekturen, den getesteten Produktionsbuild und beide Lichtstimmungen im [aktuellen Gameplayvideo](docs/integration/gameplay.mp4). Die früheren Berichte zeigen die getrennten Feature-Branches.

## Lokal starten

Du brauchst Node.js ab 22.12, npm und einen aktuellen Desktop-Browser mit WebGL 2, Maus und Tastatur. Für einen frischen Checkout im Terminal ausführen.

```sh
git clone --branch integration/flutbruch-art-motion https://github.com/Codebreakerrr2/Multiplayer_Platform.git
cd Multiplayer_Platform
npm ci
npm run dev
```

Im vorhandenen Checkout genügen auf diesem Branch die letzten beiden Befehle. Öffne [localhost auf Port 3000](http://localhost:3000) und wähle **Solo starten**. Vite liefert den Babylon.js-Client aus. Der Colyseus-Server läuft im selben Prozess. Auch Solo benötigt diesen Server. Starte lokal nur einen Entwicklungsserver gleichzeitig, da Vite einen eigenen WebSocket-Port belegt. Nach Serveränderungen den Prozess neu starten.

## Der erste Versuch

Lass die erste Gruppe ein Stück herankommen. Zieh sie mit der **rechten Maustaste** zusammen. Klicke **dreimal links**. Der dritte Schnitt schleudert die Gegner zurück. Sobald ein Läufer ausholt, halte eine Richtung und drücke **C**. Richte die Kamera auf die nächste Gruppe und drücke **E** für den Dimensionsschnitt. Du kannst dabei weiterlaufen.

| Eingabe | Aktion | Energie | Wieder bereit nach |
| --- | --- | ---: | ---: |
| Maus und WASD | Umsehen und relativ zur Kamera laufen | – | – |
| V + WASD | Gehen mit 1,73 m/s | – | – |
| Shift + WASD | Sprint bis 9,5 m/s, Übergang in den Ninja-Sprint | – | – |
| Leertaste | Springen, in der Luft mit WASD nachsteuern | – | bei Bodenkontakt |
| Strg links oder C | Dash in Bewegungsrichtung, im Stand nach vorn | 0 | 1,2 s |
| Linksklick | Katana, bis zu drei schnelle Klicks pro Kombo | 0 | je nach Schlag |
| Rechtsklick | **Sog** zieht Gegner aus bis zu 13 m vor dir zusammen | 12 | 2,5 s |
| F | **Stoß** bis 8 m, zum Wiederholen halten | 0 | 0,87 s |
| Q | **Tiefpunkt** bis 12 m entfernt, mit Blick zum Boden näher platzieren | 38 | 8 s |
| E | **Raumriss** führt den Dimensionsschnitt durch eine 3,7 m breite Bahn bis 16 m weit | 22 | 3,1 s |
| Esc | Maus lösen, weiterspielen oder verlassen. Der Timer läuft weiter. | – | – |

**C** ist bei Vorwärtsbewegung die verlässlichere Wahl, weil manche Browser Strg+W zum Schließen des Tabs reservieren. Ein Dash kann einen laufenden Katanaschwung vor dem Treffer abbrechen. Die Anzeige am unteren Rand zeigt Kombostufe und Abklingzeiten. Ein roter Pfeil warnt vor Gegnern außerhalb des Blickfelds.

Jede Figur startet mit 100 Leben und 100 Energie. Pro Sekunde kommen zehn Energie zurück. Katana-Treffer erstatten bis zu zehn Punkte pro Schlag, Stoß, Sog und Raumriss bis zu zwölf pro Einsatz. Tiefpunkt erfasst drei Sekunden lang bis zu zehn Gegner im Umkreis von 5,5 m. Dann kollabiert er und schleudert sie nach außen. Ein harter Aufprall an einer Wand verursacht zusätzlichen Schaden.

### Zwei Wege durch den Terminal

- **Am Wasser** führt vom Start links ein Sprung auf den 1,35 m hohen Steg. Lauf zum Wrack, nimm die Rampe zurück auf den Vorplatz und kehre zwischen Halle und Steg zurück. Über die andere Seite erreichst du den überfluteten Kai. Beide Rampen sind auch für Gegner passierbar.
- **An der Halle** führt vom Start rechts ein Seiteneingang zwischen die Stahlträger. Lauf an der Fracht vorbei zum gegenüberliegenden Ausgang und außen über den Vorplatz zurück. Zwei große Öffnungen zur Platzseite verkürzen den Weg, falls dir die Gruppe zu nahe kommt.

Unter **Optionen** stellst du Lautstärke, Mausempfindlichkeit und 3D-Auflösung ein. Die Automatik begrenzt auf erkannten Software-Renderern die Pixelzahl stärker. Wenn die Mausfreigabe des Browsers blockiert ist, klicke **Weiterspielen** und drehe die Kamera mit gedrücktem Mausrad. Der Browser speichert den besten Solo- und Koop-Versuch getrennt. Zuerst zählt Überlebenszeit, bei Gleichstand die Zahl besiegter Gegner.

## Zu zweit spielen

1. Beide öffnen dieselbe erreichbare Spieladresse. Im lokalen Netz geht das über die LAN-Adresse des Rechners mit dem Server und Port 3000, sofern die Firewall dies zulässt. Auf zwei Rechnern führt `localhost` jeweils zum eigenen Rechner.
2. Wähle **Koop-Raum erstellen** und **Link kopieren**. Dein Partner öffnet den Link. Alternativ gibt er unter **Raum beitreten** den zehnstelligen Code ein. Der Raum ist ungelistet. Wer den Code kennt, kann den freien Platz belegen.
3. Sobald die Szene geladen ist, klicken beide **Bereit machen**. Deine Figur trägt Karminrot, dein Partner Salbeigrün. Wer ausscheidet, sieht dem anderen zu. Es reicht, wenn eine Person die Minute überlebt.
4. Bei Sieg oder Niederlage wählen beide **Revanche**. Verlässt jemand die Partie oder verliert die Verbindung, endet der Versuch. Solange eine Person in der Lobby bleibt, funktioniert der bisherige Link für den Wiedereinstieg.

## Über das Internet bereitstellen

Auf einem für beide erreichbaren Node-Host im Projektverzeichnis ausführen.

```sh
npm ci --include=dev
npm run build
npm start
```

Der Server lauscht auf `0.0.0.0` und dem Port aus `PORT` (Standard 3000). Eine dauerhaft laufende Instanz liefert die gebaute Webseite, das Matchmaking und WebSockets an derselben Adresse aus. Statisches Hosting allein reicht dafür nicht. Ein HTTPS-Reverse-Proxy muss alle Pfade einschließlich `/matchmake/` weiterleiten und WebSocket-Upgrades erlauben. Beispiel für Caddy mit eigener Domain und lokalem Spielserver.

```caddyfile
spiel.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

Die Domain muss auf den Host zeigen. Für Caddy müssen die öffentlichen Ports 80 und 443 erreichbar sein. Den internen Spielport auf dem Host belassen. `/__healthcheck` sollte `OK` liefern. Beide Spieler öffnen die HTTPS-Adresse, damit auch der Einladungslink auf diesen Host verweist. Der Client verwendet dann WSS.

## Technik und aktueller Stand

- Der Colyseus-Server simuliert mit 30 Schritten und verschickt 15 Zustände pro Sekunde. Er entscheidet über Bewegung, Treffer, Gegner, Leben, Energie, Abklingzeiten und Runde. Der Client sagt auch Sprung und Dash voraus, gleicht offene Eingaben ab und interpoliert fremde Figuren. Kamera, Skelett, Partikel, Licht und räumliches Audio laufen lokal in Babylon.js.
- [Leveldaten](shared/level.ts) und [Bewegung](shared/game.ts) verbinden Gelände, Kollisionen und Navigation. Die [Cartoon Engine](docs/cartoon-engine.md) liefert Farben, Laufparameter und Maße. Figuren, Katana, Halle und Wrack sind eigene 3D-Modelle. Die 48 lokalen Tondateien verwenden [externe CC0-Quellen](ASSET_CREDITS.md).
- [Der Testbericht der vorherigen Fassung](docs/testbericht.md) dokumentiert 33 Tests, eine aufgezeichnete Spielsequenz, zwei SDK-Clients, Koop in zwei Chromium-Prozessen, eine vollständige Solo-Runde und Messwerte. Für den nächsten Spieltest bleiben insbesondere Hardware mit dedizierter GPU, zwei unabhängige Internetanschlüsse und die Beurteilung von Eingabegefühl und Klang durch Menschen offen.
- Das Spiel umfasst eine Arena, zwei Gegnertypen und bis zu 16 Gegner allein oder 22 zu zweit. Die Kollisionen folgen vereinfachten Grundrissen. Das Wasser ist begehbar. Es gibt keinen Doppelsprung, kein Luftkampfsystem, keine Wiederbelebung und keine rückwirkende Trefferberechnung. Räume leben im Arbeitsspeicher. Alte Clients müssen nach dem Serverwechsel neu laden.

## Ausgangsmaterial

[Ursprünglicher Entwurf](Himmelsflut.md) · [Konzeptheft](Himmelsflut.pdf) · [Kartenplan](Kartenplan.svg) · [Konzeptbild](Anleger-7.png)

Die Entwürfe beschreiben auch Mechaniken des älteren Ego-Prototyps. Für die Spielregeln dieses Branches gelten die oben aufgeführten Kräfte.
