import { Buffer } from '@babylonjs/core/Buffers/buffer'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import type { Point } from '../shared/game'

const stride = 8
const capacity = 8192

/**
 * One vertex stream for all the tapered light trails. Each point consists of
 * two vertices facing the eye. Zero-width endpoints make the triangles joining
 * unrelated strips degenerate, so only one static index buffer is needed.
 */
export class Trails {
  private readonly mesh: Mesh
  private readonly data = new Float32Array(capacity * 2 * stride)
  private readonly buffer: Buffer
  private count = 0

  private x = 0
  private z = 0
  private sin = 0
  private cos = 1
  private eyeX = 0
  private eyeY = 0
  private eyeZ = 0
  private lastX = 0
  private lastY = 0
  private lastZ = 0

  constructor(scene: Scene) {
    this.mesh = new Mesh('Flutspuren', scene)
    this.mesh.alwaysSelectAsActiveMesh = true
    this.mesh.isPickable = false
    this.mesh.setEnabled(false)
    this.buffer = new Buffer(scene.getEngine(), this.data, true, stride)
    // The three vertex views borrow this interleaved buffer.
    this.mesh.onDisposeObservable.addOnce(() => this.buffer.dispose())
    this.mesh.setVerticesBuffer(this.buffer.createVertexBuffer('position', 0, 3))
    this.mesh.setVerticesBuffer(this.buffer.createVertexBuffer('side', 3, 1))
    this.mesh.setVerticesBuffer(this.buffer.createVertexBuffer('tint', 4, 4))
    const indices = new Uint16Array((capacity - 1) * 6)
    for (let i = 0; i < capacity - 1; i++) {
      const n = i * 2
      indices.set([n, n+1, n+2, n+2, n+1, n+3], i * 6)
    }
    this.mesh.setIndices(indices)
    const shader = new ShaderMaterial('Lichtkante', scene, {
      vertexSource: `
        precision highp float;
        attribute vec3 position;
        attribute float side;
        attribute vec4 tint;
        uniform mat4 worldViewProjection;
        varying vec4 color;
        varying float wing;
        void main() {
          color = tint;
          wing = side;
          gl_Position = worldViewProjection * vec4(position,1.);
        }`,
      fragmentSource: `
        precision highp float;
        varying vec4 color;
        varying float wing;
        void main() {
          float d = abs(wing);
          float hot = 1. - smoothstep(.015,.16,d);
          float glow = (1.-d)*(1.-d);
          vec3 beam = mix(color.rgb,vec3(1.),hot);
          float a = glow + .54*(1.-smoothstep(.2,.34,d));
          // A dark central tear with thin, white-hot edges for the rift.
          if (color.a < 0.) {
            float edge = 1.-smoothstep(.018,.087,abs(d-.35));
            beam = mix(vec3(.045,.015,.11),color.rgb,smoothstep(.22,.37,d));
            beam += edge*.94;
            a = 1.-smoothstep(.43,1.,d);
          }
          gl_FragColor = vec4(beam, min(1.,a)*abs(color.a));
        }`,
    }, { attributes: ['position','side','tint'], uniforms: ['worldViewProjection'], needAlphaBlending: true })
    shader.backFaceCulling = false
    this.mesh.material = shader
    // Start compilation with the scene, before the first short windup.
    shader.isReadyForSubMesh(this.mesh, this.mesh.subMeshes[0])
  }

  begin() {
    this.count = 0
    const camera = this.mesh.getScene().activeCamera
    const eye = camera?.parent ? camera.globalPosition : camera?.position
    if (!eye) return
    this.eyeX = eye.x
    this.eyeY = eye.y
    this.eyeZ = eye.z
  }

  origin(point: Point, yaw = 0) {
    this.x = point.x
    this.z = point.z
    this.cos = Math.cos(yaw)
    this.sin = Math.sin(yaw)
  }

  /** Local +Z is the caster's forward vector. Begin and end each strip with width 0. */
  point(x: number, y: number, z: number, width: number, color: number, alpha = 1) {
    if (this.count === capacity) return
    const px = this.x + x * this.cos + z * this.sin
    const pz = this.z + z * this.cos - x * this.sin
    const dx = px - this.lastX, dy = y - this.lastY, dz = pz - this.lastZ
    const vx = px - this.eyeX, vy = y - this.eyeY, vz = pz - this.eyeZ
    const nx = dy * vz - dz * vy, ny = dz * vx - dx * vz, nz = dx * vy - dy * vx
    const size = width / Math.sqrt(1e-10 + nx * nx + ny * ny + nz * nz)
    let k = this.count++ * stride * 2
    for (let s = -1; s <= 1; s += 2) {
      this.data[k++] = px + nx * size * s
      this.data[k++] = y + ny * size * s
      this.data[k++] = pz + nz * size * s
      this.data[k++] = width > 1e-6 ? s : 0
      this.data[k++] = (color >> 16) / 255
      this.data[k++] = (color >> 8 & 255) / 255
      this.data[k++] = (color & 255) / 255
      this.data[k++] = alpha
    }
    this.lastX = px
    this.lastY = y
    this.lastZ = pz
  }

  /** A shard or speed line with a sharp point at both ends. */
  spark(x: number, y: number, z: number, dx: number, dy: number, dz: number,
        width: number, color: number, alpha: number) {
    this.point(x, y, z, 0, color, 0)
    this.point(x + dx * .72, y + dy * .72, z + dz * .72, width, color, alpha)
    this.point(x + dx, y + dy, z + dz, 0, color, 0)
  }

  finish() {
    this.mesh.setEnabled(this.count > 1)
    if (this.count > 1) {
      this.buffer.updateDirectly(this.data, 0, this.count * 2)
      this.mesh.subMeshes[0].indexCount = (this.count - 1) * 6
    }
  }
}
