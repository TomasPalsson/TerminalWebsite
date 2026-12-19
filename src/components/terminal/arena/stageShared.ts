import * as THREE from 'three'

/** One clock for every shader of the stage; written in Stage's useFrame, read by the GPU */
export const clock = { value: 0 }

export const glow = (extra: THREE.ShaderMaterialParameters) =>
  new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, ...extra })

/** Small repeatable random numbers, so the skyline is the same every run */
export function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}
