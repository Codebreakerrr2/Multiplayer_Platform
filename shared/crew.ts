// Extend this table and the client clip palette together when a new role ships.
// The room only accepts the active roles. Reserved roles never spawn.
export type FutureRole = 'fireMage' | 'elite' | 'armored' | 'hammerBoss'
export const catchStride = 0.96
export const CREW_SCALE = 1.14
const size = (x: number, y: number, z: number) => [x * CREW_SCALE, y * CREW_SCALE, z * CREW_SCALE] as const
export const builds = {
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
  driver: { scale: size(1, 1, 1), speed: 2.1, hp: 95, strike: 14, recovery: 24, pull: 1, push: 1, lift: 1 },
  runner: {
    scale: size(0.83, 0.94, 0.88),
    speed: 4.65,
    hp: 62,
    strike: 10,
    recovery: 32,
    pull: 1.07,
    push: 1.12,
    lift: 1.24,
  },
  heavy: {
    scale: size(1.32, 1.14, 1.25),
    speed: 1.54,
    hp: 155,
    strike: 21,
    recovery: 33,
    pull: 0.36,
    push: 0.43,
    lift: 0.18,
  },
} as const
export type CrewRole = keyof typeof builds
