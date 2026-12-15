# Cartoon Engine in Himmelsflut

**Für den spielbaren Prototyp** liefert die [Cartoon Engine](https://github.com/Codebreakerrr2/cartoon-engine/tree/5c5f9066ca741e37df3ecbbb0541d426db24ebc0) Farben, Laufparameter und Maße. [Der Importer](../tools/cartoon.mjs) liest vier MIT-lizenzierte Manifeste und erzeugt [TypeScript-Konstanten](../client/cartoon.ts). Die Datei liegt im Spielrepository. Build, Browser und Spielserver brauchen weder Zugriff auf das Filmprojekt noch dessen React-, Three.js- oder Remotion-Laufzeit.

| Quelle im Filmprojekt | Was das Spiel erhält |
| --- | --- |
| `library/char.river-rescue-carrier-a/1/asset.json` | `rescue` mit der Palette für Gesicht und Kleidung, darunter Naht- und Sohlenfarben der Spielfigur |
| `library/motion.run/1/asset.json` | `run` mit Tempo, Schrittlänge, Stützphase, Fußhub, Neigung und Armschwung für die visuelle Laufbewegung |
| `library/prop.city-lamp/1/asset.json` | `lamp` mit Abmessungen, Grund- und Akzentfarbe der Hafenleuchten |
| `library/set.city-ticket-office/1/asset.json` | `ticketOffice` mit Abmessungen, Grund- und Akzentfarbe des Schalterhäuschens |

In **Flutbruch** stammen die Farben der beschädigten Hallenfassade und mehrerer Stahlträger aus `ticketOffice`. Das Schalterhäuschen steht außerhalb der Kampffläche. Die neue Skelettanimation kombiniert die Laufparameter mit festgesetzten Fußpunkten, Gelenkwinkeln für die Rampen und eigenen Schlüsselposen für die Klinge.

Die 3D-Geometrie und die Animationen entstehen in Babylon.js. Die Laufwerte dienen als Gestaltungsvorgabe. Bewegungsgeschwindigkeit und Kollisionen bestimmt weiterhin die Spielsimulation. Der Importer liest weder Referenzbilder noch Tonspuren ein.

## Was die Engine bereitstellt

Die folgenden Befunde stammen aus der Quellprüfung von `Codebreakerrr2/cartoon-engine` bei Commit `5c5f9066ca741e37df3ecbbb0541d426db24ebc0`. Das Ursprungsprojekt blieb unverändert.

- **Figuren und Assets.** Versionierte Manifeste in `library/<id>/<revision>/asset.json` verbinden unter anderem Körperbau, Gesicht und Garderobe. Der Adapter `toon.front.v1` nutzt eine räumliche Pose. `src/render/ActorCard.tsx` und `figure-card-texture.ts` zeichnen die Ansicht kamerabezogen als Canvas-Textur auf eine Fläche. Die Figur besitzt damit keine frei umgehbare dreidimensionale Haut. Für die Schulterkamera fehlen etwa rückwärtige Körperflächen.
- **Animation.** `src/characters/motion.ts` unterscheidet berechnete Gangzyklen von Posen mit Schlüsselbildern. Die Gangparameter lassen sich auf ein neues Skelett übertragen. Eine fertige 3D-Animation mit passenden Knochennamen liefert der Import nicht.
- **Stadt und Oberflächen.** `src/world/city/models.ts` und `harbor.ts` erzeugen räumliche Bauteile aus parametrischen Formen. `facade-surfaces.ts`, `paint.ts` und `surfaces.ts` liefern gemalte Fassaden- und Straßenoberflächen. Aus Maßen und Farben lassen sich passende Spielobjekte neu aufbauen. Die Stadtgeometrie selbst wurde nicht kopiert.
- **Kulissen und Effekte.** `AtmosphereSky.tsx`, `StormWeather.tsx`, `city/WaterSurface.tsx` und `city/HarborMotion.tsx` unter `src/world` steuern Himmel, Wetter, Wasser und bewegliche Hafenelemente. `src/render/CinematicPost.tsx` ergänzt die Bildnachbearbeitung. Für ein interaktives Spiel müssen solche Abläufe auf Spielzeit und bestätigte Ereignisse reagieren.
- **Werkzeuge und Export.** Studio, CLI und die Skripte `render:characters`, `render:wardrobe` und `render:motions` dienen der Szenenarbeit und visuellen Prüfung. `src/cli.ts` bietet PNG-Einzelbilder und JSON-Zeitmarken. Der Studio-Vertrag in `src/studio/export-contract.ts` sieht MP4 vor. Im geprüften Quellstand fand sich kein fertiger GLB-, FBX- oder Spriteatlas-Exporter. Es wurde kein Film gerendert.

## Import nachvollziehen

Im Spielverzeichnis mit einem separaten, lesbaren Checkout des obigen Commits unter `../cartoon-engine` ausführen. Für den Import reichen die vier genannten Dateien.

```sh
candidate=$(mktemp)
node tools/cartoon.mjs ../cartoon-engine > "$candidate" &&
  diff -u client/cartoon.ts "$candidate"
```

Der Importer prüft Identität, Revision, Adapter, Schema, Lizenz und Werte. Nur nach Sichtprüfung einer beabsichtigten Änderung die erzeugte Datei übernehmen und Quelle sowie Lizenz hier aktualisieren.

**Geprüft** wurde der erneute Import aus dem genannten Commit. Die Ausgabe stimmte bytegenau mit `client/cartoon.ts` überein und bestand die strikte TypeScript-Prüfung. Bei einer Testkopie mit unbekannter Lizenz brach der Importer wie vorgesehen ab und gab keine Daten aus.

## Weitere Figuren und Gebäude

1. Figur oder Gebäude im Studio entwerfen. Ansichten, Farbwerte und Bewegungsphasen als Vorlage sichern und die Nutzungsrechte jeder Quelle prüfen.
2. Für Figuren ein vollständiges Mesh mit Rückansicht, Skelett und Gewichtung etwa in Blender anlegen. Für Gebäude genügen oft parametrische Bauteile wie beim Schalterhäuschen. Ein PNG eignet sich direkt als Schild oder Aufkleber.
3. Neue Modelle als glTF/GLB mit Maßstab in Metern, Y-Achse nach oben und Ursprung am Boden ausgeben. In Babylon.js Schulterkamera, Silhouette, Bodenkontakt, Laufzyklus und Materialkosten prüfen. Spielkollisionen separat in der gemeinsamen Simulation abbilden.

Dieser Weg über Blender ist eine Empfehlung für weitere Inhalte. Im Prototyp läuft der oben beschriebene Datenimport.

## Lizenz der übernommenen Daten

```text
MIT License

Copyright (c) 2026 Mr omi

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files
(the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify,
merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR
IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```
