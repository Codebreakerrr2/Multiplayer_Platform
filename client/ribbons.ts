import { Buffer } from '@babylonjs/core/Buffers/buffer'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import type { Point } from '../shared/game'
import { groundAt } from '../shared/level'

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
  private y = 0
  private z = 0
  private sin = 0
  private cos = 1
  private eyeX = 0
  private eyeY = 0
  private eyeZ = 0
  private lastX = 0
  private lastY = 0
  private lastZ = 0

  constructor(
    scene: Scene,
    private readonly liquid = false,
  ) {
    this.mesh = new Mesh(liquid ? 'Blutspuren' : 'Flutspuren', scene)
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
      indices.set([n, n + 1, n + 2, n + 2, n + 1, n + 3], i * 6)
    }
    this.mesh.setIndices(indices)
    const shader = new ShaderMaterial(
      liquid ? 'Blut' : 'Lichtkante',
      scene,
      {
        vertexSource: `
        precision highp float;
        attribute vec3 position;
        attribute float side;
        attribute vec4 tint;
        uniform mat4 worldViewProjection;
        varying vec4 color;
        varying float wing;
        varying vec3 worldPoint;
        void main() {
          worldPoint = position;
          color = tint;
          wing = side;
          gl_Position = worldViewProjection * vec4(position,1.);
        }`,
        fragmentSource: liquid
          ? `
        precision highp float;
        varying vec4 color;
        varying float wing;
        varying vec3 worldPoint;
        void main(){
          bool floorMark = wing > 2.;
          float v = floorMark ? wing-4. : wing;
          float d = abs(v);
          float light = 1.-smoothstep(.05,.94,d);
          vec3 dye = color.rgb*(.54+.53*light);
          if(floorMark){
            vec2 p = worldPoint.xz;
            float grain = sin(p.x*11.+2.*sin(p.y*7.))+0.55*sin(p.y*24.+p.x*8.);
            float shine = sin(p.y*18.+grain*3.+sin(p.x*7.));
            dye *= .86+.085*grain;
            dye += vec3(.23,.054,.042)*smoothstep(.84,1.,shine)*smoothstep(.35,1.32,grain)*light;
          }else{
            float glint = 1.-smoothstep(.045,.19,abs(v+.36));
            dye += vec3(.37,.105,.08)*glint;
          }
          gl_FragColor=vec4(dye,color.a*(1.-smoothstep(.8,1.,d)));
        }`
          : `
        precision highp float;
        varying vec4 color;
        varying float wing;
        varying vec3 worldPoint;
        void main() {
          if(wing>14.){
            float v=wing-16.;
            float d=abs(v);
            float glint=1.-smoothstep(.0,.17,abs(v+.21));
            vec3 dye=mix(color.rgb,vec3(.09,.002,.013),smoothstep(.29,.83,d));
            gl_FragColor=vec4(dye+vec3(.34,.14,.08)*glint,color.a*(1.-smoothstep(.74,1.,d)));
            return;
          }
          if(wing>10.){
            vec3 p=worldPoint*9.;
            float curl=sin(p.x+cos(p.y*1.7)+p.z)+.55*cos(p.z*2.-p.y);
            float d=abs(wing-12.)+.105*curl;
            float rim=smoothstep(.35,.76,d);
            vec3 rgb=mix(vec3(.006,.006,.007),color.rgb*1.16,rim);
            gl_FragColor=vec4(rgb,color.a*(1.-smoothstep(.72,1.,d)));
            return;
          }
          if(wing>6.){
            vec3 p=worldPoint*8.;
            float edge=abs(wing-8.);
            float v=sin(p.x+p.y*.63+cos(p.z*1.7))+cos(p.z*.86-p.y*.72+sin(p.x*1.4));
            float vein=sin(p.y*2.+v*2.+p.z);
            float fuel=clamp(1.-edge+.18*v+.065*vein,0.,1.);
            vec3 hot=mix(color.rgb*.56,vec3(1.,.79,.24),pow(fuel,3.8));
            gl_FragColor=vec4(hot+color.rgb*.35,smoothstep(.04,.53,fuel)*color.a*(1.-smoothstep(.72,1.,edge)));
            return;
          }
          // Mist and dust have a soft painted edge without the bright centre.
          if (wing > 2.) {
            float opacity = 1. - smoothstep(.56,1.,abs(wing - 4.));
            gl_FragColor = vec4(color.rgb, opacity*color.a);
            return;
          }
          float d = abs(wing);
          float hot = 1. - smoothstep(.015,.16,d);
          float glow = (1.-d)*(1.-d);
          vec3 beam = mix(color.rgb,vec3(1.),hot);
          float a = glow + .54*(1.-smoothstep(.2,.34,d));
          // Opposite lips of a rift refract violet and cyan. A white filament
          // separates each coloured edge from the dark opening.
          if (color.a < 0.) {
            float edge = 1.-smoothstep(.024,.105,abs(d-.31));
            vec3 lip = wing < 0. ? vec3(.51,.29,1.) : color.rgb;
            beam = mix(vec3(.007,.009,.049),lip,smoothstep(.16,.33,d));
            beam += vec3(.94,1.,1.)*edge;
            a = 1.-smoothstep(.47,1.,d);
          }
          gl_FragColor = vec4(beam, min(1.,a)*abs(color.a));
        }`,
      },
      {
        attributes: ['position', 'side', 'tint'],
        uniforms: ['worldViewProjection'],
        needAlphaBlending: true,
      },
    )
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

  origin(point: Point & { y?: number }, yaw = 0) {
    this.x = point.x
    this.y = point.y ?? groundAt(point.x, point.z)
    this.z = point.z
    this.cos = Math.cos(yaw)
    this.sin = Math.sin(yaw)
  }

  /** Local +Z is the caster's forward vector. Begin and end each strip with width 0. */
  point(
    x: number,
    y: number,
    z: number,
    width: number,
    color: number,
    alpha = 1,
    mist: boolean | 'flame' | 'black' | 'thread' = false,
  ) {
    const px = this.x + x * this.cos + z * this.sin
    const pz = this.z + z * this.cos - x * this.sin
    this.vertex(px, this.y + y, pz, width, color, alpha, mist)
  }

  groundY(x: number, z: number) {
    return groundAt(this.x + x * this.cos + z * this.sin, this.z + z * this.cos - x * this.sin) - this.y
  }

  /** Follow each ramp, breaking the strip instead of bridging a ledge. */
  surface(x: number, offset: number, z: number, width: number, color: number, alpha = 1) {
    const px = this.x + x * this.cos + z * this.sin
    const pz = this.z + z * this.cos - x * this.sin
    const y = groundAt(px, pz) + offset
    if (this.count && Math.abs(y - this.lastY) > 0.42) {
      this.vertex(this.lastX, this.lastY, this.lastZ, 0, color, alpha)
      this.vertex(px, y, pz, 0, color, alpha)
    }
    this.vertex(px, y, pz, width, color, alpha)
  }

  // Vary each patch outline in the ground plane and break it at ledges.
  stain(x: number, z: number, radius: number, color: number, alpha: number) {
    const seed = x * 23 + z * 13
    const steps = radius > 0.16 ? 6 : 2
    const base = this.groundY(x, z)
    for (let i = -steps; i <= steps; i++) {
      const t = i / steps
      const along = z + radius * 1.31 * t
      const across = x + radius * 0.19 * Math.sin(seed + 3 * i)
      const px = this.x + across * this.cos + along * this.sin
      const pz = this.z + along * this.cos - across * this.sin
      this.vertex(
        px,
        groundAt(px, pz) + 0.018,
        pz,
        Math.abs(groundAt(px, pz) - this.y - base) > 0.26
          ? 0
          : radius * Math.sqrt(1 - t * t) * (1 + 0.21 * Math.sin(seed + i * 4.7)),
        color,
        alpha,
        true,
        true,
      )
    }
  }

  private vertex(
    px: number,
    y: number,
    pz: number,
    width: number,
    color: number,
    alpha: number,
    mist: boolean | 'flame' | 'black' | 'thread' = false,
    flat = false,
  ) {
    if (this.count === capacity) return
    // Both endpoints of every spark collapse to a point. Only its centre
    // needs a normal, so avoid the normalisation work on the other two.
    const wide = width > 1e-6
    let nx = 0,
      ny = 0,
      nz = 0
    if (flat) {
      nx = width * this.cos
      nz = -width * this.sin
    } else if (wide) {
      const dx = px - this.lastX,
        dy = y - this.lastY,
        dz = pz - this.lastZ
      const vx = px - this.eyeX,
        vy = y - this.eyeY,
        vz = pz - this.eyeZ
      nx = dy * vz - dz * vy
      ny = dz * vx - dx * vz
      nz = dx * vy - dy * vx
      const size = width / Math.sqrt(1e-10 + nx * nx + ny * ny + nz * nz)
      nx *= size
      ny *= size
      nz *= size
    }
    let k = this.count++ * stride * 2
    for (let s = -1; s <= 1; s += 2) {
      this.data[k++] = px + nx * s
      this.data[k++] = y + ny * s
      this.data[k++] = pz + nz * s
      this.data[k++] =
        (this.liquid
          ? flat
            ? 4
            : 0
          : mist === 'thread'
            ? 16
            : mist === 'black'
              ? 12
              : mist === 'flame'
                ? 8
                : mist
                  ? 4
                  : 0) + (wide ? s : 0)
      this.data[k++] = (color >> 16) / 255
      this.data[k++] = ((color >> 8) & 255) / 255
      this.data[k++] = (color & 255) / 255
      this.data[k++] = alpha
    }
    this.lastX = px
    this.lastY = y
    this.lastZ = pz
  }

  /** Feathered fleck or puff, batched into the same stream as the streaks. */
  puff(x: number, y: number, z: number, radius: number, color: number, alpha: number) {
    for (let i = -3; i <= 3; i++) {
      const v = i / 3
      const edge = Math.sqrt(1 - v * v)
      this.point(x, y + radius * v, z, radius * edge, color, alpha * edge, true)
    }
  }

  /** A shard or speed line with a sharp point at both ends. */
  spark(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    width: number,
    color: number,
    alpha: number,
  ) {
    this.point(x, y, z, 0, color, 0)
    this.point(x + dx * 0.72, y + dy * 0.72, z + dz * 0.72, width, color, alpha)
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
