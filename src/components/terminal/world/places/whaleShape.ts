import * as THREE from 'three'

/**
 * The whale lies along z with its nose at +z, its back at +y; metres, 14 of them from nose to flukes. The model
 * (see scripts/creatures.mjs) arrives slim and with short flippers held straight out. Here it is made as stout as a
 * humpback is, its flippers are drawn out to a third of its length and hung the way a resting whale carries them,
 * and every vertex is told how much of a flipper it is, so the shader can swing them.
 */

/** Where a flipper joins the body: the shader swings it about here. Mirrored for the other side. */
export const SHOULDER = new THREE.Vector3(1.3, -0.82, 1.7)
/** Wider and deeper than the model came */
const GIRTH = { x: 1.15, y: 1.1 }
/** How much longer the flippers are made, how far they hang and how far they sweep back at rest, radians */
const FLIPPER = { stretch: 1.55, hang: 0.5, sweep: 0.22 }
/** Flippers lie between these z, the body's side is at the first |x| and by the second it is all flipper */
const REACH = { z0: 0.2, z1: 3.1, x0: 1.3, x1: 1.8 }

const ss = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

/** How much of a flipper a point of the unwidened model is: 0 body, 1 flipper */
function flipperShare(x: number, z: number): number {
  if (z < REACH.z0 || z > REACH.z1) return 0
  return ss(REACH.x0 / GIRTH.x, REACH.x1 / GIRTH.x, Math.abs(x))
}

const P = new THREE.Vector3()
const TURN = new THREE.Matrix4()
const STEP = new THREE.Matrix4()
const PIVOT = new THREE.Vector3()

/** The turn that hangs a flipper at rest, for one side and one share of it */
function hang(side: number, share: number): THREE.Matrix4 {
  TURN.makeRotationY(FLIPPER.sweep * side * share)
  return TURN.multiply(STEP.makeRotationZ(-FLIPPER.hang * side * share))
}

/** Turns directions (normals, tangents) the way the positions were turned, undoing the widening first */
function turnDirections(a: THREE.BufferAttribute | undefined, shares: Float32Array, widened: boolean) {
  if (!a) return
  for (let i = 0; i < a.count; i++) {
    P.set(a.getX(i), a.getY(i), a.getZ(i))
    if (widened) P.set(P.x / GIRTH.x, P.y / GIRTH.y, P.z)
    else P.set(P.x * GIRTH.x, P.y * GIRTH.y, P.z)
    const share = Math.abs(shares[i])
    if (share > 0) P.transformDirection(hang(Math.sign(shares[i]), share))
    P.normalize()
    a.setXYZ(i, P.x, P.y, P.z)
  }
}

/**
 * The model's geometry made into the whale the shader bends: a copy, with `aFlip` on every vertex
 * (0 for the body, up to ±1 out along the right or left flipper).
 */
export function dressWhale(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = source.clone()
  const p = g.attributes.position as THREE.BufferAttribute
  const shares = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const side = Math.sign(x) || 1
    const share = flipperShare(x, z)
    shares[i] = share > 0 ? side * share : 0
    P.set(x * GIRTH.x, y * GIRTH.y, z)
    if (share > 0) {
      const beyond = Math.max(0, Math.abs(P.x) - REACH.x0)
      P.x = side * (Math.min(Math.abs(P.x), REACH.x0) + beyond * FLIPPER.stretch)
      PIVOT.set(SHOULDER.x * side, SHOULDER.y, SHOULDER.z)
      P.sub(PIVOT).applyMatrix4(hang(side, share)).add(PIVOT)
    }
    p.setXYZ(i, P.x, P.y, P.z)
  }
  turnDirections(g.attributes.normal as THREE.BufferAttribute | undefined, shares, true)
  turnDirections(g.attributes.tangent as THREE.BufferAttribute | undefined, shares, false)
  g.setAttribute('aFlip', new THREE.BufferAttribute(shares, 1))
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}
