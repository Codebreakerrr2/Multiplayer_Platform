// Extend this table and the client clip palette together when a new role ships.
// The room only accepts the active roles. Reserved roles never spawn.
export type FutureRole = 'spitter' | 'armored' | 'hammerBoss'
export const catchStride = 0.96
export const builds = {
  driver: { scale: [1, 1, 1], speed: 2.1, hp: 95, strike: 14, recovery: 24, pull: 1, push: 1, lift: 1 },
  runner: {
    scale: [0.83, 0.94, 0.88],
    speed: 4.65,
    hp: 62,
    strike: 10,
    recovery: 32,
    pull: 1.07,
    push: 1.12,
    lift: 1.24,
  },
  heavy: {
    scale: [1.32, 1.14, 1.25],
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
