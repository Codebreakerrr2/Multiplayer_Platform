import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
type XYZ = [number, number, number]
export class Scenery {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  // Indexed ground patch. Negative alpha reserves the snow material, with
  // road compression and ambient occlusion interpolated in red and green.
  snowPatch(x: number, z: number, width: number, depth: number, packed: Float32Array, shade: Float32Array) {
    for (let j = 0; j <= depth; j++)
      for (let i = 0; i <= width; i++) {
        const n = this.positions.length / 3,
          k = j * (width + 1) + i
        this.positions.push(x + i, -0.012, z + j)
        this.colors.push(packed[k], shade[k], 0, -1)
        if (i && j) this.indices.push(n - width - 2, n - width - 1, n, n - width - 2, n, n - 1)
      }
  }

  face(color: number, points: XYZ[], light = 1) {
    const start = this.positions.length / 3
    // A reserved amber paint swatch identifies glass with a lamp behind it.
    const emissive = color >> 16 === 255 && ((color >> 8) & 255) > 128 && (color & 255) < 144

    for (const p of points) {
      this.positions.push(...p)
      this.colors.push(
        ((color >> 16) * light) / 255,
        (((color >> 8) & 255) * light) / 255,
        ((color & 255) * light) / 255,
        color === 0x4deaff ? 3 : color === 0xaaffc0 ? 2 : emissive ? 1 : 0,
      )
    }
    for (let i = 2; i < points.length; i++) this.indices.push(start, start + i - 1, start + i)
  }

  beam(a: XYZ, b: XYZ, width: number, color: number) {
    const axis = Vector3.FromArray(b).subtractInPlace(Vector3.FromArray(a)).normalize()
    const side = Vector3.Cross(axis, Math.abs(axis.y) > 0.99 ? Vector3.Right() : Vector3.Up())
      .normalize()
      .scaleInPlace(width / 2)
    const up = Vector3.Cross(side, axis)
    const ring = ([x, y, z]: XYZ) =>
      [side, up, side.negate(), up.negate()].map((v): XYZ => [x + v.x, y + v.y, z + v.z])
    const lo = ring(a),
      hi = ring(b)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(color, [lo[i], lo[j], hi[j], hi[i]], i < 2 ? 1 : 0.71)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const corner = (u: number, v: number, t: number): XYZ => [
      x + (u * w * c + t * d * s) / 2,
      y + (v * h) / 2,
      z + (t * d * c - u * w * s) / 2,
    ]
    const lo = [corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)]
    const hi = [corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1)]
    this.face(color, lo, 0.57)
    this.face(color, hi, 1.17)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(color, [lo[i], lo[j], hi[j], hi[i]], [0.92, 0.74, 1, 1.09][i])
    }
  }

  // Horizontal slices support tapered towers and hanging hulls.
  taper(
    x: number,
    y: number,
    z: number,
    h: number,
    r: number,
    top: number,
    color: number,
    n = 16,
    stretch = 1,
  ) {
    const ring = (radius: number, level: number) =>
      Array.from({ length: n }, (_, i): XYZ => {
        const theta = (2 * Math.PI * i) / n
        return [x + Math.cos(theta) * radius * stretch, level, z + Math.sin(theta) * radius]
      })
    const a = ring(r, y),
      b = ring(top, y + h)
    this.face(color, a, 0.75)
    this.face(color, b, 1.14)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.face(color, [a[i], a[j], b[j], b[i]], 0.87 - 0.22 * Math.cos((i * 2 * Math.PI) / n))
    }
  }

  finish(scene: Scene, paint: ShaderMaterial, name = 'Aschenstadt') {
    const data = new VertexData()
    data.positions = this.positions
    data.colors = this.colors
    data.indices = this.indices
    const mesh = new Mesh(name, scene)
    data.applyToMesh(mesh)
    mesh.material = paint
    mesh.isPickable = false
    return mesh
  }
}
