# Aschenhof

Der Friedhof ersetzt die Stadtblöcke der [vorherigen Fassung](aschenstadt.md). Die Ansicht von oben dient der Orientierung. Im Spiel bleibt die Kamera hinter der Figur.

![Übersicht](aschenhof/Grundriss.jpg)

## Wege

- **Innenhof** – Am niedrigen Steinring teilt sich der Weg. Der animierte grüne Abgrund ist gesperrt und verursacht keinen Schaden. Der Laternenbaum und die Mauerreste der Krypta bilden die rechte Flanke.
- **Westtor** – Der Bogen zwischen den Rundtürmen führt zur Bastion mit zwei Aufgängen. Zwischen Wagen und Grube ist Platz für einen kurzen Dash.
- **Außenmauer** – Zwei Treppen erschließen den 2,8 m hohen Wehrgang. Er verbindet die Seiten des Gräberfelds. Die Treppen nutzen durchgehende Kollisionsrampen. Vom Wehrgang kann man zurück in den Hof springen.
- **Osten** – Zwischen Sarkophagen und Käfigen bleibt eine offene Kampfzone. Der Weg an der Krypta führt zurück zum Start.

[Live-Spielstart](aschenhof/Start.jpg) · [Tiefpunkt](aschenhof/Kampf.jpg) · [Westtor](aschenhof/Tor.jpg) · [Blick von der Anhöhe](aschenhof/Mauer.jpg)

## Technik

Grundrisse, Höhen und 24 Eintrittspunkte liegen in `shared/level.ts`. Die Navigation in `server/simulation.ts` berücksichtigt die begehbaren Enden der Rampen. Der Rundweg und die Verfolgung von beiden Treppenseiten sind in `test/city.test.ts` abgedeckt. Die Architektur entsteht in `client/city.ts`, Pflaster und Spuren in `client/terminalSurface.ts`. `client/halos.ts` bündelt den Lichtschein aller Laternen und Fackeln. Die neuen Modelle entstehen aus Geometrie im Spiel. Es wurden keine fremden Bilder oder Modelle importiert.

Turmkollisionen sind vereinfacht. Die Turmkronen sind Kulisse. Die Grube nutzt eine animierte Oberfläche, die Tiefe ist optisch. Die Übersicht und die beiden Detailansichten sind im Browser mit festen Kamerapositionen aufgenommen.
