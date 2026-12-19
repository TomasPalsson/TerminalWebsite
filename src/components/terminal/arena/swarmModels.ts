import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'

/** Baked in Blender by scripts/arena/bake.py: one vertex-coloured mesh per kind, named after it */
export const ARENA_MODELS = '/models/arena.glb'

/**
 * The material reads colour as plain RGB (its glow test and emissive maths are vec3), but glTF hands colours over
 * as RGBA and often quantised, so every model's colours are rewritten as float RGB here.
 */
export function rgbColours(source: THREE.BufferGeometry) {
  const g = source.clone()
  const c = g.getAttribute('color')
  if (!c) return g
  const out = new Float32Array(c.count * 3)
  for (let i = 0; i < c.count; i++) {
    out[i * 3] = c.getX(i)
    out[i * 3 + 1] = c.getY(i)
    out[i * 3 + 2] = c.getZ(i)
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return g
}

/** Every model in the bake, by name, ready for addInstanceData. Suspends until the file is in. */
export function useArenaModels(): Record<string, THREE.BufferGeometry> {
  const { scene } = useGLTF(ARENA_MODELS, false)
  return useMemo(() => {
    const out: Record<string, THREE.BufferGeometry> = {}
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out[o.name] = rgbColours((o as THREE.Mesh).geometry)
    })
    return out
  }, [scene])
}
