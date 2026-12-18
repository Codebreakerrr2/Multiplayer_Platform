import { HZ, distance, type Player, type Enemy, type Snapshot } from '../shared/game'
import { bossEntrance, defenceBudget, enemyEntrances, generators, hospital } from '../shared/campaign'
import type { CrewRole } from '../shared/crew'

// The Colyseus room runs this mission once per simulation tick.
// Only the server may advance objectives or authorize a generator interaction.
export function beginCampaign(s: Snapshot) {
  s.campaign = {
    id: 'black-rain',
    phase: 'approach',
    started: s.tick,
    generators: [false, false, false],
    spawned: 0,
    nextSpawn: 0,
    bossId: null,
  }
}

export function interactCampaign(s: Snapshot, player: Player) {
  const mission = s.campaign
  if (!mission || mission.phase !== 'generators' || !player.hp) return false
  const index = generators.findIndex((site, i) => !mission.generators[i] && distance(player, site) <= 2.8)
  if (index < 0) return false
  mission.generators[index] = true
  if (mission.generators.every(Boolean)) {
    mission.phase = 'defend'
    mission.nextSpawn = s.tick + HZ
  }
  return true
}

export function updateCampaign(s: Snapshot, spawn: (x: number, z: number, kind: CrewRole) => Enemy) {
  const mission = s.campaign
  if (!mission || s.phase !== 'playing') return
  if (mission.phase === 'approach') {
    if (s.players.some((p) => p.hp && distance(p, hospital) <= 3.2))
      mission.phase = 'generators'
    return
  }
  if (mission.phase === 'defend') {
    if (mission.spawned < defenceBudget && s.tick >= mission.nextSpawn && s.enemies.length < 6) {
      const n = mission.spawned
      const entrance = enemyEntrances[n % enemyEntrances.length]
      const roles: CrewRole[] = ['driver', 'runner', 'driver', 'heavy', 'spitter']
      spawn(entrance.x, entrance.z, roles[n % roles.length])
      mission.spawned++
      mission.nextSpawn = s.tick + 2 * HZ
    }
    if (mission.spawned === defenceBudget && !s.enemies.length) {
      mission.phase = 'boss'
      const boss = spawn(bossEntrance.x, bossEntrance.z, 'hammerBoss')
      mission.bossId = boss.id
    }
    return
  }
  if (mission.phase === 'boss' && mission.bossId !== null && !s.enemies.some((e) => e.id === mission.bossId)) {
    mission.phase = 'complete'
    s.phase = 'won'
  }
}
