import { buildValley } from './valley'
import { valleyMesh, valleyPaving } from './valleySurface'
import { cinders } from './cinders'
import '@babylonjs/core/Shaders/default.vertex'
import '@babylonjs/core/Shaders/default.fragment'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import type { Scene } from '@babylonjs/core/scene'
import { HALF_X, HALF_Z } from '../shared/level'
import { paving, pierMesh } from './terminalSurface'
import { buildCity, lamps } from './city'

import { isViolet, lightReceivers } from './art'
import { castShadows } from './castShadows'
import { palette, grain, skyColor, valleyFloor, floorColor, paintedSurface } from './harborLight'

const magicUniforms = ['core0', 'core1', 'core2', 'core3', 'impulse', 'impulseTint']

function surroundings(scene: Scene, layer: 'sky' | 'pier', valley = false) {
  const mesh =
    layer === 'sky'
      ? CreateBox('Himmelsmeer', { size: 2 }, scene)
      : valley
        ? valleyMesh(scene)
        : pierMesh(scene)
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
      uniform vec2 weather;uniform float t;
      uniform vec2 extent;
      ${grain}
      ${palette}
      ${layer === 'sky' ? skyColor : valley ? valleyFloor : floorColor}`,
    },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'cameraPosition', 't', 'extent', 'weather', ...magicUniforms],
      samplers: layer === 'pier' ? ['paving', 'actors'] : [],
    },
  )
  mat.setVector2('extent', { x: HALF_X, y: HALF_Z })
  if (layer === 'pier') mat.setTexture('paving', valley ? valleyPaving(scene) : paving(scene, lamps))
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
      fragmentSource: 'precision highp float;\n' + 'uniform vec2 weather;' + paintedSurface,
    },
    {
      attributes: ['position', 'color'],
      uniforms: ['worldViewProjection', 'world', 'cameraPosition', 'weather', ...magicUniforms],
    },
  )
  paint.backFaceCulling = false
  return paint
}

export function buildWorld(scene: Scene, valley = true) {
  const ambient = new HemisphericLight('Wasserlicht', new Vector3(0.1, 1, 0.25), scene)
  ambient.intensity = isViolet ? 0.77 : 0.7
  ambient.diffuse = isViolet ? new Color3(0.84, 0.8, 1) : new Color3(0.95, 0.94, 1)
  ambient.groundColor = isViolet ? new Color3(0.38, 0.34, 0.52) : new Color3(0.44, 0.38, 0.38)
  const sunlight = new DirectionalLight('Abendlicht', new Vector3(1.45, -1, -0.5).normalize(), scene)
  sunlight.diffuse = isViolet ? new Color3(0.86, 0.85, 1) : new Color3(1, 0.78, 0.56)
  sunlight.intensity = 0.95

  const ash = cinders(scene, valley)
  const paint = enamel(scene)
  const { halos, gateMotion } = valley ? buildValley(scene, paint) : buildCity(scene, paint)
  const deck = surroundings(scene, 'pier', valley)
  deck.setTexture('actors', castShadows(scene))
  const sky = surroundings(scene, 'sky')

  // These lights are created by the effects pool *after* buildWorld. Sample
  // them at draw time so the wet floor also responds on the first frame.

  const pools = Array.from({ length: 4 }, () => Vector4.Zero())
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
        .setVector4('core2', pools[2])
        .setVector4('core3', pools[3])
        .setVector4('impulse', impulse)
        .setColor3('impulseTint', tint)
    }
  })
  return (timeSeconds: number, run?: import('../shared/survival').Run, tick = 0, weather = [0, 0]) => {
    const [wet, flash] = weather
    for (const m of [deck, sky, paint]) m.setVector2('weather', { x: wet, y: flash })
    ambient.intensity = (isViolet ? 0.77 : 0.7) * (1 - 0.29 * wet) + flash * 0.78
    gateMotion(run, tick)
    ash.setFloat('t', timeSeconds)
    halos.setFloat('t', timeSeconds)
    sky.setFloat('t', timeSeconds)
    deck.setFloat('t', timeSeconds)
  }
}
