// Run from the repository root with a local directory of original CC0 GLBs.
// Keep the asset compiler out of both the game and server dependency graphs.
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { NodeIO } from '@gltf-transform/core'
import { simplify, reorder, prune, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import sources from './sources.json' with { type: 'json' }
const io = new NodeIO()
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
await mkdir('public/valley', { recursive: true })
const targets = {
  'brick-bakery-shop': ['diner', 1024, 0.69],
  'abandoned-gas-station': ['service', 1024, 0.76],
  'portable-generator': ['generator', 512, 0.38],
  'electrical-transformer-model': ['forge', 512, 0.37],
  'sci-fi-supply-crate': ['cache', 512, 0.38],
  'brass-ship-bell': ['bell', 512, 0.42],
}
for (const [slug, sha] of Object.entries(sources)) {
  const bytes = await readFile(join(process.argv[2], slug + '.glb'))
  if (createHash('sha256').update(bytes).digest('hex') !== sha)
    throw Error('Review changed source and license: ' + slug)
  const [name, size, ratio] = targets[slug]
  const doc = await io.readBinary(bytes)
  const root = doc.getRoot(),
    mesh = root.listMeshes()[0],
    primitive = mesh.listPrimitives()[0]
  mesh.setName(name)
  const pos = primitive.getAttribute('POSITION')
  // Local metres. Align doors, the shop plinth and the two pump islands with
  // the old independent solids. Sink the model's concrete pad below the street.
  if (name === 'diner' || name === 'service') {
    for (let i = 0; i < pos.getCount(); i++) {
      const [x, y, z] = pos.getElement(i, [])
      if (name === 'diner') pos.setElement(i, [(x - 0.015) * 10.92, (y + 0.946) * 5.87, (z - 0.414) * 10.25])
      else {
        const forecourt = z > -0.235
        const pump = forecourt && y < 0.255 && z > 0.1 && z < 0.74 && Math.abs(x) < 0.57
        const u = pump ? Math.sign(x) * (4.5 + (Math.abs(x) - 0.34) * 5.2) : (x + 0.078) * 10.8
        const v = pump ? (z - 0.405) * 4.5 : forecourt ? (z - 0.405) * 6.55 : (z + 0.3) * 9.25 - 4.85
        const h = (y + 0.47) * 5.7
        pos.setElement(i, [u, h, v])
      }
    }
  }
  const base = primitive.getMaterial().getBaseColorTexture()
  for (const texture of root.listTextures()) {
    const color = texture === base
    const pipeline = sharp(texture.getImage()).resize(color ? size : Math.min(size, 512))
    if (color) pipeline.modulate({ saturation: 0.76 })
    texture
      .setImage(await pipeline.jpeg({ quality: color ? 89 : 83, chromaSubsampling: '4:4:4' }).toBuffer())
      .setMimeType('image/jpeg')
  }
  await doc.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 }),
    prune(),
    reorder({ encoder: MeshoptEncoder }),
  )
  const result = await io.writeBinary(doc)
  await io.write('public/valley/' + name + '.glb', doc)
  console.log(slug, name, primitive.getIndices().getCount() / 3, result.byteLength)
}
