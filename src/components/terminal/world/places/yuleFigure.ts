import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'

/**
 * One of the Yule lads as a jointed figure built in code: a small old man in undyed homespun, knee breeches, wool
 * stockings and sheepskin shoes, with a long beard and a tail cap. Every piece hangs on one bone whole (nothing
 * stretches: he is made like a wooden doll), so he is a single skinned mesh and one draw call.
 */
export const BONES = ['hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR'] as const
export type BoneName = (typeof BONES)[number]

type V3 = [number, number, number]
/** Where each joint is as he stands, metres from between his feet, and what it hangs on */
const JOINTS: Record<BoneName, { at: V3; on: BoneName | null }> = {
  hips: { at: [0, 0.4, 0], on: null },
  chest: { at: [0, 0.5, 0], on: 'hips' },
  head: { at: [0, 0.74, 0.01], on: 'chest' },
  armL: { at: [0.15, 0.69, 0], on: 'chest' },
  foreL: { at: [0.176, 0.55, 0], on: 'armL' },
  armR: { at: [-0.15, 0.69, 0], on: 'chest' },
  foreR: { at: [-0.176, 0.55, 0], on: 'armR' },
  legL: { at: [0.085, 0.4, 0], on: 'hips' },
  shinL: { at: [0.085, 0.22, 0], on: 'legL' },
  legR: { at: [-0.085, 0.4, 0], on: 'hips' },
  shinR: { at: [-0.085, 0.22, 0], on: 'legR' },
}
/** Where his right hand is as he stands: what he holds is built round here and hangs on `foreR` */
export const HAND: V3 = [-0.186, 0.39, 0.01]

/** How one lad differs from his brothers */
export type Build = {
  /** Metres to the top of his head, without the cap */
  tall: number
  /** How stout: 1 is an ordinary lad */
  girth: number
  /** How much nose: 1 is plenty already */
  nose: number
  /** Eyes: 1 is two dark beads */
  eyes: number
  beard: number
  coat: string
  cap: string
}

/** One rigid piece: its shape where it sits when he stands, its colour, and the bone that carries it */
export type Piece = { shape: THREE.BufferGeometry; color: string; bone: BoneName; /** Times brighter than paint can be: a flame */ glow?: number }

const WOOL = '#cfc9ba'
const SKIN = '#c9987a'
const BEARD = '#dcd8cc'
const BREECHES = '#3d3833'
const HIDE = '#4a3a2b'

/**
 * The round shapes he is made of: smooth, with more sides to the big ones than the small, and fewer for his brothers
 * seen from a few metres off
 */
function kit(coarse: boolean) {
  const sides = (r: number) => (coarse ? (r > 0.09 ? 9 : r > 0.035 ? 6 : 5) : r > 0.09 ? 14 : r > 0.035 ? 10 : 6)
  const ball = (r: number, sx = 1, sy = 1, sz = 1, at: V3 = [0, 0, 0]) => {
    const n = sides(Math.max(r * sx, r * sy, r * sz))
    return new THREE.SphereGeometry(r, n, Math.max(4, Math.round(n * 0.75))).scale(sx, sy, sz).translate(...at)
  }
  return { ball, limb: (from: V3, to: V3, r0: number, r1 = r0) => limb(from, to, r0, r1, coarse ? 8 : 12), coarse }
}
type Kit = ReturnType<typeof kit>
/** A round limb from one point to another */
function limb(from: V3, to: V3, r0: number, r1: number, sides: number): THREE.BufferGeometry {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides, 1, true)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
}

/** The skirt of his coat, turned on a lathe from the waist to a hem that falls in soft folds */
function skirt(g: number, sides: number): THREE.BufferGeometry {
  // From the hem up, so that its faces look outwards
  const profile = [[0.2, 0.318], [0.222, 0.325], [0.215, 0.35], [0.2, 0.4], [0.18, 0.47], [0.17, 0.53]].map(([r, y]) => new THREE.Vector2(r, y))
  const shape = new THREE.LatheGeometry(profile, sides)
  const p = shape.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const fold = 1 + 0.045 * Math.sin(Math.atan2(x, z) * 7) * Math.max(0, (0.47 - y) / 0.15)
    p.setXYZ(i, x * fold * (1 + 0.5 * (g - 1)), y, z * fold * 0.86 * g)
  }
  return shape
}

/** Coat, belly, the rope round it, the rolled collar, and the yoke that carries his arms */
function trunk(b: Build, { ball, coarse }: Kit): Piece[] {
  const g = b.girth
  // Stout lads are stout in front: the belly takes the girth, the shoulders only half of it
  const wide = 1 + 0.5 * (g - 1)
  const yoke = new THREE.CapsuleGeometry(0.064, 0.3, coarse ? 3 : 5, coarse ? 8 : 12).rotateZ(Math.PI / 2).scale(1, 0.95, 0.95)
  return [
    { shape: ball(0.2, 0.95 * wide, 1.02, 0.84 * g, [0, 0.56, 0.005]), color: b.coat, bone: 'chest' },
    { shape: yoke.translate(0, 0.675, -0.005), color: b.coat, bone: 'chest' },
    { shape: new THREE.TorusGeometry(0.083, 0.032, coarse ? 4 : 6, coarse ? 10 : 16).rotateX(Math.PI / 2).scale(1, 1, 0.92).translate(0, 0.735, 0.006), color: WOOL, bone: 'chest' },
    { shape: skirt(g, coarse ? 12 : 20), color: b.coat, bone: 'hips' },
    { shape: new THREE.TorusGeometry(0.183, 0.015, 4, coarse ? 12 : 20).rotateX(Math.PI / 2).scale(wide, 1, 0.86 * g).translate(0, 0.475, 0.004), color: '#8a7658', bone: 'hips' },
    // The hem is a band of lighter weave, and a row of horn buttons runs up the front
    { shape: new THREE.TorusGeometry(0.212, 0.016, 4, coarse ? 12 : 20).rotateX(Math.PI / 2).scale(wide, 1, 0.86 * g).translate(0, 0.33, 0), color: WOOL, bone: 'hips' },
    ...[0.53, 0.6, 0.67].map((y): Piece => ({ shape: ball(0.014, 1, 1, 0.6, [0, y, 0.166 * g * (y > 0.65 ? 0.9 : 1)]), color: '#e6dfc9', bone: 'chest' })),
  ]
}

/**
 * An arm in its sleeve and mitten, and a leg in breeches, stocking and skin shoe; `s` is 1 for his left. Every joint
 * has a ball on the bone below it, centred on the pivot, so that no bend opens a gap.
 */
function limbs(b: Build, s: number, { ball, limb }: Kit): Piece[] {
  const [arm, fore, leg, shin] = (s > 0 ? ['armL', 'foreL', 'legL', 'shinL'] : ['armR', 'foreR', 'legR', 'shinR']) as BoneName[]
  const [sx, ex, hx, lx] = [0.15 * s, 0.176 * s, 0.186 * s, 0.085 * s]
  return [
    { shape: ball(0.068, 1, 1, 1, [sx, 0.69, 0]), color: b.coat, bone: arm },
    { shape: limb([sx, 0.69, 0], [ex, 0.55, 0], 0.062, 0.054), color: b.coat, bone: arm },
    { shape: ball(0.054, 1, 1, 1, [ex, 0.55, 0]), color: b.coat, bone: fore },
    // The sleeve widens a little to its cuff, and the mitten comes out of it
    { shape: limb([ex, 0.55, 0], [hx, 0.43, 0.005], 0.053, 0.058), color: b.coat, bone: fore },
    { shape: new THREE.TorusGeometry(0.052, 0.014, 4, 10).rotateX(Math.PI / 2).translate(hx, 0.435, 0.005), color: WOOL, bone: fore },
    { shape: ball(0.05, 0.92, 1.2, 1, [hx, 0.4, 0.01]), color: WOOL, bone: fore },
    { shape: ball(0.022, 1, 1.3, 1, [hx - 0.035 * s, 0.415, 0.035]), color: WOOL, bone: fore },
    { shape: ball(0.08, 1, 0.8, 1, [lx, 0.4, 0]), color: BREECHES, bone: leg },
    { shape: limb([lx, 0.4, 0], [lx, 0.22, 0], 0.08, 0.066), color: BREECHES, bone: leg },
    { shape: ball(0.066, 1, 1, 1, [lx, 0.22, 0]), color: BREECHES, bone: shin },
    { shape: limb([lx, 0.22, 0], [lx, 0.05, 0], 0.056, 0.047), color: WOOL, bone: shin },
    { shape: ball(0.062, 0.95, 0.66, 1.7, [lx, 0.04, 0.035]), color: HIDE, bone: shin },
    { shape: new THREE.TorusGeometry(0.048, 0.014, 4, 10).rotateX(Math.PI / 2).translate(lx, 0.075, 0.003), color: '#e9e4d6', bone: shin },
  ]
}

/** Face, nose, eyes, brows, ears, and the neck under the beard */
function face(b: Build, { ball, limb }: Kit): Piece[] {
  const eye = 0.015 * b.eyes
  const wide = b.eyes > 1.3
  const pieces: Piece[] = [
    { shape: limb([0, 0.68, 0.0], [0, 0.8, 0.01], 0.07, 0.072), color: SKIN, bone: 'head' },
    { shape: ball(0.125, 1, 1.04, 0.98, [0, 0.86, 0.01]), color: SKIN, bone: 'head' },
    { shape: ball(0.036 * b.nose, 0.9, 1.05, 1.35, [0, 0.852, 0.135 + 0.012 * b.nose]), color: '#b56b55', bone: 'head' },
    ...[-1, 1].map((s): Piece => ({ shape: ball(0.03, 0.5, 1, 0.8, [0.122 * s, 0.86, 0.005]), color: SKIN, bone: 'head' })),
    ...[-1, 1].map((s): Piece => ({ shape: ball(0.034, 1, 0.8, 0.7, [0.062 * s, 0.84, 0.098]), color: '#bd7c66', bone: 'head' })),
    ...[-1, 1].map((s): Piece => ({ shape: ball(eye, 1, 1, 0.7, [0.047 * s, 0.884, 0.114]), color: wide ? '#f2efe6' : '#14110f', bone: 'head' })),
    ...[-1, 1].map((s): Piece => ({ shape: ball(0.024, 1.25, 0.36, 0.7, [0.05 * s, 0.912 + eye * 0.6, 0.106]), color: BEARD, bone: 'head' })),
  ]
  if (wide) pieces.push(...[-1, 1].map((s): Piece => ({ shape: ball(eye * 0.5, 1, 1, 0.6, [0.047 * s, 0.884, 0.114 + eye * 0.55]), color: '#14110f', bone: 'head' })))
  return pieces
}

/** The beard: a soft mass off the chin with locks hanging from it, each tapering and curling forward at its tip */
function beard(b: Build, { coarse }: Kit): THREE.BufferGeometry[] {
  const long = 0.3 * b.beard
  const locks = coarse ? [[0, 1], [-0.05, 0.78], [0.05, 0.8]] : [[0, 1], [-0.045, 0.84], [0.047, 0.86], [-0.08, 0.6], [0.082, 0.58]]
  return locks.map(([x, k]) => {
    const length = long * k
    const r = 0.068 - Math.abs(x) * 0.3
    // Blunt at the tip: a lock of hair, not an icicle
    const lock = new THREE.CylinderGeometry(r * 0.3, r, length, coarse ? 5 : 7, coarse ? 2 : 4).rotateX(Math.PI).scale(1, 1, 0.7)
    const p = lock.attributes.position
    for (let i = 0; i < p.count; i++) {
      const down = 0.5 - p.getY(i) / length
      p.setXYZ(i, p.getX(i) + x * down * 0.35, p.getY(i), p.getZ(i) + 0.045 * down * down)
    }
    return lock.translate(x, 0.8 - length / 2, 0.1 - Math.abs(x) * 0.25)
  })
}

/** Beard to the belt, whiskers, the hair that shows under the cap, and the cap itself with its tail, rolled brim and tassel */
function hair(b: Build, round: Kit): Piece[] {
  const { ball, coarse } = round
  const cap = new THREE.ConeGeometry(0.128, 0.25, coarse ? 9 : 16, coarse ? 4 : 8, true)
  const c = cap.attributes.position
  // The tail of the cap flops over to one side
  for (let i = 0; i < c.count; i++) {
    const up = c.getY(i) / 0.25 + 0.5
    c.setXYZ(i, c.getX(i) + 0.12 * up * up, c.getY(i) - 0.07 * up * up * up, c.getZ(i) - 0.05 * up * up)
  }
  cap.translate(0, 1.045, 0)
  return [
    { shape: ball(0.092, 1.2, 0.85, 0.72, [0, 0.785, 0.07]), color: BEARD, bone: 'head' },
    ...beard(b, round).map((shape): Piece => ({ shape, color: BEARD, bone: 'head' })),
    ...[-1, 1].map((s): Piece => ({ shape: ball(0.04, 1.5, 0.55, 0.8, [0.045 * s, 0.822, 0.118]), color: '#e8e5db', bone: 'head' })),
    { shape: ball(0.132, 1, 0.8, 1, [0, 0.845, -0.012]), color: '#cfcabd', bone: 'head' },
    { shape: cap, color: b.cap, bone: 'head' },
    { shape: new THREE.TorusGeometry(0.127, 0.026, coarse ? 4 : 6, coarse ? 12 : 18).rotateX(Math.PI / 2).translate(0, 0.955, 0.003), color: '#8f8a80', bone: 'head' },
    { shape: ball(0.03, 1, 1, 1, [0.12, 1.1, -0.05]), color: b.cap, bone: 'head' },
  ]
}

/** Every piece of a lad standing at ease, facing +z; `coarse` for one who is only seen from a few metres off */
export function ladPieces(b: Build, coarse = false): Piece[] {
  const round = kit(coarse)
  return [...trunk(b, round), ...limbs(b, 1, round), ...limbs(b, -1, round), ...face(b, round), ...hair(b, round)]
}

/** A shade for each colour that varies slowly over the body, the same on every piece it crosses: no piece stands apart */
const weave = (x: number, y: number, z: number) => 0.93 + 0.05 * Math.sin(x * 37 + y * 23) * Math.sin(z * 41 - y * 17) + 0.03 * Math.sin(y * 61)

/** Pieces as one smooth geometry: colours written in and each corner tied to its piece's bone */
export function skinned(pieces: Piece[], seed = 1): THREE.BufferGeometry {
  const random = seededRandom(seed * 17 + 5)
  const shift = 0.97 + random() * 0.06
  const tint = new THREE.Color()
  const shapes = pieces.map(({ shape, color, bone, glow = 1 }) => {
    const bare = new THREE.BufferGeometry().setAttribute('position', shape.attributes.position)
    if (shape.index) bare.setIndex(shape.index)
    // Seams of a sphere or a lathe are welded, so the light runs smoothly over them
    const g = mergeVertices(bare, 1e-5)
    g.computeVertexNormals()
    const count = g.attributes.position.count
    const p = g.attributes.position
    const [colors, joints, weights] = [new Float32Array(count * 3), new Uint16Array(count * 4), new Float32Array(count * 4)]
    for (let i = 0; i < count; i++) {
      tint.set(color).multiplyScalar(weave(p.getX(i), p.getY(i), p.getZ(i)) * shift * glow)
      tint.toArray(colors, i * 3)
      joints[i * 4] = BONES.indexOf(bone)
      weights[i * 4] = 1
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
    return g
  })
  const merged = mergeGeometries(shapes)
  shapes.forEach((g) => g.dispose())
  return merged
}

export type Rig = { root: THREE.Group; mesh: THREE.SkinnedMesh; bones: Record<BoneName, THREE.Bone> }

/** The room he needs round him whatever he does, as a ball in his own frame: he is culled by it and never measured again */
const ROOM = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.5)

/** Stands a lad up on his bones. `size` scales the whole of him: his joints stay where a full lad's are. */
export function standUp(geometry: THREE.BufferGeometry, material: THREE.Material, size: number): Rig {
  const bones = Object.fromEntries(BONES.map((name) => [name, Object.assign(new THREE.Bone(), { name })])) as Record<BoneName, THREE.Bone>
  for (const name of BONES) {
    const { at, on } = JOINTS[name]
    const from = on ? JOINTS[on].at : [0, 0, 0]
    bones[name].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2])
    bones[name].rotation.order = 'YXZ'
    if (on) bones[on].add(bones[name])
  }
  const mesh = new THREE.SkinnedMesh(geometry, material)
  mesh.add(bones.hips)
  // The skeleton measures the bones where they are in the world when it is made
  mesh.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(BONES.map((name) => bones[name])))
  mesh.boundingSphere = ROOM.clone()
  geometry.boundingSphere = ROOM.clone()
  mesh.castShadow = true
  mesh.name = 'yule-lad'
  const root = new THREE.Group()
  root.scale.setScalar(size)
  root.rotation.order = 'YXZ'
  root.add(mesh)
  return { root, mesh, bones }
}

/**
 * Wool at night: lit by the moon and the lamps like anything else, and glowing faintly in its own colours as fur
 * does against snow that throws the sky's light back up, so that he reads as a figure and not as a hole in the dark.
 */
export function woolLook(lift = 0.22): THREE.MeshStandardMaterial {
  const look = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false })
  look.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.62, 0.71, 0.8) * ${lift.toFixed(3)};`)
  }
  look.customProgramCacheKey = () => `yule-wool-${lift.toFixed(3)}`
  return look
}
