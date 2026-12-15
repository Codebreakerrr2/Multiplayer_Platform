import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'

// Fixed for the lifetime of a scene. The shared level and server have no art setting.
export const isViolet =
  typeof window !== 'undefined' &&
  (new URLSearchParams(location.search).get('look')?.toLowerCase() ?? localStorage.getItem('look')) === 'b'

// These skinned materials are created after the world, once per outfit.
// Both receive the same local light uniforms as the quay and metalwork.
export const lightReceivers = new WeakSet<ShaderMaterial>()
