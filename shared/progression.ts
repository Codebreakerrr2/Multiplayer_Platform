import type { Power, Player } from './game'

export type Active = Exclude<Power, 'push'>
export const bindings = ['RMT', 'Q', 'E'] as const
export const preferred: Record<Active, number> = {
  blood: 1,
  pull: 0,
  core: 1,
  cut: 2,
  lightning: 1,
  fire: 2,
  black: 1,
}
// Stable shortcuts stay available when K moves a power off the three combo slots.
export const directKeys: Record<Active, string> = {
  fire: 'L',
  cut: '6',
  blood: 'O',
  black: 'U',
  lightning: 'J',
  core: '7',
  pull: '8',
}
export function powerKey(p: Progress, power: Active) {
  const i = p.slots.indexOf(power)
  return i < 0 ? directKeys[power] : bindings[i]
}
export function unlocked(p: Progress, power: Active) {
  return (
    (power !== 'black' || p.owned.includes('fire')) &&
    p.owned.some((id) => {
      const c = cards[id]
      return c.kind === 'unlock' && c.power === power
    })
  )
}
const soloLevels = [0, 100, 245, 430, 675]
const duoLevels = [0, 100, 215, 375, 575]
export const thresholds = (solo: boolean) => (solo ? soloLevels : duoLevels)
export const choiceSeconds = 8
// Each card is unique for this run. Multiple requirements express an evolution
// without changing the offer or confirmation protocol.
type Card = {
  name: string
  effect: string
  icon: Power | 'blade' | 'bolt' | 'dash'
  kind: 'unlock' | 'upgrade' | 'passive' | 'evolution'
  power?: Active
  requires: readonly string[]
}
export const cards = {
  ward: {
    name: 'Feuerschutz',
    icon: 'fire',
    kind: 'passive',
    requires: [],
    effect: 'Halbiert den Schaden von Feuerkugeln, Eruptionen und Feuerwänden.',
  },
  veins: {
    name: 'Blutnetz',
    icon: 'blood',
    kind: 'upgrade',
    requires: ['blood'],
    effect: 'Blutfäden binden bis zu 24 Gegner in einem Umkreis von 11 statt 8 m.',
  },
  fire: {
    name: 'Feuerschnitt',
    icon: 'fire',
    kind: 'unlock',
    power: 'fire',
    requires: [],
    effect: 'Entfessle einen Feuerfächer über 11 m. Getroffene Gegner brennen 3 s.',
  },
  black: {
    name: 'Schwarzbrand',
    kind: 'unlock',
    icon: 'black',
    power: 'black',
    requires: ['fire'],
    effect:
      'Fixiere ein Ziel im Fadenkreuz bis 21 m. 4 s Brand, 52 Energie. Mit Sog und Feuer in allen drei Slots wird Sog zum Schwarzflammen-Sog.',
  },
  eclipse: {
    name: 'Schwarzbrand-Singularität',
    kind: 'evolution',
    icon: 'black',
    requires: ['black', 'core'],
    effect: 'Gefangene brennen schwarz. Beim Kollaps springt der Brand auf bis zu drei weitere Gegner über.',
  },
  cinder: {
    name: 'Schwarzer Aufprall',
    kind: 'evolution',
    icon: 'black',
    requires: ['black'],
    effect:
      'Schleudere schwarz brennende Gegner mit Push fort. Beim Aufprall entzünden sie bis zu drei Nachbarn.',
  },
  hellfire: {
    name: 'Höllenfeuer',
    icon: 'fire',
    kind: 'upgrade',
    requires: ['fire'],
    effect: 'Deine Flammen brennen 5 statt 3 Sekunden.',
  },
  spread: {
    name: 'Flammenübertragung',
    icon: 'fire',
    kind: 'upgrade',
    requires: ['fire'],
    effect: 'Jeder direkt entzündete Gegner steckt einen Nachbarn an.',
  },
  inferno: {
    name: 'Inferno-Stoß',
    icon: 'fire',
    kind: 'evolution',
    requires: ['fire'],
    effect: 'Almighty Push schleudert Gegner weiter und setzt sie in Brand.',
  },
  tempest: {
    name: 'Gewitterkern',
    icon: 'lightning',
    kind: 'evolution',
    requires: ['core', 'lightning'],
    effect: 'Die Singularität schockt gefangene Gegner jede halbe Sekunde.',
  },
  blood: {
    name: 'Blutfäden',
    icon: 'blood',
    power: 'blood',
    kind: 'unlock',
    requires: [],
    effect: 'Zieht bis zu 18 Gegner zusammen. Fesselt normale Zombies 120 s, Schwere 20 s und Bosse 4 s.',
  },
  lightning: {
    name: 'Blitzkette',
    icon: 'lightning',
    kind: 'unlock',
    power: 'lightning',
    requires: [],
    effect: 'Ein Blitz springt auf bis zu sechs Gegner und betäubt sie kurz.',
  },
  chain: {
    name: 'Kettenreaktion',
    icon: 'lightning',
    kind: 'upgrade',
    requires: ['lightning'],
    effect: 'Deine Blitzkette trifft bis zu acht Gegner.',
  },
  overload: {
    name: 'Überladung',
    icon: 'lightning',
    kind: 'upgrade',
    requires: ['lightning'],
    effect: 'Elektrisierte Gegner erleiden 1,5 s lang 30 % mehr Schaden.',
  },
  pull: {
    name: 'Universal Pull',
    icon: 'pull',
    kind: 'unlock',
    power: 'pull',
    requires: [],
    effect: 'Zieh Gegner aus bis zu 13 m vor deine Klinge.',
  },
  core: {
    name: 'Schwarzes Loch',
    icon: 'core',
    kind: 'unlock',
    power: 'core',
    requires: [],
    effect: 'Der Tiefpunkt hebt die Horde an und kollabiert nach 3 s.',
  },
  cut: {
    name: 'Dimensionsschnitt',
    icon: 'cut',
    kind: 'unlock',
    power: 'cut',
    requires: [],
    effect: 'Schneide durch mehrere Gegner am Boden oder in der Luft.',
  },
  force: {
    name: 'Druckwelle',
    icon: 'push',
    kind: 'upgrade',
    requires: [],
    effect: 'Almighty Push schleudert Gegner mit 50 % mehr Wucht zurück.',
  },
  reach: {
    name: 'Weitsog',
    icon: 'pull',
    kind: 'upgrade',
    requires: ['pull'],
    effect: 'Universal Pull erfasst Gegner bis 17 m statt 13 m.',
  },
  orbit: {
    name: 'Ereignishorizont',
    icon: 'core',
    kind: 'upgrade',
    requires: ['core'],
    effect: 'Das Schwarze Loch hält Gegner 1 s länger in der Luft.',
  },
  rift: {
    name: 'Tiefer Riss',
    icon: 'cut',
    kind: 'upgrade',
    requires: ['cut'],
    effect: 'Dimensionsschnitt verursacht 35 % mehr Schaden.',
  },
  flow: {
    name: 'Energiefluss',
    icon: 'bolt',
    kind: 'passive',
    requires: [],
    effect: 'Regeneriere 15 statt 10 Energie pro Sekunde.',
  },
  guardian: {
    name: 'Glutwächter',
    icon: 'blade',
    kind: 'evolution',
    requires: [],
    effect: '[9] Beschwöre für 12 s einen Feuergeist. Macht unverwundbar und verdoppelt Reichweite und Schaden des Katanas. 40 Energie.',
  },
  blade: {
    name: 'Klingenrausch',
    icon: 'blade',
    kind: 'passive',
    requires: [],
    effect: 'Jeder Katana-Treffer gibt 6 statt 3 Energie. Bis zu 20 pro Schwung.',
  },
  haste: {
    name: 'Nachhall',
    icon: 'dash',
    kind: 'passive',
    requires: [],
    effect: 'Alle Kräfte sind 20 % schneller wieder bereit.',
  },
} as const satisfies Record<string, Card>
export type CardId = keyof typeof cards
export type Draft = { rune?: boolean; level: number; ends: number; choices: CardId[] }
export type Progress = {
  xp: number
  level: number
  owned: CardId[]
  slots: (Active | null)[]
  pendingLevel?: number
  draft?: Draft
}
export type ProgressAction =
  { kind: 'pick'; level: number; card: CardId; slot?: number } | { kind: 'bind'; power: Active; slot: number }
export function freshProgress(): Progress {
  return { xp: 0, level: 1, owned: [], slots: [null, null, null] }
}
export const has = (p: Player, id: CardId) => !!p.progress?.owned.includes(id)
// The three active bindings are the recipe. Practice exposes all powers without rebinding.
export function vortexReady(p: Player, practice?: { enhanced: boolean }) {
  return (['pull', 'fire', 'black'] as const).every(
    (k) => has(p, k) && (practice ? practice.enhanced : p.progress?.slots.includes(k)),
  )
}
export function equipped(p: Player, power: Power) {
  return (
    power === 'push' ||
    (!p.wallet &&
      !p.progress &&
      power !== 'blood' &&
      power !== 'lightning' &&
      power !== 'fire' &&
      power !== 'black') ||
    !!(p.progress && unlocked(p.progress, power))
  )
}
export function eligible(p: Progress, id: CardId) {
  const card = cards[id]
  return !p.owned.includes(id) && card.requires.every((key: CardId) => p.owned.includes(key))
}
export function defaultSlot(p: Progress, power: Active) {
  const i = preferred[power]
  return p.slots[i] === null ? i : p.slots.indexOf(null)
}
export function powerRange(p: Player, power: Power, base: number) {
  return power === 'pull' && has(p, 'reach') ? base + 4 : base
}
