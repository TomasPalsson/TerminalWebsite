import * as THREE from 'three'

export type Vec3 = [number, number, number]

/**
 * The swan as it is baked stands on the origin facing +z, y up (see scripts/creatures.mjs). It is a scan of a
 * mounted bird and has no bones, so it is given eight here: the body, four along the neck, the head and two legs.
 * The points below were read off the model: the middle of the neck at five heights, the head and the bill's tip.
 */
export const NECK: Vec3[] = [
  [-0.02, 0.36, 0.3],
  [-0.03, 0.47, 0.35],
  [-0.03, 0.56, 0.355],
  [-0.035, 0.65, 0.37],
  [-0.03, 0.74, 0.375],
]
export const CROWN: Vec3 = [-0.015, 0.86, 0.45]
export const BILL: Vec3 = [0.01, 0.78, 0.65]
/** Where each leg leaves the belly */
export const HIPS: Vec3[] = [
  [-0.075, 0.2, -0.11],
  [0.1, 0.2, -0.04],
]

/** Which bone is which in the skeleton */
export const BONE = { body: 0, neck: 1, head: 5, leg: 6 } as const
export const BONES = 8

/** Under this everything is leg; the belly begins a little higher */
const LEG_TOP = 0.15
const BELLY = 0.2
/** How far from the neck's middle line its skin can be: wide where it leaves the breast, and round the head and bill */
const girth = (along: number) => (along < 1 ? 0.13 : along < 4 ? 0.1 : 0.2)
/** How far either side of a joint (in lengths of a neck bone) the skin is shared between the two bones that meet there */
const SHARED = 0.35

const smooth = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

/** How far along the neck's line a point is (0 at the breast, 4 where the head begins, 6 at the bill's tip) and how far off it */
export function alongNeck(p: Vec3): { along: number; off: number } {
  const line = [...NECK, CROWN, BILL]
  let best = { along: 0, off: Infinity }
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
    const t = Math.min(1, Math.max(0, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2])))
    const off = Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t)
    if (off < best.off) best = { along: i + t, off }
  }
  return best
}

/** The two bones a point of the skin hangs on, and how much of it hangs on the second */
export type Hold = { first: number; second: number; share: number }

function legHold(p: Vec3): Hold | null {
  if (p[1] >= BELLY) return null
  const leg = Math.abs(p[0] - HIPS[0][0]) < Math.abs(p[0] - HIPS[1][0]) ? 0 : 1
  // Above the shanks only what is right at the hip goes with the leg
  if (p[1] > LEG_TOP && Math.hypot(p[0] - HIPS[leg][0], p[2] - HIPS[leg][2]) > 0.07) return null
  return { first: BONE.body, second: BONE.leg + leg, share: 1 - smooth(LEG_TOP, BELLY, p[1]) }
}

/** Which bones hold a point of the swan as it stands */
export function holdOf(p: Vec3): Hold {
  const leg = legHold(p)
  if (leg) return leg
  const { along, off } = alongNeck(p)
  if (off > girth(along)) return { first: BONE.body, second: BONE.body, share: 0 }
  // The lowest bone takes over from the breast gently, so the breast does not fold when the neck is laid back
  if (along < 1 - SHARED) return { first: BONE.body, second: BONE.neck, share: smooth(-0.15, 0.6, along) }
  const joint = Math.min(4, Math.round(along))
  const below = BONE.neck + joint - 1
  if (Math.abs(along - joint) < SHARED) return { first: below, second: below + 1, share: smooth(joint - SHARED, joint + SHARED, along) }
  const bone = Math.min(BONE.head, BONE.neck + Math.floor(along))
  return { first: bone, second: bone, share: 0 }
}

/** Ties the swan's skin to its bones: every point to two of them */
export function skinSwan(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = shape.attributes.position
  const index = new Uint16Array(position.count * 4)
  const weight = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const hold = holdOf([position.getX(i), position.getY(i), position.getZ(i)])
    index.set([hold.first, hold.second, 0, 0], i * 4)
    weight.set([1 - hold.share, hold.share, 0, 0], i * 4)
  }
  shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4))
  shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4))
  return shape
}

/** One swan's bones, by what they move */
export type Frame = { body: THREE.Bone; neck: THREE.Bone[]; head: THREE.Bone; legs: THREE.Bone[]; all: THREE.Bone[] }

const boneAt = (at: Vec3, from: Vec3 = [0, 0, 0]) => {
  const bone = new THREE.Bone()
  bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2])
  return bone
}

/** A skeleton for one swan, standing as the mount stands: the neck's bones hang one on the other, the legs on the body */
export function swanFrame(): Frame {
  const body = new THREE.Bone()
  const chain = NECK.map((at, i) => boneAt(at, i ? NECK[i - 1] : undefined))
  chain.forEach((bone, i) => (i ? chain[i - 1] : body).add(bone))
  const legs = HIPS.map((at) => boneAt(at))
  for (const leg of legs) body.add(leg)
  const neck = chain.slice(0, 4)
  const head = chain[4]
  return { body, neck, head, legs, all: [body, ...neck, head, ...legs] }
}

/** The ball a swan fits in whatever it does with its neck, in its own frame: to be culled by and watched by */
const BALL = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 1.05)

/** One swan on stage: a skin of its own on bones of its own; shape and material are shared */
export function swanBody(shape: THREE.BufferGeometry, material: THREE.Material): { root: THREE.Group; mesh: THREE.SkinnedMesh; frame: Frame } {
  const root = new THREE.Group()
  const frame = swanFrame()
  const mesh = new THREE.SkinnedMesh(shape, material)
  root.add(frame.body, mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(frame.all))
  mesh.boundingSphere = BALL.clone()
  mesh.frustumCulled = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.raycast = () => null
  return { root, mesh, frame }
}
