# Das Haus auf der Insel

Dieses Paket bringt den Zeichenstil des Inselfilms in ein eigenständiges 2D-Beispiel für Himmelsflut. Das Spiel lädt die Inselgrafiken erst, wenn du sie in eine Szene einbindest.

![Zeichenprobe mit dem Bruder im Dachzimmer](vorschau.jpg)

## Ausprobieren

Im Projektordner einmal `npm ci` ausführen und mit `npm run dev` starten. Danach die [Zeichenprobe öffnen](http://localhost:3000/art/insel/index.html). Wähle Ort und Motiv. Platziere die Figur mit der Maus oder mit den Pfeiltasten. Die Vorschau zeigt auch, wie eine Figur hinter der Tür oder dem Treppengeländer verschwindet. „PNG laden“ speichert das ganze Sprite-Sheet des gewählten Motivs.

## Grafikbibliothek

Die [fertigen Grafiken](../../public/art/insel/) lassen sich auch direkt in einer anderen Engine nutzen. [atlas.json](../../public/art/insel/atlas.json) enthält alle Pfade, Ankerpunkte, Bildzahlen, Spalten und Abspielgeschwindigkeiten. Die Pfade gelten relativ zu dieser JSON-Datei.

| Ordner | Inhalt |
| --- | --- |
| [sprites](../../public/art/insel/sprites/) | Zehn transparente PNGs mit Figuren und Bewegungen, darunter Gehen, Koffer, Schreck und Lenas Flucht |
| [objekte](../../public/art/insel/objekte/) | Leuchtturm, Fähre, Haus, Drache, Telefon, Papierboot und Foto |
| [szenen](../../public/art/insel/szenen/) | Zwölf Kulissen in 1280 × 720, dazu transparente Vordergründe für den Flur und das Dachzimmer |

Ein Einzelbild belegt 384 × 384 Pixel. Die Nummerierung beginnt links oben bei null und läuft zeilenweise. Die Zelle eines Bildes `i` beginnt bei `x = (i % columns) * 384` und `y = floor(i / columns) * 384`. Bei den Figuren liegt der Fußpunkt bei (192, 340). Für Objekte gilt der individuelle Anker im Atlas. Zeichne zuerst die Kulisse, dann das Motiv und zuletzt die optionale Vordergrundebene. So bleibt der Maßstab beim Wechsel zwischen Stehen und Gehen erhalten.

## Babylon.js

Der optionale [Adapter](babylon.ts) verwendet die vorhandenen Babylon-Abhängigkeiten. Beispiel aus einem Modul direkt im Ordner `client` mit einer bestehenden Babylon-Szene und einer seitlich ausgerichteten Kamera.

```ts
import { islandArt } from '../art/insel/babylon'

const art = await islandArt(scene)
const traveller = art.add('bruder-koffer', 2.2)
traveller.place(0, 0, 1)
const tower = art.add('turm', 4)
tower.place(3, 0, 1.5)
scene.onDisposeObservable.addOnce(() => art.dispose())
```

Der zweite Parameter von `add` ist die Kantenlänge einer Zelle in Welteinheiten. Mit `place(x, y, z, true)` spiegelst du die Figur. Für einmalige Gesten wie den Schreck wähle `art.add('bruder-schreck', 2.2, false)`. Die animierten Sprites sind flache, zur Kamera gewandte Zeichnungen. Sie enthalten keine 3D-Knochen oder Kollisionskörper. Für Schwerkraft und Bewegung bleibt das Spiel zuständig.

## Den Stil erweitern

Das Zeichenmodul [zeichnung.py](zeichnung.py) enthält die Skia-Pfade, Posen und Schauplätze. In [export.py](export.py) werden die Zeichnungen zu Figuren, Gegenständen und Kulissen zusammengestellt.

- Mit `draw` und `inkdrawing` die korrigierten Ränder stehen lassen. Augen bleiben wenige Tuschestriche. Die Silhouette muss schon bei kleiner Darstellung funktionieren.
- Mit `scrib` kurze, ungleichmäßige Schraffuren an Schattenkanten setzen. Körnung und Strichfehler bleiben an der Zeichnung haften.
- Im Nachtbild kühle, dunkle Flächen gegen wenige warme Details setzen. In den Erinnerungen mit `dreamprint` die Schatten aufhellen und die Ränder in warmes Papier übergehen lassen.
- Längere Pausen und einzelne Blickwechsel tragen die Spannung. Die schnellen Schritte der Flucht haben eigene Posen.

Für den Neuaufbau mit Python 3.11 im Projektordner unter Windows ausführen. Die Schriften für kleine Schilder können je nach System variieren.

```powershell
python -m venv art/insel/.venv
art/insel/.venv/Scripts/python.exe -m pip install -r art/insel/requirements.txt
art/insel/.venv/Scripts/python.exe art/insel/export.py
```

Der Export erneuert die Bilddateien und den Atlas. Bei laufendem Server prüft `node art/insel/check.mjs` im lokalen Chrome alle Bilder, die Transparenz an den Zellrändern, die Auflösungen und die Bedienung der Vorschau. Alternativ kann die Umgebungsvariable `CHROMIUM_PATH` auf Chromium zeigen.
