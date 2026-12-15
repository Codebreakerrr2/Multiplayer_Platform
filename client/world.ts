import '@babylonjs/core/Shaders/default.vertex'
import '@babylonjs/core/Shaders/default.fragment'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import type { Scene } from '@babylonjs/core/scene'
import { HALF_X, HALF_Z } from '../shared/level'
import { paving, pierMesh } from './terminalSurface'
import { buildCity, lamps } from './city'

import { isViolet, lightReceivers } from './art'
import { castShadows } from './castShadows'
import { palette, grain, skyColor, floorColor, paintedSurface } from './harborLight'

const magicUniforms = ['core0', 'core1', 'impulse', 'impulseTint']

function surroundings(scene: Scene, layer: 'sky' | 'pier') {
  const mesh = layer === 'sky' ? CreateBox('Himmelsmeer', { size: 2 }, scene) : pierMesh(scene)
  const mat = new ShaderMaterial(
    mesh.name,
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      uniform vec3 cameraPosition;
      varying vec3 pos;
      varying vec3 eye;
      void main() {
        eye=cameraPosition;
        pos=position;
        ${
          layer === 'sky'
            ? `gl_Position=worldViewProjection*vec4(position+eye,1.);
          gl_Position.z=gl_Position.w*.999995;`
            : 'gl_Position=worldViewProjection*vec4(position,1.);'
        }
      }`,
      fragmentSource: `
      precision highp float;
      varying vec3 pos;
      varying vec3 eye;
      uniform float t;
      uniform vec2 extent;
      ${grain}
      ${palette}
      ${layer === 'sky' ? skyColor : floorColor}`,
    },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'cameraPosition', 't', 'extent', ...magicUniforms],
      samplers: layer === 'pier' ? ['paving', 'actors'] : [],
    },
  )
  mat.setVector2('extent', { x: HALF_X, y: HALF_Z })
  if (layer === 'pier') mat.setTexture('paving', paving(scene, lamps))
  mat.backFaceCulling = false
  mesh.alwaysSelectAsActiveMesh = layer !== 'pier'
  mesh.isPickable = false
  mesh.material = mat
  return mat
}

// Shared city material for all static street sectors.
function enamel(scene: Scene) {
  const paint = new ShaderMaterial(
    'Patina',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 worldViewProjection, world;
      varying vec3 pos;
      varying vec4 tint;
      void main() {
        pos=(world*vec4(position,1.)).xyz;
        tint=color;
        gl_Position=worldViewProjection*vec4(position,1.);
      }`,
      fragmentSource: 'precision highp float;\n' + paintedSurface,
    },
    {
      attributes: ['position', 'color'],
      uniforms: ['worldViewProjection', 'world', 'cameraPosition', ...magicUniforms],
    },
  )
  paint.backFaceCulling = false
  return paint
}

// Bake the district signage once at native texture resolution.
function sign(scene: Scene, label: string, width: number, height: number, darkSign = false) {
  const size = { width: 1024, height: Math.round((1024 * height) / width) }
  const tex = new DynamicTexture(label, size, scene, true)
  const ctx = tex.getContext() as CanvasRenderingContext2D,
    h = size.height
  const glow = ctx.createLinearGradient(0, 0, 0, h)
  glow.addColorStop(0, darkSign ? '#4a4540' : '#ae733d')
  glow.addColorStop(0.62, darkSign ? '#343239' : '#cfa95d')
  glow.addColorStop(1, darkSign ? '#1c1b20' : '#936136')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 1024, h)
  ctx.strokeStyle = darkSign ? '#ac8960' : '#5f4331'
  ctx.lineWidth = 7
  ctx.strokeRect(12, 12, 1000, h - 24)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 ' + h * 0.88 + 'px sans-serif'
  ctx.fillStyle = darkSign ? '#d7c6a9' : '#271d1a'
  ctx.fillText(label, 512, h * 0.535, 710)
  for (const x of [88, 936]) {
    for (let i = -1; i <= 1; i++) ctx.fillRect(x - 41 + i * 8, h / 2 + i * h * 0.13 - 4, 82, 8)
  }
  tex.update()
  const mat = new StandardMaterial(label, scene)
  mat.disableLighting = true
  mat.emissiveColor = isViolet ? new Color3(0.7, 0.68, 0.78) : new Color3(0.81, 0.73, 0.68)
  mat.diffuseTexture = tex
  return (x: number, y: number, z: number, yaw: number) => {
    const plane = CreatePlane(label, { width, height }, scene)
    plane.position.set(x, y, z)
    plane.rotation.y = yaw
    plane.material = mat
    plane.isPickable = false
  }
}

export function buildWorld(scene: Scene) {
  const ambient = new HemisphericLight('Wasserlicht', new Vector3(0.1, 1, 0.25), scene)
  ambient.intensity = isViolet ? 0.77 : 0.7
  ambient.diffuse = isViolet ? new Color3(0.84, 0.8, 1) : new Color3(0.95, 0.94, 1)
  ambient.groundColor = isViolet ? new Color3(0.38, 0.34, 0.52) : new Color3(0.44, 0.38, 0.38)
  const sunlight = new DirectionalLight('Abendlicht', new Vector3(1.45, -1, -0.5).normalize(), scene)
  sunlight.diffuse = isViolet ? new Color3(0.86, 0.85, 1) : new Color3(1, 0.78, 0.56)
  sunlight.intensity = 0.95

  const paint = enamel(scene)
  buildCity(scene, paint)
  sign(scene, 'MARKTHALLE', 3, 0.63, true)(0.55, 2.1, 2.91, 0)
  sign(scene, 'WESTHOF', 3.3, 0.65)(-22, 2.5, -1.12, 0)
  sign(scene, 'GUSS  /  04', 5, 0.94)(26, 3.8, -11.84, Math.PI)
  const deck = surroundings(scene, 'pier')
  deck.setTexture('actors', castShadows(scene))
  const sky = surroundings(scene, 'sky')

  // These lights are created by the effects pool *after* buildWorld. Sample
  // them at draw time so the wet floor also responds on the first frame.
  const pools = [Vector4.Zero(), Vector4.Zero()]
  const impulse = Vector4.Zero()
  const tint = Color3.Black()
  scene.onBeforeRenderObservable.add(() => {
    let count = 0
    impulse.w = 0
    for (const light of scene.lights) {
      if (!(light instanceof PointLight) || light.intensity <= 0) continue
      if (light.name === 'Impulslicht') {
        impulse.set(light.position.x, light.position.z, light.range, light.intensity)
        tint.copyFrom(light.diffuse)
      }
      if (light.name === 'Flutlicht' && count < pools.length) {
        pools[count++].set(light.position.x, light.position.z, light.range, light.intensity)
      }
    }
    while (count < pools.length) pools[count++].w = 0
    for (const surface of scene.materials) {
      if (
        !(surface instanceof ShaderMaterial) ||
        (surface !== deck && surface !== paint && !lightReceivers.has(surface))
      )
        continue
      surface
        .setVector4('core0', pools[0])
        .setVector4('core1', pools[1])
        .setVector4('impulse', impulse)
        .setColor3('impulseTint', tint)
    }
  })
  return (timeSeconds: number) => {
    sky.setFloat('t', timeSeconds)
    deck.setFloat('t', timeSeconds)
  }
}
