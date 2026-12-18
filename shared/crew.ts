// Extend this table and the client clip palette together when a new role ships.
// The room only accepts the active roles. Reserved roles never spawn.
export type FutureRole = 'elite' | 'armored'
export const catchStride = 0.96
export const CREW_SCALE = 1.14
const size = (x: number, y: number, z: number) => [x * CREW_SCALE, y * CREW_SCALE, z * CREW_SCALE] as const
export const fangShape = { width: 0.84, height: 1.16 }
export const stormScale = [2.62, 2.38, 2.48] as const
export const verdicts = {
  slam: { windup: 18, reach: 4.7, radius: 3.25, damage: 32 },
  sweep: { windup: 12, reach: 4.25, radius: 4.5, damage: 24 },
  rush: { windup: 14, reach: 13, radius: 1.28, damage: 29 },
} as const
export type Verdict = keyof typeof verdicts
export const builds = {
  frostMage: {
    scale: size(1.02, 1.12, 1.02),
    speed: 4.6,
    hp: 126,
    strike: 21,
    recovery: 40,
    pull: 1,
    push: 1,
    lift: 1,
  },
  fireMage: {
    scale: size(1.09, 1.14, 1.08),
    speed: 2.1,
    hp: 142,
    strike: 32,
    recovery: 52,
    pull: 0.9,
    push: 1,
    lift: 0.88,
  },
  hammerBoss: {
    scale: size(2.19, 1.92, 1.96),
    speed: 2.55,
    hp: 740,
    strike: verdicts.slam.windup,
    recovery: 8,
    missRecovery: 16,
    pull: 0.08,
    push: 0.09,
    lift: 0,
  },
  spitter: {
    scale: size(1.09, 1.05, 1.15),
    speed: 1.55,
    hp: 92,
    strike: 38,
    recovery: 64,
    pull: 1,
    push: 1,
    lift: 1,
  },
  driver: { scale: size(1, 1, 1), speed: 2.1, hp: 95, strike: 14, recovery: 14, pull: 1, push: 1, lift: 1 },
  runner: {
    scale: size(0.83, 0.94, 0.88),
    speed: 4.65,
    hp: 62,
    strike: 10,
    recovery: 15,
    pull: 1.07,
    push: 1.12,
    lift: 1.24,
  },
  heavy: {
    scale: size(1.32, 1.14, 1.25),
    speed: 1.54,
    hp: 155,
    strike: 21,
    recovery: 19,
    pull: 0.36,
    push: 0.43,
    lift: 0.18,
  },
} as const
export type CrewRole = keyof typeof builds
