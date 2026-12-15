# Geräusche für Bewegung und Treffer

Geprüft am 15. Dezember 2026. Die [Quellenliste](../ASSET_CREDITS.md) ordnet jeder MP3 ihre Ausgangsdateien zu. Die folgenden Belege decken 36 Spielgeräusche ab. Dazu gehören Schritte, Sprint, Sprung, Landung, Dash, Nahkampf, Treffer, Gegnerstimmen und Aufprall. Die [Liste der MP3-Prüfsummen](licenses/foley.sha256) grenzt den Umfang genau ein.

## Nutzungsrechte und Herkunft

Alle verlinkten Veröffentlichungen weisen [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.de) aus. Nach dem [Lizenztext](https://creativecommons.org/publicdomain/zero/1.0/legalcode.de) dürfen die Aufnahmen bearbeitet, kommerziell verwendet und weitergegeben werden. Eine Namensnennung ist dafür keine Bedingung.

Vehicle beschreibt die Aufnahmen als natürlich und lediglich normalisiert. Black Lodge Games hat verschiedene Metallteile aufgenommen. Im Projekt wurden Ausschnitte dieser Dateien geschnitten und gemischt. Der [Lizenzabschnitt aus Vehicles readme.txt](licenses/vehicle-boots.txt) und [Black Lodges Erklärung aus cc0_license.txt](licenses/black-lodge-metal.txt) liegen hier bei. Die Angaben zum Aufnahmeverfahren stammen von den Urhebern. Einige ältere Pakete dokumentieren nur den Inhalt und die Lizenz.

### Archivnachweise

Die acht ZIP-Dateien wurden erneut von OpenGameArt geladen und byteweise mit den für die Mischung vorhandenen Archiven verglichen. Alle acht stimmten überein. 52 verwendete Einzeldateien wurden zusätzlich mit ihrem jeweiligen Archiveintrag verglichen.

| Veröffentlichungsseite und Urheber | Archiv | SHA-256 des ZIP-Downloads |
| --- | --- | --- |
| [Vehicle · Fantasy Weapons and Apparel](https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library) | [Stiefel und Ausrüstung](https://opengameart.org/sites/default/files/weapons-apparel.zip) | `81cc6317f21b68f8e7f2b23a5a0f5f33c301c39ee41347307eec02201be989e5` |
| [Black Lodge Games · 27 Metal Audio Samples](https://opengameart.org/content/27-metal-audio-samples-sfx) | [Metall](https://opengameart.org/sites/default/files/27-Metal-Audio-Samples-blacklodgegames.com_.zip) | `479e85403898c2ff2d1e2d6a130b8cfb4ae00fbd8cbcaf440917450f996f5232` |
| [rubberduck · 100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) | [Foley](https://opengameart.org/sites/default/files/sfx_100_v2.zip) | `0fc61b4494e2e893c0c015ced4877b3f689c7d84a48cb61daecd7ddb52db797b` |
| [rubberduck · 40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) | [Wasser](https://opengameart.org/sites/default/files/water-splash-slime-sfx.zip) | `7cd39abb49d4362a37ba18dc0e454c7dc1d08029d4e5b683149046bc237b2eba` |
| [artisticdude · Swishes](https://opengameart.org/content/swishes-sound-pack) | [Schwünge](https://opengameart.org/sites/default/files/swishes.zip) | `7980215241b739a787dcf26f660ce510bb237900968789395a86911619795693` |
| [artisticdude · Zombies](https://opengameart.org/content/zombies-sound-pack) | [Stimmen](https://opengameart.org/sites/default/files/zombies.zip) | `8096ceeb4dac35d9eef9bfe0cc6649778d1eebf141b208d394ac338b9e5be314` |
| [StarNinjas · 20 Sword Sound Effects](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) | [Klinge](https://opengameart.org/sites/default/files/sword_-_starninjas_1.zip) | `87a1fe1cfeee5f282fe06a7a9c25ab9ebf24b7674fe19171b7f2762dffb628c1` |
| [qubodup · Wind, hit, time morph](https://opengameart.org/content/wind-hit-time-morph) aus [swosh-22.flac](https://freesound.org/people/qubodup/sounds/60009/) | [Luft](https://opengameart.org/sites/default/files/qubodup-timehitwind.zip) | `8ed235b84ed19a5a72c47771e33d347406e67750b2a6ba72a2f558e64cc6205e` |

### Bearbeitete Aufnahmen aus der Cartoon Engine

Drei weitere Dateien sind geschnittene WAV-Auszüge. Ihre Prüfsummen stimmen mit dem [Medienmanifest bei 5c5f9066](https://github.com/Codebreakerrr2/cartoon-engine/blob/5c5f9066ca741e37df3ecbbb0541d426db24ebc0/library/audio/clips.json) überein. Die jeweiligen Freesound-Seiten wurden separat auf CC0 geprüft, einschließlich der Aufnahme von caoimhe_s1.

| Quelle | Verwendeter Ausschnitt | SHA-256 des WAV-Auszugs |
| --- | --- | --- |
| [kasparsj · impact-stone-heavy.wav](https://freesound.org/people/kasparsj/sounds/513694/) | `foley.stone.impact.heavy.wav` | `c57e9846d9bda7c7ac6ac0439cefb468ab5c103189552827d35bb2cc7bce5d4d` |
| [loganzsound · Concrete Breaks Several Denoised](https://freesound.org/people/loganzsound/sounds/843339/) | `foley.stone.crumble.wav` | `657ae5551d4ea97d52c49cfea642794cbda8266f2740a267c01c1769ff04cecc` |
| [egomassive · GruntF.ogg](https://freesound.org/people/egomassive/sounds/536750/) aus [caoimhe_s1 · girl lifting .WAV](https://freesound.org/people/caoimhe_s1/sounds/268908/) | `vocal.woman.lift.short.wav` | `5551190fa8ea3a945358936fdd05ac7db30fa3ad090fcd06cd8581e32543da29` |

## Kontakt und Material

[footstep in sound.ts](../client/sound.ts) wählt beim Bodenkontakt anhand von [wet und groundAt](../shared/level.ts) die Klangfamilie. Auf dem Terminal laufen drei normale und drei schnelle Schrittvarianten. Im Wasser wechseln drei Spritzer. Auf dem Stahlsteg und den beiden Rampen wechseln drei eigene Varianten je Gangart.

Für die sechs Stegaufnahmen wurden die Stiefelschritte 04, 02 und 03 mit den Metallanschlägen 01, 06 und 13 gepaart. Das Metall setzt beim Gehen 12 ms nach Beginn des Stiefelclips ein, beim Sprint nach 5 ms. Der Sprint enthält zusätzlich einen leisen Schwung. Die Bearbeitung umfasste Schnitt, Geschwindigkeits- und Pegelanpassung, Hochpass bei 32 Hz und Ausblenden. Die fertigen Mono-MP3s haben 44,1 kHz und dauern 307 ms beim Gehen bzw. 231 ms beim Sprint.

## Prüfung im Repository

Die 30 bestehenden Mischungen ließen sich in einer separaten Arbeitskopie mit den vorhandenen Produktionsskripten und FFmpeg 7.1.5 bytegenau reproduzieren. Die ursprünglichen Produktionsskripte gehören nicht zum Spielrepository.

Die sechs Stegmischungen wurden dekodiert und auf Pegel und Einsatzzeit geprüft. Ein isolierter Test mit simulierter Web-Audio-Schnittstelle prüfte 18 Kontakte auf dem Terminal, auf dem Steg, an beiden Rampen und im Wasser. Die Wahl der MP3s und der Wechsel der Varianten stimmten. Die wahrgenommene Lautstärke im Spiel war kein Teil dieses Tests.

Für die Integritätsprüfung aller 36 ausgelieferten MP3s genügt im Projektverzeichnis folgender Befehl.

```sh
sha256sum --check docs/licenses/foley.sha256
```
