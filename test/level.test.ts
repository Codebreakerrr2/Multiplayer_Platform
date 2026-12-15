import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { pierMesh } from '../client/terminalSurface'
import { BLOCKS, groundAt, HALF_X, HALF_Z } from '../shared/level'

test('Steg, Rampen und Abbruchkanten ergeben denselben Boden in Babylon und in der Simulation', () => {
  const engine = new NullEngine()
  try {
    const positions = pierMesh(new Scene(engine)).getVerticesData('position')!
    const breaches = BLOCKS.filter((b) => b.kind === 'breach')
    // Offset from the edges so each sample falls inside exactly one tile or a breach.
    for (let x = -HALF_X + 0.043; x < HALF_X; x += 0.1)
      for (let z = -HALF_Z + 0.026; z < HALF_Z; z += 0.1) {
        let y: number | undefined
        for (let i = 0; i < positions.length; i += 12) {
          if (x < positions[i] || x >= positions[i + 3] || z < positions[i + 2] || z >= positions[i + 8])
            continue
          assert.equal(y, undefined, 'Überlappende Bodenplatten')
          const t = (x - positions[i]) / (positions[i + 3] - positions[i])
          y = positions[i + 1] + t * (positions[i + 4] - positions[i + 1])
        }
        const missing = breaches.some((b) => Math.abs(x - b.x) < b.hx && Math.abs(z - b.z) < b.hz)
        assert.equal(y === undefined, missing)
        if (y !== undefined) assert.ok(Math.abs(y - groundAt(x, z)) < 1e-4)
      }
  } finally {
    engine.dispose()
  }
})
