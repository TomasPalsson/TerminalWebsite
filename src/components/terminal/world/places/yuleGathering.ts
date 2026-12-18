import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { PLACES, groundAt } from '../terrain'
import { inValley, ladAbout, type Lad } from './yuleCalendar'
import { ladPieces, skinned, standUp } from './yuleFigure'
import { planOf } from './yuleLads'
import { apply, atEase, poseFor, type Pose } from './yulePose'
import { heldBy } from './yuleProps'

/**
 * The lads who are down in the valley but not at their mischief today stand together on the lee side of the elf
 * rock, round a smoulder of peat, out of the way of people: hands to the embers, a sausage, a candle, the stolen
 * bowl. They are one still mesh (posed once, in code, and baked), and they are hidden folk: come near them without
 * looking and they are gone, and they are back once you are well away.
 */

/** Where they stand, in a ring of this radius round the peat (south-west of the rock, on the side away from the wood path) */
export const CIRCLE = { x: PLACES.elfrock.x - 5.5, z: PLACES.elfrock.z - 3.2, r: 1.55 }

/** Who is in the ring on a date: everyone in the valley but the one who is about */
export function gathered(date: Date): Lad[] {
  const about = ladAbout(date)?.lad
  return inValley(date).filter((lad) => lad !== about)
}

/** Lads who stand in the ring with their own loot, in the pose of their own mischief, and the moment of it that reads */
const WITH_LOOT: Partial<Record<Lad, number>> = { Stekkjarstaur: 0, Þvörusleikir: 0.9, Askasleikir: 1.6, Bjúgnakrækir: 1.2, Kertasníkir: 0.5 }

/** The others: hands held to the embers, hands behind the back, one telling a story, one sat in the snow, one hugging himself */
const IDLE: Partial<Pose>[] = [
  { armL: 1.1, armR: 1.1, elbowL: 0.5, elbowR: 0.5, outL: -0.15, outR: -0.15, lean: 0.1, headPitch: 0.15 },
  { armL: -0.5, armR: -0.5, elbowL: 0.5, elbowR: 0.5, outL: -0.2, outR: -0.2, headPitch: 0.2 },
  { armR: 1.7, elbowR: 1.3, outR: 0.3, armL: 0.25, elbowL: 0.4, headPitch: -0.15, headYaw: 0.3, lean: -0.05 },
  { legL: 1.45, legR: 1.45, kneeL: 0.2, kneeR: 0.2, splay: 0.3, lean: -0.05, armL: 0.6, armR: 0.6, elbowL: 0.7, elbowR: 0.7 },
  { armL: 0.8, armR: 0.8, elbowL: 1.9, elbowR: 1.9, outL: -0.35, outR: -0.35, lean: 0.2, headPitch: 0.1, sway: 0.06 },
]

/** The pose a lad stands in, the `i`-th round the ring */
export function gatheredPose(lad: Lad, i: number): Pose {
  const plan = planOf(lad)
  const at = WITH_LOOT[lad]
  if (at !== undefined) return poseFor({ motion: plan.motion, work: at, speed: 0, stride: 0, crouch: 0, peek: 0, gaze: 0 }, atEase())
  return Object.assign(atEase(), IDLE[i % IDLE.length])
}

export type Place = { lad: Lad; x: number; z: number; facing: number }

/** Where each of them stands, round the ring with a little give, facing the embers */
export function ring(lads: Lad[]): Place[] {
  const random = seededRandom(lads.length * 7 + 3)
  return lads.map((lad, i) => {
    const a = ((i + 0.5) / lads.length) * Math.PI * 2 + (random() - 0.5) * 0.25
    const r = CIRCLE.r * (0.92 + random() * 0.16)
    const [x, z] = [CIRCLE.x + Math.sin(a) * r, CIRCLE.z + Math.cos(a) * r]
    return { lad, x, z, facing: Math.atan2(CIRCLE.x - x, CIRCLE.z - z) + (random() - 0.5) * 0.5 }
  })
}

const AT = new THREE.Vector3()

/** One lad posed and set down where he stands, as plain geometry in metres from the middle of the ring */
function baked(place: Place, i: number, material: THREE.Material): THREE.BufferGeometry {
  const plan = planOf(place.lad)
  const held = place.lad in WITH_LOOT ? heldBy(place.lad) : []
  const shape = skinned([...ladPieces(plan.build, true), ...held], place.lad.length)
  const rig = standUp(shape, material, plan.size)
  apply(rig, atEase(), gatheredPose(place.lad, i), 1, 1000)
  rig.root.position.set(place.x - CIRCLE.x, groundAt(place.x, place.z) - groundAt(CIRCLE.x, CIRCLE.z) - 0.02, place.z - CIRCLE.z)
  rig.root.rotation.y = place.facing
  rig.root.updateMatrixWorld(true)
  const position = shape.attributes.position
  // The bones carry each corner to where it is on the mesh, and the mesh to where it stands
  for (let k = 0; k < position.count; k++) {
    rig.mesh.applyBoneTransform(k, AT.fromBufferAttribute(position, k)).applyMatrix4(rig.mesh.matrixWorld)
    position.setXYZ(k, AT.x, AT.y, AT.z)
  }
  shape.deleteAttribute('skinIndex')
  shape.deleteAttribute('skinWeight')
  rig.mesh.skeleton.dispose()
  return shape
}

/** All of them as one geometry, the first `most` of them only */
export function gathering(lads: Lad[], most: number, material: THREE.Material): THREE.BufferGeometry | null {
  const places = ring(lads.slice(0, most))
  if (!places.length) return null
  const shapes = places.map((place, i) => baked(place, i, material))
  const merged = mergeGeometries(shapes)
  shapes.forEach((shape) => shape.dispose())
  merged.computeVertexNormals()
  merged.computeBoundingSphere()
  return merged
}

/** Metres: whoever comes this near is too near, even looking; this near and not looking, they slip away; this far, they come back */
export const [TOO_NEAR, UNSEEN_NEAR, BACK] = [6, 16, 32]

/** Whether they are there now: they go and come only when not watched, apart from somebody walking right in among them */
export function stillThere(there: boolean, far: number, inView: boolean): boolean {
  if (there) return !(far < TOO_NEAR || (far < UNSEEN_NEAR && !inView))
  return far > BACK && !inView
}
