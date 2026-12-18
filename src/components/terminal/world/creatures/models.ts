import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { keep } from '../strike'

/** The animals fetched for the world: see scripts/creatures.mjs for where each comes from and how it is baked */
export const CREATURES = ['whale', 'fox', 'sheep', 'dog', 'seal', 'horse', 'rocks', 'stump', 'owl', 'owlFlying', 'raven', 'gull', 'gullStanding', 'cat', 'eider', 'ptarmigan', 'reindeer', 'rowboat', 'pier', 'camp'] as const
export type CreatureName = (typeof CREATURES)[number]

const fileOf = (name: CreatureName) => `/models/world/${name}.glb`

/** The baked model. Draco is off so no decoder is fetched from a CDN; meshopt ships with drei. */
export function useCreature(name: CreatureName) {
  const model = useGLTF(fileOf(name), false)
  // Cached for the next visit, so it stays on the graphics card when the world is taken down
  keep(model.scene)
  return model
}

/** Starts the download before anybody walks out of the door */
export function preloadCreatures(names: readonly CreatureName[] = CREATURES) {
  for (const name of names) useGLTF.preload(fileOf(name), false)
}

/** Every mesh under a root, in the order they were made */
export function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = []
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh)
  })
  return found
}

/**
 * A still mesh as plain numbers in metres. Baked models keep their positions as small integers with the size on the
 * node, which is right for drawing and wrong for anything that wants to move vertices about.
 */
export function plainGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  mesh.updateWorldMatrix(true, false)
  const from = mesh.geometry
  const plain = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(from.attributes)) {
    const a = attribute as THREE.BufferAttribute
    const values = new Float32Array(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) values[i * a.itemSize + k] = a.getComponent(i, k)
    plain.setAttribute(name, new THREE.BufferAttribute(values, a.itemSize))
  }
  if (from.index) plain.setIndex(Array.from(from.index.array))
  plain.applyMatrix4(mesh.matrixWorld)
  plain.computeBoundingBox()
  plain.computeBoundingSphere()
  return plain
}

/**
 * A copy of a model's material that the night cannot swallow: besides what the moon and the lamps give it, it glows
 * faintly with its own colours, as fur and feathers do against snow that throws the sky's light back up.
 */
export function snowLit(material: THREE.Material, strength = 0.2): THREE.MeshStandardMaterial {
  const lit = (material as THREE.MeshStandardMaterial).clone()
  lit.emissiveMap = lit.map
  lit.emissive = new THREE.Color('#9db4cc')
  lit.emissiveIntensity = strength
  return lit
}
