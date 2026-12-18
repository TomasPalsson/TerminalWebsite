import * as THREE from 'three'
import { box, type Part } from '../../room/geometry'
import { made } from './farmSurface'
import { timber } from './dressLook'

/** Firewood as the axe leaves it, for the cabin's woodpile and the stack by the campfire */

/** A sawn face: a fan about the axis at height y, over the same arc as the bark, looking out along y */
function fan(radius: number, y: number, arc: number, steps: number): THREE.BufferGeometry {
  const pos: number[] = []
  for (let k = 0; k < steps; k++) {
    const [a, b] = [(k / steps) * arc, ((k + 1) / steps) * arc]
    const rim = [[Math.sin(a) * radius, y, Math.cos(a) * radius], [Math.sin(b) * radius, y, Math.cos(b) * radius]]
    pos.push(0, y, 0, ...(y > 0 ? [...rim[0], ...rim[1]] : [...rim[1], ...rim[0]]))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/**
 * One piece of firewood lying along its own y: a round, a half or a wedge, as the axe left it. Bark on the round of
 * it, sawn wood on its two ends (which show the rings) and bare wood where it was split.
 */
export function billet(radius: number, length: number, share: number, bark: string, wood: string): Part[] {
  const arc = share * Math.PI * 2
  const skin = new THREE.CylinderGeometry(radius, radius, length, Math.max(5, Math.round(10 * share)), 1, true, 0, arc)
  const ends = [1, -1].map((side) => fan(radius * 0.94, (side * length) / 2, arc, Math.max(5, Math.round(10 * share))))
  const parts: Part[] = [made('bark', { shape: skin, color: bark }), ...ends.map((shape) => made('end', { shape, color: wood }))]
  if (share < 1) {
    // The two faces the split left, from the heart out to the bark
    for (const a of [0, arc]) parts.push(timber({ shape: box(0.004, length, radius, 0), color: wood, at: [(Math.sin(a) * radius) / 2, 0, (Math.cos(a) * radius) / 2], turn: [0, a, 0] }))
  }
  return parts
}

/** Moves a billet's parts as one: turned about its own middle, then set down */
export function laid(parts: Part[], at: [number, number, number], turn: [number, number, number], roll: number): Part[] {
  const group = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).multiply(new THREE.Matrix4().makeRotationY(roll)).setPosition(...at)
  const [pos, quat, scale, own, e] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Euler()]
  return parts.map((part) => {
    own.makeRotationFromEuler(e.set(...(part.turn ?? [0, 0, 0]))).setPosition(...(part.at ?? [0, 0, 0]))
    own.premultiply(group).decompose(pos, quat, scale)
    e.setFromQuaternion(quat)
    return { ...part, at: pos.toArray() as [number, number, number], turn: [e.x, e.y, e.z] as [number, number, number] }
  })
}
