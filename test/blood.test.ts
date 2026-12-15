import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Blood } from '../client/blood'
import type { CrewHit } from '../client/crewMotion'

const hit: CrewHit = {
  type: 'hit',
  source: 'katana',
  enemy: 1,
  damage: 26,
  kill: false,
  player: 'a',
  x: 3,
  y: 0,
  z: -4,
  yaw: 1.2,
}

function sample(blood: Blood, dt = 1 / 60) {
  let points = 0,
    stains = 0,
    origin = 0,
    yaw = 0
  blood.draw(
    {
      origin(p, angle) {
        origin = p.y ?? 0
        yaw = angle ?? 0
      },
      groundY() {
        return -origin
      },
      point() {
        points++
      },
      stain() {
        stains++
      },
    },
    dt,
  )
  return { points, stains, origin, yaw }
}

test('Katana draws blood on surviving targets. Powers need a lethal hit.', () => {
  for (const source of ['katana', 'cut', 'collapse', 'push', 'wall', 'pull'] as const) {
    const blood = new Blood()
    blood.hit({ ...hit, source })
    const normal = sample(blood)
    assert.equal(normal.points > 0, source === 'katana')
    blood.reset()
    blood.hit({ ...hit, source, kill: true })
    const fatal = sample(blood)
    assert.ok(fatal.points > normal.points)
    assert.equal(fatal.yaw, source === 'wall' ? hit.yaw + Math.PI : hit.yaw)
  }
})

test('Airborne blood starts at the reported height, reaches the floor, then expires or resets', () => {
  const blood = new Blood()
  const death = { ...hit, source: 'collapse' as const, y: 13, kill: true }
  blood.hit(death)
  const start = sample(blood)
  assert.equal(start.origin, 14.09)
  assert.equal(start.stains, 0)
  for (let i = 0; i < 105; i++) sample(blood)
  assert.ok(sample(blood).stains > 0)
  for (let i = 0; i < 160; i++) sample(blood)
  assert.ok(sample(blood).stains > 0)
  for (let i = 0; i < 145; i++) sample(blood)
  assert.equal(sample(blood).stains, 0)
  blood.hit(death)
  blood.reset()
  assert.equal(sample(blood).points, 0)
})

test('Gun impacts draw blood at the server contact even on a surviving target', () => {
  for (const source of ['pistol', 'shotgun'] as const) {
    const blood = new Blood()
    const impact = { x: 3, y: 1.64, z: -4 }
    blood.hit({ ...hit, source, zone: 'head', impact })
    const spray = sample(blood)
    assert.equal(spray.origin, impact.y)
    assert.ok(spray.points > 0)
  }
})
