import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { castShadows } from '../client/castShadows'
import { createHero } from '../client/hero'

test('Figur und Bodenschatten verwenden die Knochenpose desselben Frames', (t) => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => {
    scene.dispose()
    engine.dispose()
  })
  const camera = new FreeCamera('view', new Vector3(0, 3, -4), scene)
  camera.setTarget(new Vector3(0, 1, 0))
  const hero = createHero(scene, false)
  const mesh = hero.root.getChildMeshes().find((m) => m.skeleton)!
  const rig = mesh.skeleton!
  const shadow = castShadows(scene)
  let duringShadow = 0
  shadow.update = () => {
    // Translation of the skinned pelvis, as seen by the shadow callback.
    duringShadow = rig.getTransformMatrices(mesh)[13]
  }
  scene.render()
  rig.bones[0].setPosition(new Vector3(0, 0.63, 0))
  scene.render()
  const drawn = rig.getTransformMatrices(mesh)[13]
  assert.ok(drawn < -0.25, 'the new pose should lower the pelvis')
  assert.equal(duringShadow, drawn)
})
