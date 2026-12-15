# Himmelsflut · Säurespucker und Eisenrichter

## Spielen

Die normale Runde dauert weiterhin 60 Sekunden. Im ersten Trupp steht ein Säurespucker. Nach sieben Sekunden kommt der Eisenrichter, sofern die Runde noch läuft. Das gilt auch im privaten Zweierraum. Die separate Gruppe mit zehn Zombies unter `/?horde=1` bleibt ein Animationstest ohne Spezialgegner.

### Säurespucker

Solo starten und die erste Gruppe beobachten. Der Spucker zieht den Oberkörper zurück und markiert die aktuelle Position des Spielers. Nach 38 Ticks fliegt ein Geschoss zum festgelegten Ziel. Seitlich ausweichen und beim zweiten Ausholen die rechte Maustaste drücken. Auch ein Stoß während der Vorbereitung unterbricht den Angriff.

Der Zielkreis verschwindet beim Aufprall. Ein animierter Shader zeichnet die unregelmäßige Pfütze auf die Bodenhöhe. 24 Tropfen spritzen nach außen. Der angekündigte Radius von 1,85 Metern gilt vier Sekunden. Einzelne Spritzer außerhalb richten keinen Schaden an. Im Kreis können beim Einschlag 14 und danach alle 15 Ticks 6 Schadenspunkte anfallen. Deckung, Höhe und Unverwundbarkeit werden serverseitig geprüft.

### Eisenrichter

Mit `/?boss=1` eine Runde starten, um den Boss ohne Begleitgegner zu spielen. Das Duell nutzt dieselbe KI und dieselben Trefferregeln. Der Boss hat solo 740 und im Zweierraum 1100 Lebenspunkte. Im Duell endet die Runde nach seiner Todesanimation oder nach Ablauf der Zeit. In der normalen Partie zählt weiterhin das Überleben.

| Angriff | Vorbereitung bei 30 Hz | Ausweichmöglichkeit |
| --- | --- | --- |
| Bodenschlag | 46 Ticks | Kurz vor dem Einschlag springen oder die markierte Fläche verlassen |
| Schwung | 34 Ticks | Mit S und C rückwärts aus dem Bogen dashen |
| Sturm | 33 Ticks | Quer zur markierten Bahn sprinten |

Nach einem verfehlten Angriff ist der Boss 50 Ticks verwundbar und nimmt 35 % mehr Schaden. Kopf und glühende Brustöffnung sind getrennte Trefferzonen. Die Brustöffnung wirkt nur von vorn. Ein Stoß unterbricht die ersten 65 % der Vorbereitung. Der Sog versetzt den Boss kurz. Die Singularität zieht ihn am Boden und lässt seine Angriffe zu. Der Raumriss hat eine eigene starke Reaktion. Beim Tod sinkt er in die Knie und fällt mit dem Hammer um.

## Quellen

Die beiden Figuren, ihre Geometrie, die Spezialposen, der zusätzliche Hammer-Knochen und die Säuredarstellung sind eigene Arbeiten. Die grundlegenden Bewegungsspuren verwenden die [CC0-Bibliothek von Quaternius](https://quaternius.com/packs/universalanimationlibrary.html). [Import und Prüfsummen](bewegung.md) und [Lizenz](licenses/quaternius-cc0.txt) liegen im Repository.

Die Tonspur verwendet bereits eingebundene externe Aufnahmen. Wasser und Schleim stammen von rubberduck, die Stimmen von artisticdude. Für den Eisenrichter kommen die vorhandenen Mischungen für Metallschritte, Aufprall, Schwung und Luftbewegung zum Einsatz. Die [Quellenliste](../ASSET_CREDITS.md) und der [Foley-Bericht](foley.md) dokumentieren Urheber, CC0-Nachweise und Bearbeitungen.

## Abnahme

- Nach Meilenstein 1 bestanden 74 Tests sowie Typecheck, Build und der Online-Test. Die erste Chrome-Aufnahme zeigte einen abgebrochenen zweiten Angriff.
- Nach Meilenstein 2 bestanden 80 Tests, einschließlich Auftritt im normalen Modus, Säuredauer, Ausweichen, Unterbrechungen, Trefferzonen, drei Bossangriffe, Schwerkraft und Rig-Prüfungen. Der Build lief mit der Vite-Warnung zur Paketgröße durch.
- `npm run test:online -- http://127.0.0.1:3001` verglich in zwei getrennten Clients den Säureflug und die Angriffsereignisse beider Spezialgegner sowie einen gemeinsamen Boss-Snapshot. `npm run test:browser -- http://127.0.0.1:3001` bestand in Chrome einschließlich Solo, Koop, Revanche und Partnerverlust.
- Die neue Säureaufnahme zeigt zwei normale Solo-Durchläufe in Zeitlupe. Für den zweiten wurde nur die Aufnahmekamera höher gesetzt. Der Bossfilm zeigt ein durchgehendes Duell in Spielgeschwindigkeit. Die Trefferfolge war Schrotflinte, Sog, Stoß, drei Katana-Treffer und Raumriss. Beim Sieg hatte die Figur noch 100 Lebenspunkte.
