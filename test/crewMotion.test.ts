import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Scene } from '@babylonjs/core/scene'
import { builds } from '../shared/crew'
import { crewStyle } from '../client/crewStyle'
import { Simulation } from '../server/simulation'
import { createActor } from '../client/actors'
import { crowd } from '../client/crowd'
import { fallTime, type CrewHit } from '../client/crewMotion'
import { POWERS, groundAt, HZ, type Enemy, type Snapshot } from '../shared/game'

const enemy: Enemy = {
  id: 1,
  kind: 'driver',
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  hp: 95,
  height: 0,
  stagger: 0,
  attacking: false,
  leaping: false,
  pulled: false,
}
const hit: CrewHit = {
  type: 'hit',
  player: 'a',
  enemy: 1,
  source: 'katana',
  damage: 26,
  kill: false,
  yaw: Math.PI,
  x: 0,
  y: 0,
  z: 0,
}

function rig(kind: Enemy['kind']) {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    actor = createActor(scene, kind, 1)
  const mesh = actor.root.getChildMeshes()[0],
    bones = mesh.skeleton!.bones
  const p = { ...enemy, kind }
  function step(tick: number, fps: number, long = false) {
    actor.root.position.set(p.x, p.y, p.z)
    actor.root.rotation.y = p.yaw
    actor.update(p, tick, 1 / fps, 1, long)
    actor.root.computeWorldMatrix(true)
    mesh.computeWorldMatrix(true)
    bones[6].computeAbsoluteMatrices()
  }
  return { engine, actor, mesh, bones, p, step }
}

test('All three gaits plant the support boot in world space at different display rates', () => {
  for (const kind of ['driver', 'runner', 'heavy'] as const)
    for (const fps of [30, 60, 120]) {
      const { engine, mesh, bones, p, step } = rig(kind)
      let last = 0,
        locked = 0
      for (let f = 0; f < fps * 2; f++) {
        p.z = (f * builds[kind].speed) / fps
        step((f * HZ) / fps, fps)
        const ankle = bones[10].getAbsolutePosition(mesh)
        if (Math.abs(ankle.y - 0.1 * mesh.scaling.y) < 0.001 && Math.abs(ankle.z - last) < 0.001) locked++
        last = ankle.z
      }
      assert.ok(locked > fps * 0.25, kind + ' at ' + fps + 'Hz: ' + locked + ' locked frames')
      engine.dispose()
    }
})

test('The ankle stays over the ramp while the root rises between snapshots', () => {
  const { engine, mesh, bones, p, step } = rig('driver')
  p.yaw = Math.PI / 2
  p.z = -9
  let planted = 0
  for (let f = 0; f < 90; f++) {
    p.x = -14 + (f * 2.1) / 60
    p.y = groundAt(p.x, p.z)
    step(f / 2, 60)
    const ankle = bones[10].getAbsolutePosition(mesh)
    const height = ankle.y - groundAt(ankle.x, ankle.z)
    assert.ok(height > 0.1 * mesh.scaling.y - 0.001)
    if (height < 0.1 * mesh.scaling.y + 0.001) planted++
  }
  assert.ok(planted > 25)
  engine.dispose()
})

test('Swipes and leaps anticipate contact, reach on the final attack tick and recover', () => {
  for (const [kind, duration] of [
    ['driver', 14],
    ['heavy', 21],
    ['runner', 10],
    ['runner', 17],
  ] as const) {
    const { engine, bones, p, step } = rig(kind)
    const pitch = []
    for (let tick = 0; tick <= duration + 12; tick++) {
      p.attacking = tick < duration
      p.leaping = p.attacking && duration === 17 && tick >= 9
      step(tick, HZ, duration === 17)
      pitch.push(bones[0].getRotation().x)
    }
    assert.ok(pitch[duration - 1] > pitch[Math.floor(duration * 0.5)] + 0.28)
    assert.ok(pitch[duration - 1] > pitch[duration + 12] + 0.1)
    engine.dispose()
  }
})

test('A second hit immediately replaces the first recoil in the new impact direction', () => {
  const { actor, mesh, step, engine } = rig('driver')
  actor.react({ ...hit, yaw: Math.PI / 2 })
  step(0, HZ)
  assert.ok(mesh.position.x > 0)
  actor.react({ ...hit, yaw: -Math.PI / 2 })
  step(1, HZ)
  assert.ok(mesh.position.x < 0)
  engine.dispose()
})

test('Server removal leaves a full-size, falling visual body only for the clip duration', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    actors = crowd(scene)
  const a: Snapshot = {
    tick: 0,
    round: 0,
    phase: 'playing',
    disconnected: false,
    solo: false,
    left: 1,
    kills: 0,
    players: [],
    enemies: [{ ...enemy }],
    cores: [],
  }
  const gone = { ...a, tick: 2, enemies: [] }
  const c = { x: 6, z: 0 }
  actors.update(0, 1 / HZ, a, gone, 0.5, c, c)
  const body = scene.meshes.find((m) => m.name === 'driver' && m.isEnabled())!
  actors.hit({ ...hit, kill: true })
  for (let i = 0; i < 20; i++) actors.update(i / HZ, 1 / HZ, gone, gone, 0, c, c)
  assert.equal(body.scaling.y, builds.driver.scale[1])
  assert.ok(Math.abs(body.rotationQuaternion!.x) > 0.6)
  assert.deepEqual(a.enemies[0], enemy)
  for (let i = 20; i < fallTime * HZ + 2; i++) actors.update(i / HZ, 1 / HZ, gone, gone, 0, c, c)
  assert.ok(body.isDisposed())
  engine.dispose()
})

test('A hit arriving ahead of the spawn snapshot still makes the new actor recoil', (t) => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => engine.dispose())
  const actors = crowd(scene)
  const before = new Simulation(true).state
  const born = { ...before, tick: 2, enemies: [enemy] }
  const eye = { x: 6, z: 0 }
  actors.hit({ ...hit, yaw: -Math.PI / 2 })
  // Events arrive ahead of the delayed render playhead.
  actors.update(0, 1 / HZ, before, born, 0.5, eye, eye)
  actors.update(1 / HZ, 1 / HZ, born, born, 0, eye, eye)
  actors.update(2 / HZ, 1 / HZ, born, born, 0, eye, eye)
  const body = scene.meshes.find((m) => m.name === 'driver' && m.isEnabled())!
  assert.ok(body.position.x < -0.01, 'the first visible pose recoils in the hit direction')
})

test('Two renderers follow three real Katana hits from a two-player simulation at different frame rates', () => {
  const sim = new Simulation()
  for (const id of ['a', 'b']) {
    sim.add(id)
    sim.ready(id)
  }
  const state = sim.state
  Object.assign(state.players[0], { x: 4, z: -7 })
  state.enemies.length = 2
  Object.assign(state.enemies[0], { x: 2, z: -7 })
  const clients = [1, 3].map((frames, i) => {
    const engine = new NullEngine(),
      scene = new Scene(engine),
      actors = crowd(scene)
    const eye = state.players[i]
    actors.update(0, 1 / HZ, state, state, 0, eye, eye)
    const mesh = scene.meshes.find((m) => m.name === 'driver' && m.isEnabled())!
    return { engine, actors, mesh, eye, frames }
  })
  const hits = []
  for (let seq = 1; seq <= 80; seq++) {
    const a = structuredClone(state)
    sim.input('a', {
      seq,
      round: state.round,
      forward: 0,
      right: 0,
      yaw: -Math.PI / 2,
      pitch: 0,
      sprint: false,
      dash: false,
      jump: false,
      melee: [1, 11, 22].includes(seq),
      power: null,
    })
    const events = sim.step().filter((e) => e.type === 'hit' && e.enemy === 1)
    for (const e of events)
      if (e.type === 'hit') {
        hits.push(e.damage)
        for (const client of clients) client.actors.hit(e)
      }
    for (const { actors, eye, frames } of clients)
      for (let f = 0; f < frames; f++) actors.update(0, 1 / HZ / frames, a, state, f / frames, eye, eye)
    if (events.length) {
      for (const { mesh } of clients) assert.equal(mesh.material?.name, 'Treibgut')
    }
    if (seq === 46)
      for (const { mesh } of clients) {
        assert.equal(mesh.isEnabled(), false)
        const parts = mesh
          .parent!.getChildMeshes()
          .filter((m) => m.name === 'katana-upper' || m.name === 'katana-lower')
        assert.equal(parts.length, 2)
        const centres = parts.map((part, index) =>
          Vector3.TransformCoordinates(new Vector3(0, index ? 1.39 : 0.56, 0), part.computeWorldMatrix(true)),
        )
        assert.ok(Vector3.Distance(centres[0], centres[1]) > 1.5)
      }
  }
  assert.deepEqual(hits, [26, 28, 49])
  for (const { engine, mesh } of clients) {
    assert.ok(mesh.isDisposed())
    engine.dispose()
  }
})

test('All eleven standard and runner outfits settle at ground level and release both panels, shadows and skeletons across rounds', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  const impacts: unknown[] = []
  const actors = crowd(scene, (p) => impacts.push(p))
  const empty = new Simulation(true).state
  const eye = { x: 10, z: -4 }
  const sizes = () => [
    scene.meshes.length,
    scene.skeletons.length,
    scene.transformNodes.length,
    scene.materials.length,
    scene.geometries.length,
  ]
  let baseline: number[] = []
  for (let n = 0; n < 4; n++) {
    const enemies = Array.from(
      { length: 11 },
      (_, i): Enemy => ({ ...enemy, id: i + 1, kind: i < 8 ? 'driver' : 'runner', x: 3, z: -4, yaw: 1.55 }),
    )
    if (n === 2) for (const e of enemies) Object.assign(e, { x: -12.25, z: -9.2, y: groundAt(-12.25, -9.2) })
    const frame = { ...empty, enemies }
    actors.update(0, 1 / 60, frame, frame, 0, eye, eye)
    for (const e of enemies)
      actors.hit({
        ...hit,
        enemy: e.id,
        source: n % 2 ? 'cut' : 'katana',
        kill: true,
        blade: { reaction: 'diagonal', step: n % 2 ? 'cut' : 3 },
      })
    for (let i = 0; i < 60; i++) actors.update(0, 1 / 60, empty, empty, 0, eye, eye)
    const parts = scene.meshes.filter((m) => ['katana-upper', 'katana-lower'].includes(m.name))
    assert.equal(parts.length, 2 * enemies.length)
    assert.equal(impacts.length, parts.length * (n + 1))
    for (const part of parts) {
      const world = part.computeWorldMatrix(true)
      const vertices = part.getPositionData(true)!
      let low = Infinity
      for (let j = 0; j < vertices.length; j += 3) {
        const v = Vector3.TransformCoordinates(Vector3.FromArray(vertices, j), world)
        low = Math.min(low, v.y - groundAt(v.x, v.z))
      }
      assert.ok(
        Math.abs(low) < 0.001,
        part.name + ' round ' + n + ' part ' + parts.indexOf(part) + ' support ' + low,
      )
      assert.equal(part.material?.name, 'Treibgut')
    }
    if (n % 2) actors.reset()
    else for (let i = 0; i < 40; i++) actors.update(0, 1 / 60, empty, empty, 0, eye, eye)
    assert.ok(parts.every((m) => m.isDisposed()))
    assert.equal(scene.skeletons.length, 0)
    if (!n) baseline = sizes()
    else assert.deepEqual(sizes(), baseline)
  }
  engine.dispose()
})

test('Push and pull never create Katana panels', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    actors = crowd(scene)
  const empty = new Simulation(true).state,
    frame = { ...empty, enemies: [enemy] }
  for (const source of ['push', 'pull'] as const) {
    actors.update(0, 1 / 60, frame, frame, 0, enemy, enemy)
    actors.hit({ ...hit, source, kill: true })
    actors.update(0, 1 / 60, empty, empty, 0, enemy, enemy)
    assert.ok(!scene.meshes.some((m) => m.name.startsWith('katana-')))
    actors.reset()
  }
  engine.dispose()
})

test('Only lethal gun headshots detach the complete head and release its rig after landing', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  let landed = 0
  const actors = crowd(scene, () => landed++)
  const empty = new Simulation(true).state
  const eye = { x: 9, z: -4 }
  const heads = () => scene.meshes.filter((m) => m.name === 'detached-head')
  const enemies = Array.from(
    { length: 6 },
    (_, i): Enemy => ({
      ...enemy,
      id: i + 1,
      kind: i < 4 ? 'driver' : 'runner',
      x: 3,
      z: -4,
      yaw: 1.55,
    }),
  )
  const frame = { ...empty, enemies }
  const draw = (state: Snapshot, dt = 1 / 60) => actors.update(0, dt, state, state, 0, eye, eye)
  draw(frame)
  actors.hit({ ...hit, source: 'pistol', zone: 'head', kill: false })
  actors.hit({ ...hit, enemy: 2, source: 'shotgun', zone: 'body', kill: true })
  draw(frame)
  assert.equal(heads().length, 0)
  actors.reset()
  let baseline = 0
  for (const fps of [30, 90, 60]) {
    draw(frame)
    for (const e of enemies)
      actors.hit({
        ...hit,
        enemy: e.id,
        source: e.id % 3 === 0 ? 'rifle' : e.id % 2 ? 'pistol' : 'shotgun',
        zone: 'head',
        kill: true,
        yaw: -Math.PI / 2,
      })
    draw(frame, 1 / fps)
    const parts = heads()
    assert.equal(parts.length, 6)
    for (let i = 0; i < fps * 0.25; i++) draw(empty, 1 / fps)
    for (const part of parts) {
      assert.equal(part.material?.name, 'Treibgut')
      const world = part.computeWorldMatrix(true),
        vertices = part.getPositionData(true)!
      let peak = -Infinity,
        side = 0
      for (let j = 0; j < vertices.length; j += 3) {
        const v = Vector3.TransformCoordinates(Vector3.FromArray(vertices, j), world)
        peak = Math.max(peak, v.y)
        side = Math.max(side, Math.abs(v.z + 4))
      }
      assert.ok(peak > 2.05 && side > 0.85, String([peak, side]))
    }
    for (let i = 0; i < fps * 0.96; i++) draw(empty, 1 / fps)
    assert.equal(landed, 6)
    landed = 0
    for (const part of parts) {
      const world = part.computeWorldMatrix(true),
        vertices = part.getPositionData(true)!
      let low = Infinity
      for (let j = 0; j < vertices.length; j += 3) {
        const v = Vector3.TransformCoordinates(Vector3.FromArray(vertices, j), world)
        low = Math.min(low, v.y - groundAt(v.x, v.z))
      }
      assert.ok(Math.abs(low) < 0.001, 'head at ground level: ' + low)
    }
    if (fps === 60) actors.reset()
    else for (let i = 0; i < fps * 0.45; i++) draw(empty, 1 / fps)
    assert.ok(parts.every((m) => m.isDisposed()))
    assert.equal(scene.skeletons.length, 0)
    assert.equal(scene.transformNodes.length, 0)
    baseline ||= scene.meshes.length
    assert.equal(scene.meshes.length, baseline)
  }
  engine.dispose()
})

test('A high dimension cut keeps both pieces alive through landing and then releases them', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  let landed = 0
  const actors = crowd(scene, () => landed++)
  const empty = new Simulation(true).state
  const flying = { ...enemy, x: 3, z: -4, height: 14, pulled: true }
  const eye = { x: 8, z: -4 }
  const frame = { ...empty, enemies: [flying] }
  actors.update(0, 1 / 60, frame, frame, 0, eye, eye)
  actors.hit({
    ...hit,
    x: 3,
    y: 14,
    z: -4,
    source: 'cut',
    kill: true,
    blade: { step: 'cut', reaction: 'diagonal' },
  })
  const draw = (n: number) => {
    for (let i = 0; i < n; i++) actors.update(0, 1 / 60, empty, empty, 0, eye, eye)
  }
  draw(92)
  assert.equal(landed, 2)
  const parts = scene.meshes.filter((m) => m.name === 'katana-upper' || m.name === 'katana-lower')
  assert.equal(parts.length, 2)
  for (const part of parts) assert.ok(part.visibility > 0.5)
  draw(40)
  assert.ok(parts.every((m) => m.isDisposed()))
  assert.equal(scene.skeletons.length, 0)
  engine.dispose()
})

test('Ten rigs use repeatable, distinct gait phases and different poses even within the same role', () => {
  const styles = Array.from({ length: 10 }, (_, i) => crewStyle(i + 1, 'driver'))
  assert.deepEqual(
    styles,
    styles.map((_, i) => crewStyle(i + 1, 'driver')),
  )
  assert.equal(new Set(styles.map((s) => s.phase)).size, 10)
  for (const key of ['walk', 'attack', 'lead', 'crumple'] as const)
    assert.ok(new Set(styles.map((s) => s[key])).size >= 2)
  const engine = new NullEngine(),
    scene = new Scene(engine)
  const pose = (id: number) => {
    const actor = createActor(scene, 'driver', id)
    for (let tick = 0; tick < 20; tick++)
      actor.update({ ...enemy, id, z: tick * 0.07, travel: tick * 0.07 }, tick, 1 / HZ, 1)
    const bones = actor.root.getChildMeshes()[0].skeleton!.bones
    const signature = bones
      .slice(0, 6)
      .map((b) => b.getRotation().x.toFixed(3))
      .join(',')
    actor.dispose()
    return signature
  }
  const first = styles.map((_, i) => pose(i + 1))
  assert.equal(new Set(first).size, 10)
  assert.equal(pose(3), first[2])
  engine.dispose()
})

test('Mass changes actual pull and push displacement, lift and grounded recovery steps', () => {
  for (const power of ['pull', 'push'] as const) {
    const sampleRole = (kind: Enemy['kind']) => {
      const sim = new Simulation(true, true)
      sim.add('a')
      sim.ready('a')
      const { players, enemies, round } = sim.state
      assert.equal(enemies.length, 10)
      const target = enemies.find((e) => e.kind === kind)!
      enemies.splice(0, enemies.length, target)
      const p = players[0]
      sim.input('a', {
        seq: 1,
        round,
        yaw: -Math.PI / 2,
        pitch: 0.23,
        forward: 0,
        right: 0,
        sprint: false,
        jump: false,
        dash: false,
        melee: false,
        power,
      })
      for (let i = 0; i < POWERS[power].windup; i++) sim.step()
      Object.assign(target, { x: p.x - 5, z: p.z })
      const cast = sim.step()
      assert.ok(cast.some((e) => e.type === 'hit' && e.source === power))
      return { travel: Math.abs(target.x - (p.x - 5)), height: target.height, steps: target.catchCycles }
    }
    const runner = sampleRole('runner'),
      normal = sampleRole('driver'),
      heavy = sampleRole('heavy')
    assert.ok(runner.travel > normal.travel && normal.travel > heavy.travel * 1.8)
    assert.ok(runner.height > normal.height && normal.height > heavy.height)
    assert.ok(heavy.steps! > 0)
  }
})

test('Special rigs have a complete skin, a dedicated maul joint and bounded death lifetimes', () => {
  for (const kind of ['spitter', 'hammerBoss'] as const) {
    const { engine, actor, mesh, bones, p, step } = rig(kind)
    try {
      assert.equal(bones.length, kind === 'hammerBoss' ? 13 : 12)
      if (kind === 'hammerBoss') assert.equal(bones[12].getParent(), bones[5])
      const indices = mesh.getVerticesData('matricesIndices')!
      assert.ok(indices.every((j) => j < bones.length))
      assert.ok(mesh.getVerticesData('position')!.every(Number.isFinite))
      p.attacking = true
      p.attackStart = 0
      p.attackTicks = builds[kind].strike
      for (const mode of ['slam', 'sweep', 'rush'] as const) {
        p.verdict = mode
        for (let tick = 0; tick <= p.attackTicks; tick++) {
          step(tick, HZ)
          assert.ok(bones.every((b) => b.rotationQuaternion.asArray().every(Number.isFinite)))
        }
      }
      const death = { ...hit, kill: true }
      actor.react(death)
      for (let tick = 0; tick <= 25; tick++) actor.update(p, tick, 1 / HZ, 1, false, death, tick / HZ)
      assert.ok(mesh.position.asArray().every(Number.isFinite))
      actor.dispose()
      assert.ok(mesh.isDisposed())
    } finally {
      engine.dispose()
    }
  }
})

test('Eisenrichter keeps both palms on the sideways haft through idle, walk and pursuit', () => {
  const { engine, bones, p, step } = rig('hammerBoss')
  try {
    for (let frame = 0; frame < 240; frame++) {
      const speed = [0, builds.hammerBoss.speed, 5.8, 0][Math.floor(frame / 60)]
      p.z += speed / 60
      step((frame * HZ) / 60, 60)
      bones[0].computeAbsoluteMatrices()
      const haft = bones[12].getAbsoluteMatrix()
      const axis = Vector3.TransformNormal(Vector3.Up(), haft)
      assert.ok(axis.x > 0.96)
      const palm = Vector3.TransformCoordinates(
        new Vector3(-0.13, -0.39, 0.015),
        bones[3].getAbsoluteMatrix(),
      )
      const grip = Vector3.TransformCoordinates(palm, haft.clone().invert())
      assert.ok(Math.hypot(grip.x, grip.z) < 0.001 && grip.y < -0.2 && grip.y > -1)
    }
  } finally {
    engine.dispose()
  }
})

test('Eisenrichter braces against a core with planted feet and releases after collapse', () => {
  const base = rig('hammerBoss'),
    pulled = rig('hammerBoss')
  try {
    let peak = 0
    for (let tick = 0; tick < 60; tick++) {
      pulled.actor.resistCore(tick < 30 ? Math.PI / 2 : undefined)
      base.step(tick, HZ)
      pulled.step(tick, HZ)
      pulled.bones[8].computeAbsoluteMatrices()
      const delta = Math.abs(base.bones[0].rotationQuaternion.z - pulled.bones[0].rotationQuaternion.z)
      if (tick < 30) peak = Math.max(peak, delta)
      if (tick === 59) assert.ok(delta < 0.001)
      for (const foot of [10, 11])
        assert.ok(
          Math.abs(pulled.bones[foot].getAbsolutePosition(pulled.mesh).y - 0.1 * pulled.mesh.scaling.y) <
            0.003,
          [tick, foot, pulled.bones[foot].getAbsolutePosition(pulled.mesh).y, pulled.mesh.scaling.y].join(
            ', ',
          ),
        )
    }
    assert.ok(peak > 0.08)
  } finally {
    base.engine.dispose()
    pulled.engine.dispose()
  }
})

test('The conjurer uses a separate train joint, a two-hand cast and disposable skinned geometry', () => {
  const { engine, actor, mesh, bones, p, step } = rig('fireMage')
  try {
    assert.equal(bones[12].name, 'train')
    step(0, 30)
    const arm = bones[4].rotationQuaternion.clone()
    Object.assign(p, { attacking: true, attackStart: 1, attackTicks: 32 })
    for (let i = 1; i < 30; i++) step(i, 30)
    assert.ok(Math.abs(arm.x - bones[4].rotationQuaternion.x) > 0.25)
    const scene = mesh.getScene()
    actor.dispose()
    assert.equal(scene.skeletons.length, 0)
    assert.ok(mesh.isDisposed())
  } finally {
    engine.dispose()
  }
})
