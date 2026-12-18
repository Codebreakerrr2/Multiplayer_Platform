import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'
import { generators, hospital, type CampaignState } from '../shared/campaign'

export function campaignProps(scene: Scene) {
  const metal = new StandardMaterial('campaign-metal', scene)
  metal.diffuseColor = new Color3(0.12, 0.19, 0.22)
  const warning = new StandardMaterial('campaign-warning', scene)
  warning.diffuseColor = new Color3(0.72, 0.34, 0.1)
  warning.emissiveColor = new Color3(0.26, 0.07, 0)
  const powered = new StandardMaterial('campaign-powered', scene)
  powered.diffuseColor = new Color3(0.1, 0.65, 0.5)
  powered.emissiveColor = new Color3(0.08, 0.42, 0.29)
  const beacon = new StandardMaterial('campaign-beacon', scene)
  beacon.diffuseColor = new Color3(0.35, 0.8, 0.96)
  beacon.emissiveColor = new Color3(0.22, 0.55, 0.72)

  const fieldBeacon = MeshBuilder.CreateCylinder('campaign-field-hospital', { height: 3.2, diameter: 0.4 }, scene)
  fieldBeacon.position.set(hospital.x, 1.6, hospital.z)
  fieldBeacon.material = beacon
  fieldBeacon.setEnabled(false)

  const machines = generators.map((site, i) => {
    const base = MeshBuilder.CreateBox('campaign-generator-' + i, { width: 1.7, height: 1.3, depth: 1.2 }, scene)
    base.position.set(site.x, 0.65, site.z)
    base.material = metal
    const light = MeshBuilder.CreateCylinder('campaign-generator-light-' + i, { diameter: 0.65, height: 0.35 }, scene)
    light.position.set(site.x, 1.5, site.z)
    light.material = warning
    base.setEnabled(false)
    light.setEnabled(false)
    return { base, light }
  })
  return {
    update(c: CampaignState | undefined) {
      fieldBeacon.setEnabled(!!c && c.phase === 'approach')
      machines.forEach(({ base, light }, i) => {
        const enabled = !!c && (c.phase === 'generators' || c.phase === 'defend' || c.phase === 'boss')
        base.setEnabled(enabled)
        light.setEnabled(enabled)
        light.material = c?.generators[i] ? powered : warning
      })
    },
  }
}
