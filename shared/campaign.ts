import type { Point } from './game'

// World-space sites for the first playable mission slice.
// The triage station is a temporary stand-in until the hospital environment is built.
export const hospital: Point = { x: 31, z: 1 }
export const generators: readonly Point[] = [
  { x: 30, z: 13 },
  { x: 41, z: 11 },
  { x: 28, z: -11 },
]
export const enemyEntrances: readonly Point[] = [
  { x: 12, z: -9 },
  { x: 20, z: 13 },
  { x: 40, z: -17 },
  { x: 19, z: -14 },
  { x: 36, z: 17 },
  { x: 24, z: -7 },
]
export const bossEntrance: Point = { x: 17, z: 12 }
export const defenceBudget = 12

export type CampaignPhase = 'approach' | 'generators' | 'defend' | 'boss' | 'complete'
export interface CampaignState {
  id: 'black-rain'
  phase: CampaignPhase
  started: number
  generators: [boolean, boolean, boolean]
  spawned: number
  nextSpawn: number
  bossId: number | null
}

export function campaignObjective(c: CampaignState): string {
  switch (c.phase) {
    case 'approach': return 'Feldlazarett erreichen'
    case 'generators': return 'Notstrom starten'
    case 'defend': return 'Lazarett verteidigen'
    case 'boss': return 'Mutierten besiegen'
    case 'complete': return 'Mission abgeschlossen'
  }
}

export function campaignTarget(c: CampaignState): Point | undefined {
  if (c.phase === 'approach' || c.phase === 'defend') return hospital
  if (c.phase === 'generators') return generators.find((_, i) => !c.generators[i])
  if (c.phase === 'boss') return bossEntrance
  return undefined
}
