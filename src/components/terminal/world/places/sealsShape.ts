import * as THREE from 'three'

/**
 * The seal lies along z with its nose at +z and its belly on y = 0; 1.6 m long before it is sized. The model
 * (see scripts/creatures.mjs) comes slim, as a seal swims; hauled out on a rock it is a fat sausage, so here it is
 * made stouter, and every vertex is told how much of a fore flipper it is, so the shader can wave one.
 */

/** Wider and a little deeper than the model came */
export const GIRTH = { x: 1.32, y: 1.08 }
/** The joints the shader bends the body about, in the stout seal's own metres: neck, hind end, shoulder of a flipper */
export const NECK = new THREE.Vector3(0, 0.22, 0.3)
export const HIPS = new THREE.Vector3(0, 0.12, -0.32)
export const SHOULDER = new THREE.Vector3(0.11 * GIRTH.x, 0.15, 0.4)
/** The fore flippers lie folded under the chest between these z, below this height, away from the middle */
const FLIPPER = { z0: 0.12, z1: 0.44, top: 0.16, low: 0.07, in: 0.015, out: 0.05 }

const ss = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

/** How much of a fore flipper a point of the model as it came is: 0 body, 1 flipper */
export function flipperShare(x: number, y: number, z: number): number {
  const along = ss(FLIPPER.z0, FLIPPER.z0 + 0.05, z) * ss(FLIPPER.z1, FLIPPER.z1 - 0.06, z)
  return along * ss(FLIPPER.top, FLIPPER.low, y) * ss(FLIPPER.in, FLIPPER.out, Math.abs(x))
}

/** The model's geometry made into the seal the shader bends: a copy, stouter, with `aFlip` (±share, by side) on every vertex */
/** How much wider than the seal as it lies the ball it is culled by is */
const ROOM = 1.5

export function dressSeal(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = source.clone()
  const p = g.attributes.position as THREE.BufferAttribute
  const n = g.attributes.normal as THREE.BufferAttribute | undefined
  const shares = new Float32Array(p.count)
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    shares[i] = (Math.sign(x) || 1) * flipperShare(x, y, z)
    p.setXYZ(i, x * GIRTH.x, y * GIRTH.y, z)
    if (!n) continue
    // A surface pulled wider turns its face the other way
    v.set(n.getX(i) / GIRTH.x, n.getY(i) / GIRTH.y, n.getZ(i)).normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
  g.setAttribute('aFlip', new THREE.BufferAttribute(shares, 1))
  g.computeBoundingBox()
  g.computeBoundingSphere()
  // It is culled by this ball, and the shader lifts its head, flips its tail and rolls it over: room for all of that
  if (g.boundingSphere) g.boundingSphere.radius *= ROOM
  return g
}
