# Himmelsflut · Anleger 7

**60 Sekunden gegen die Flut.** Spiele allein oder zu zweit im PC-Browser. Über dem Hafen hängt ein zweites Meer. Zwischen Kiosk, Sperren und Reling verfolgen dich ertrunkene Hafenarbeiter und schnelle Springer. Überlebe drei zunehmend dichte Angriffswellen und übertriff deinen letzten Versuch.

![Die Heldin bündelt mehrere Gegner mit Tiefpunkt unter dem schwebenden Kutter.](docs/rework/tiefpunkt.jpg)

[Spielansicht](docs/rework/anleger.jpg) · [Sog](docs/rework/sog.jpg) · [Stoß](docs/rework/stoss.jpg) · [Raumriss](docs/rework/raumriss.jpg) · [Blick über den Hafen](docs/rework/luvhafen.jpg) · [Testbericht](docs/testbericht.md) · [Quellen und Lizenzen](ASSET_CREDITS.md)

## Lokal starten

Du brauchst Node.js ab 22.12, npm und einen aktuellen Desktop-Browser mit WebGL 2, Maus und Tastatur. Für einen frischen Checkout im Terminal ausführen.

```sh
git clone --branch rework/anime-survival https://github.com/Codebreakerrr2/Multiplayer_Platform.git
cd Multiplayer_Platform
npm ci
npm run dev
```

Im vorhandenen Checkout genügen auf diesem Branch die letzten beiden Befehle. Öffne [localhost auf Port 3000](http://localhost:3000) und wähle **Solo starten**. Vite liefert den Babylon.js-Client aus. Der Colyseus-Server läuft im selben Prozess. Auch Solo benötigt diesen Server. Starte lokal nur einen Entwicklungsserver gleichzeitig, da Vite einen eigenen WebSocket-Port belegt. Nach Serveränderungen den Prozess neu starten.

## Der erste Versuch

Drücke **rechts**, wenn die erste Gruppe auf dich zuläuft. Warte, bis sie sich unmittelbar vor dir sammelt. Drücke **links**, um die Gegner wegzuschleudern. Ziele beim nächsten Stoß auf eine feste Wand, damit der Aufprall zusätzlichen Schaden verursacht. Mit **E** triffst du eine ganze Reihe. Mit **Q** hältst du eine zweite Gruppe fest. Die roten Läufer springen in ihre beim Ausholen gewählte Richtung. Ein seitlicher Dash bringt dich aus ihrer Bahn.

| Eingabe | Aktion | Energie | Wieder bereit nach |
| --- | --- | ---: | ---: |
| Maus und WASD | Frei umsehen und relativ zur Kamera laufen | – | – |
| Umschalt halten | Sprinten | – | – |
| Leertaste | 4,32 m Dash in Bewegungsrichtung, im Stand nach vorn | 0 | 1,4 s |
| Linke Maustaste | **Stoß** bis 8 m. Gedrückt halten für weitere Stöße. | 0 | 0,87 s |
| Rechte Maustaste | **Sog** zieht Gegner aus bis zu 13 m vor dir zusammen. | 12 | 2,5 s |
| Q | **Tiefpunkt** bis 12 m entfernt. Blick zum Boden setzt den Kern näher. | 38 | 8 s |
| E | **Raumriss** schneidet eine 3,7 m breite Bahn bis 16 m weit. | 22 | 3,1 s |
| Esc | Maus lösen, weiterspielen oder verlassen. Der Timer läuft weiter. | – | – |

Jede Figur startet mit 100 Leben und 100 Energie. Pro Sekunde kommen zehn Energie zurück. Stoß, Sog und Raumriss erstatten drei Punkte pro getroffenem Gegner, maximal zwölf pro Einsatz. Tiefpunkt erfasst drei Sekunden lang bis zu zehn Gegner im Umkreis von 5,5 m. Dann kollabiert er und schleudert sie nach außen. Der Kiosk und beide Sperren blockieren Kräfte und Bewegung. Ein roter Pfeil warnt vor nahen Gegnern außerhalb der Blickrichtung.

Unter **Optionen** stellst du Lautstärke, Mausempfindlichkeit und 3D-Auflösung ein. Die Automatik begrenzt auf erkannten Software-Renderern die Pixelzahl stärker. Wenn die Mausfreigabe des Browsers blockiert ist, klicke **Weiterspielen** und drehe die Kamera mit gedrücktem Mausrad. Der Browser speichert den besten Solo- und Koop-Versuch getrennt. Zuerst zählt Überlebenszeit, bei Gleichstand die Zahl besiegter Gegner.

## Zu zweit spielen

1. Beide öffnen dieselbe erreichbare Spieladresse. Im lokalen Netz geht das über die LAN-Adresse des Rechners mit dem Server und Port 3000, sofern die Firewall dies zulässt. Auf zwei Rechnern führt `localhost` jeweils zum eigenen Rechner.
2. Wähle **Koop-Raum erstellen** und **Link kopieren**. Dein Partner öffnet den Link. Alternativ gibt er unter **Raum beitreten** den zehnstelligen Code ein. Der Raum ist ungelistet. Wer den Code kennt, kann den freien Platz belegen.
3. Sobald die Szene geladen ist, klicken beide **Bereit machen**. Die eigene Figur trägt Orange, der Partner Türkis. Wer ausscheidet, sieht dem anderen zu. Es reicht, wenn eine Person die Minute überlebt.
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

## Technik und Umfang

- TypeScript und Colyseus simulieren mit 30 Schritten und senden 15 Zustände pro Sekunde. Eingaben enthalten Bewegung, Blick und gewünschte Aktionen. Der Server entscheidet über Treffer, Bewegung, Gegner, Energie, Abklingzeiten und Runde. Der Client sagt eigene Schritte und Dash voraus, gleicht sie mit Bestätigungen ab und interpoliert fremde Figuren. Kamera, Animation, Licht, Partikel und räumliches Audio laufen lokal.
- Die [Cartoon Engine](docs/cartoon-engine.md) liefert Farben, Laufparameter und Maße über vier versionierte Manifeste. Die frei drehbaren Modelle, Gelenke und Hafengeometrie entstehen in Babylon.js. Vier Tonquellen stammen aus der dortigen Bibliothek. Der Build benötigt keinen Zugriff auf das Filmprojekt.
- Der Prototyp umfasst eine ebene Arena, zwei Gegnertypen, höchstens 16 Gegner allein oder 22 zu zweit und drei Kraftarten mit vier Aktionen. Vierergruppen, weitere Kräfte, Wiederbelebung und ein Steam-Client bleiben offen. Räume leben im Arbeitsspeicher. Es gibt keine Konten, fortsetzbaren Sitzungen oder rückwirkende Trefferberechnung bei hoher Latenz.
- [Testbericht und Messwerte](docs/testbericht.md) dokumentieren Build, 20 Tests, zwei SDK-Clients, getrennte Chromium-Prozesse, Audio und die Sichtprüfung der Spielaufnahmen. Ein menschlicher Spiel- und Hörtest, ein Test auf einem Gaming-PC und zwei physische Rechner über getrennte Internetanschlüsse stehen aus.

## Ausgangsmaterial

[Ursprünglicher Entwurf](Himmelsflut.md) · [Konzeptheft](Himmelsflut.pdf) · [Kartenplan](Kartenplan.svg) · [Konzeptbild](Anleger-7.png)

Die Entwürfe beschreiben auch Mechaniken des älteren Ego-Prototyps. Für die Spielregeln dieses Branches gelten die oben aufgeführten Kräfte.
