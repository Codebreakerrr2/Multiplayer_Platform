# Himmelsflut

**Anleger 7 · Online-Koop für zwei Personen im PC-Browser**

Über Luvhafen hängt das Meer kopfüber am Himmel. Verteidigt gemeinsam den Anleger gegen eine Welle von 18 Treibern. Beide haben den Impulsgeber Takt und die Gravitationskraft Tiefpunkt. Ihr könnt den Kiosk umrunden, um der Horde auszuweichen, oder die Gegner im Sog bündeln.

![Spielansicht mit Tiefpunkt, zwei Treibern und dem Leuchtturm am Kai](docs/anleger-7-spiel.jpg)

## Lokal starten

Du brauchst Node.js ab 22.12, npm und einen aktuellen PC-Browser mit WebGL 2, Maus und Tastatur. Getestet mit Node 24 und Chromium. Führe die Befehle im Projektverzeichnis aus.

```sh
npm ci
npm run dev
```

Öffne [localhost auf Port 3000](http://localhost:3000). Ein Prozess startet den Colyseus-Server und liefert den Babylon.js-Client über Vite aus. Für einen Kurztest auf einem Rechner eignen sich zwei Browserfenster. Nur das aktive Fenster empfängt die Maus. Bei Änderungen am Server den Prozess neu starten, bei Client-Änderungen die Seite neu laden.

## Gemeinsam spielen

1. Beide öffnen dieselbe Spieladresse. Auf zwei Rechnern muss das eine für beide erreichbare Adresse sein. `localhost` verweist jeweils auf den eigenen Rechner.
2. Eine Person klickt auf **Raum erstellen** und dann auf **Link kopieren**. Die andere öffnet den Link. Alternativ lässt sich unter **Raum beitreten** der zehnstellige Code eingeben. Im lokalen Netz geht das auch ohne Zwischenablage über die LAN-Adresse des Servers, sofern die Firewall den Zugriff zulässt.
3. Sobald die Szene geladen ist, klicken beide auf **Bereit machen**. Die Welle beginnt nach der zweiten Bestätigung. Der Raum ist nicht gelistet. Wer den Code kennt, kann einen freien Platz belegen.
4. Wer ausscheidet, schaut dem Partner zu. Wenn beide fallen oder die Welle geschafft ist, wählen beide **Revanche**. Die nächste Runde startet im selben Raum mit zurückgesetzten Werten.
5. Bei einem Abbruch endet der Versuch. Die verbleibende Person wartet in der Lobby. Die andere kann mit demselben Link erneut beitreten. Wenn beide gehen, wird der Raum gelöscht.

| Eingabe | Aktion |
| --- | --- |
| Maus, W A S D | Umsehen und bewegen |
| Umschalt halten | Sprinten |
| Linke Maustaste | Takt abfeuern, für mehrere Impulse gedrückt halten |
| R | Nachladen, auch bei leerer Anzeige |
| Q halten und loslassen | Zielkreis anzeigen und Tiefpunkt auslösen. Blick zum Boden verkürzt die Reichweite. |
| Esc | Maus freigeben. Die Online-Partie läuft weiter. Mit **Weiterspielen** zurückkehren. |

Falls der Browser die Maus nicht einfangen kann, funktioniert der Blick mit gedrückter rechter Maustaste. Empfindlichkeit und Lautstärke lassen sich in den Optionen ändern.

**Tiefpunkt** kostet 40 Energie und ist nach 14 Sekunden wieder verfügbar, sofern genug Energie vorhanden ist. Ihr startet mit je 40 von 100. Bestätigte Treffer geben 5 Punkte, höchstens zweimal pro Sekunde. Der Kern lässt sich bis zu 12 Meter entfernt platzieren. Er zieht drei Sekunden lang bis zu acht sichtbare Gegner im Umkreis von fünf Metern an. Hindernisse blockieren den Sog.

## Über das Internet bereitstellen

Auf einem erreichbaren Node-Host im Projektverzeichnis ausführen. Für den Build werden auch die Entwicklungsabhängigkeiten benötigt.

```sh
npm ci --include=dev
npm run build
npm start
```

Der Server lauscht auf `0.0.0.0` und dem Port aus `PORT` (Standard 3000). Eine dauerhaft laufende Instanz genügt. Sie liefert `dist/`, die Raumvermittlung und WebSockets über dieselbe Adresse aus. Der Client wählt je nach Adresse WS oder WSS. Reines statisches Hosting reicht dafür nicht.

Ein möglicher Aufbau ist ein Server mit eigener Domain und Caddy als HTTPS-Proxy. Die Domain muss auf den Host zeigen, Port 80 und 443 müssen erreichbar sein. Den Namen im folgenden Caddyfile durch die eigene Domain ersetzen und den internen Spielport auf dem Host belassen.

```caddyfile
spiel.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

Bei einem anderen Reverse Proxy alle Pfade einschließlich `/matchmake/` weiterleiten und WebSocket-Upgrades zulassen. Ein Aufruf von `/__healthcheck` sollte `OK` liefern. Beide Spieler öffnen anschließend die HTTPS-Adresse. Wer den Raum auf einer lokalen Adresse erstellt, kopiert auch diese lokale Adresse in den Link. Den Entwicklungsserver nur lokal benutzen.

## Was bereits geprüft wurde

| Prüfung | Ergebnis |
| --- | --- |
| `npm run build` | TypeScript-Prüfung und Produktionsbuild erfolgreich. Die 3D-Szene wird beim Raumbeitritt nachgeladen. Vite meldet dafür einen großen JavaScript-Block. |
| `npm test` | 11 Tests bestanden. Unter anderem Kollision, Gegnerwege, Treffer und Tod, Energie, Soggrenzen, ungültige Eingaben, Bewegungsvorhersage, Interpolation, Sieg, Niederlage und Neustart. |
| `npm run test:online` | Zwei unabhängige Colyseus-Clients bestätigten übereinstimmende Zustände und Treffer, identische Gegner im Sog, Nachladen, Neustart nach beiden Stimmen, Abbruch und Wiederbeitritt. Freie Suche und dritter Beitritt wurden abgewiesen. |
| `npm run test:browser` | Zwei getrennte Chromium-Prozesse auf demselben Rechner. Ungültiger und gültiger Code, Einladungslink, Abbruch vor dem Start, Tiefpunkt, Abschuss, Nachladen, Niederlage, Revanche und Partnerverlust geprüft. |
| Lokaler HTTPS-Proxy | Zusätzlicher Durchlauf über WSS mit künstlicher Verzögerung von 50 ms pro Richtung. SDK-Test und Browserablauf erfolgreich. |

Für die beiden Integrationstests muss der Server laufen. Standardziel ist `http://127.0.0.1:3000`. Bei einem anderen Ziel die Adresse anhängen, etwa `npm run test:online -- https://spiel.example.org`. Der Browsertest verwendet installiertes Chrome. Für Chromium unter Linux beispielsweise `CHROMIUM_PATH=/usr/bin/chromium npm run test:browser` verwenden. Jeder Test erstellt einen eigenen Raum.

**Noch offen** ist der Praxistest an zwei physischen PCs mit getrennten Internetanschlüssen. Die lokalen Tests liefern keine Aussage über reale Paketverluste, das Spielgefühl bei hoher Latenz oder die Bildrate auf Zielhardware. Für die Abnahme beide Perspektiven beim selben Sog und Abschuss vergleichen, danach eine Niederlage, Revanche und einen Verbindungsabbruch durchspielen.

## Technische Grenzen dieses Meilensteins

- Der Server simuliert mit 30 Schritten pro Sekunde und sendet 15 Zustände pro Sekunde. Er prüft Bewegung und Treffer und verwaltet Schaden, Gegner, Energie und Kräfte. Die Clients berechnen die eigene Bewegung voraus und spielen nach einem Abgleich nur unbestätigte Eingaben nach. Andere Figuren werden zwischen gepufferten Zuständen interpoliert. Licht, Partikel und Ton entstehen lokal.
- Treffer nutzen die aktuelle Serverposition der Gegner. Eine zeitliche Rückrechnung bei hoher Latenz fehlt noch. Die Simulation nutzt eine ebene Karte mit festen Hindernissen.
- Zwei Plätze, eine Welle, maximal zehn gleichzeitig aktive Treiber. Räume existieren im Arbeitsspeicher. Es gibt keine Konten, fortsetzbaren Sitzungen oder automatische Wiederverbindung.
- Die Gepäckhalle bleibt geschlossen. Wiederbelebung, weitere Wellen, Brandlinie und Kesselschlag sind noch nicht umgesetzt.

## Entwurf und Referenzen

[Spielentwurf](Himmelsflut.md) · [Konzeptheft](Himmelsflut.pdf) · [Kartenplan](Kartenplan.svg) · [KI-generiertes Konzeptbild](Anleger-7.png)
