# Himmelsflut – Kräfte in Ashen Valley

Die fünf Wellen beginnen mit Katana, Pistole, Bewegung und Almighty Push auf F.
Rechtsklick, Q und E sind zu Beginn gesperrt. K öffnet die Belegung. Klicke auf
eine Kraft und danach auf ihren Zielplatz oder drücke die entsprechenden Ziffern.
Zwei belegte Plätze tauschen ihren Inhalt. Das Spiel läuft im Menü weiter.

## Auswahl

Am Wellenende kann jeder lebende Spieler höchstens eine Stufe aufsteigen.
Die Auswahl dauert acht der zehn Sekunden bis zur nächsten Welle. Ein Klick
oder 1, 2, 3 bestätigt eine Karte. Wer früher wählt, kann gleich weiterlaufen
und einkaufen. Nach Ablauf der Frist nimmt der Server die angezeigte erste
Karte. Nach der letzten Welle gibt es XP und ein Ergebnis, keine weitere Wahl.

Die zehn einmaligen Karten umfassen drei Kräfte, vier Verstärkungen und drei
passive Verbesserungen. Das erste Angebot enthält Pull und mindestens eine
weitere neue Kraft. Im zweiten Angebot steht Druckwelle zur Wahl, sofern
sie noch fehlt. Der Server zieht die übrigen Karten zufällig aus den jeweils
zulässigen Karten und mischt die Reihenfolge. Die erste Position ist zufällig.

## Erfahrung

| Kraftlevel | Solo ab XP | Koop ab XP | Solo im aufgezeichneten Lauf |
| --- | ---: | ---: | ---: |
| 1 | 0 | 0 | 0 |
| 2 | 100 | 100 | 112 |
| 3 | 245 | 215 | 270 |
| 4 | 430 | 375 | 496 |
| 5 | 675 | 575 | 780 |

Ein normaler Gegner bringt 12 XP, Läufer 16, schwere Gegner 28, Spucker 30
und der Boss 125. Wer Schaden verursacht oder einen Gegner im Schwarzen Loch
festgehalten hat, bekommt bei einem Abschuss durch den Partner einmalig 75 %
des Werts, auf ganze XP gerundet. Die Abrechnung der Flutmarken bleibt separat.
Wellen geben 40, 54, 76, 90 und 120 XP. Welle eins garantiert mindestens
100 Gesamt-XP. Die Koop-Schwellen berücksichtigen aufgeteilte Abschüsse.
Eine Revanche verwirft alle Karten, Belegungen und XP.

## Erweiterung

Die Karten in `shared/progression.ts` definieren Kategorie, Wirkung und Voraussetzungen.
Alle Einträge in `requires` müssen gemeinsam erfüllt sein. Bei drei belegten
Plätzen fordert das Menü für eine weitere aktive Kraft einen Zielplatz an.
V1 hat genau drei freischaltbare aktive Kräfte. Der Ersatzfall und spätere
Elementkombinationen sind deshalb im regulären Spiel noch nicht erreichbar.

## Aufnahme

Der Solo-Lauf in Chrome nutzt die normalen Spielereingaben. Ein Skript liest
die öffentlichen Statistik-Frames für die Zielausrichtung und bedient Maus und
Tastatur. Es setzt weder XP noch Gegner, Treffer oder Karten. Der Lauf endet
in Welle fünf mit einer Niederlage bei 888 XP. Die anschließende Revanche
zeigt den zurückgesetzten Startzustand.

| Zeit | Szene |
| --- | --- |
| 00:03 | Start und erste XP |
| 00:05 | Auswahl von Universal Pull |
| 00:16 | Pull und Push im Kampf |
| 00:20 | Druckwelle für 50 % mehr Schub |
| 00:31 | Verstärkter Push in Welle drei |
| 00:37 | Schwarzes Loch auswählen |
| 00:48 | Schwarzes Loch gegen die Gruppe |
| 00:56 | Dimensionsschnitt auswählen |
| 01:10 | Dimensionsschnitt im Bosskampf |
| 01:14 | Revanche mit 0 XP |

## Geprüft am 15.12.2026

Ausgangspunkt war der aktuelle Stand von `feature/ashen-valley` bei `3a54480`.
Die Tests liefen lokal unter Windows mit Node und Chrome.

- `npm run build` einschließlich TypeScript bestanden. Vite meldet große JS-Bundles über 500 kB.
- `npm test` mit 121 bestandenen Tests, davon neun zur Progression. Dazu gehören die sieben
  Verbesserungen, Kredit für Assists, unzulässige Karten und Plätze, veraltete Eingaben,
  Zeitablauf, Zurücksetzen und vier Entscheidungen bei geteilten Abschüssen im Koop.
- `npm run test:online -- http://127.0.0.1:3012` mit zwei echten Colyseus-Verbindungen.
  Beide sendeten vor der Freischaltung Pull, Schwarzes Loch und Dimensionsschnitt.
  Kein Energieverbrauch und keine Abklingzeit. Anschließend wählten beide unabhängig,
  kauften das Brückentor und erreichten gemeinsam Welle zwei.
- `npm run test:browser -- http://127.0.0.1:3012` mit zwei Chrome-Instanzen.
  Geprüft wurden gesperrte Plätze, Stoß, Revanche, drei Auswahlkarten, Freigabe
  der Maus, unveränderte Munition nach dem Klick, Belegung von Q mit Pull,
  Nutzung über Q, automatische Wahl beim Partner und der Start von Welle zwei.
  Die älteren Solo-Regressionstests verwenden weiterhin das klassische Testareal.
- Die Aufnahme zeigt den regulären Solo-Modus. Die vollständige Koop-Balance
  bis zur fünften Welle wurde in der Simulation geprüft. Der Browser-Koop-Test
  endet in Welle zwei. Es gab keinen Test über das öffentliche Internet.
