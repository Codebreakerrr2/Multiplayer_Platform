import { CREW_SCALE, type CrewRole } from '../shared/crew'

// One palette per rig class. Only the small, immutable selection lives on an actor.
type Palette = {
  walk: readonly ('creep' | 'walk' | 'march')[]
  run: readonly ('sprint' | 'jog')[]
  stride: number
  lean: number
  recoil: number
  tempo: number
}
const palettes: Record<CrewRole, Palette> = {
  hammerBoss: {
    walk: ['walk', 'march', 'creep'],
    run: ['jog', 'sprint'],
    stride: 1.84,
    lean: 0.04,
    recoil: 0.33,
    tempo: 1,
  },
  frostMage: {
    walk: ['march', 'walk'],
    run: ['sprint', 'jog'],
    stride: 1.72,
    lean: 0.13,
    recoil: 1,
    tempo: 1.14,
  },
  fireMage: { walk: ['march', 'creep'], run: ['jog'], stride: 1.55, lean: -0.06, recoil: 0.9, tempo: 0.79 },
  spitter: { walk: ['creep', 'march'], run: ['jog'], stride: 1.21, lean: 0.18, recoil: 1.14, tempo: 0.8 },
  driver: {
    walk: ['walk', 'march', 'creep'],
    run: ['jog', 'sprint'],
    stride: 1.48,
    lean: 0,
    recoil: 1,
    tempo: 1,
  },
  runner: {
    walk: ['creep', 'walk'],
    run: ['sprint', 'jog'],
    stride: 2.16,
    lean: 0.06,
    recoil: 1.17,
    tempo: 1.35,
  },
  heavy: { walk: ['march', 'creep'], run: ['jog'], stride: 1.34, lean: 0.17, recoil: 0.53, tempo: 0.72 },
}
export function crewStyle(id: number, role: CrewRole) {
  const p = palettes[role]
  const seed = Math.imul(id ^ (id >>> 16), 0x9e3779b1) >>> 0
  const gait = seed >>> 16
  return {
    phase: seed / 4294967296,
    stride: p.stride * CREW_SCALE * (0.925 + (seed & 255) / 1700),
    tempo: p.tempo * (0.88 + ((seed >>> 8) & 255) / 1050),
    idle: seed & 4 || role === 'runner' ? ('hunch' as const) : ('idle' as const),
    walk: p.walk[gait % p.walk.length],
    run: p.run[(seed >>> 12) % p.run.length],
    lean: p.lean + ((gait % 5) - 2) * 0.061,
    reach: 0.16 + 0.18 * (gait % 4),
    lead: gait & 8 ? 1 : -1,
    attack: seed & 2 ? ('jab' as const) : ('cross' as const),
    recoil: p.recoil * (0.87 + (seed >>> 28) * 0.019),
    crumple: (seed & 32) !== 0,
  }
}
