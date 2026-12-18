import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lathe, rod, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { noise2, smoothstep } from '../terrain'
import { board, put, timberParts } from './churchBuild'
import { BELL, GATE, MARKERS, NAVE, YARD, landAt, type Marker } from './churchLayout'
import { tufts, turfGeometry } from './churchTurf'
import { made } from './farmSurface'
import { boulder } from './lighthouseGeometry'
import { KIND, kind, mergeKinds, rock } from './stoneSurface'

type Vec3 = [number, number, number]

/**
 * What stands round the turf church, in the church's frame: a dry-stone wall of scanned rocks round the yard, the
 * gate with its little roof and the bell under it, grave markers that have had a hundred winters to lean, and the
 * stones the turf walls end against. `stillGeometry` joins all of it to the church as one draw call.
 */

const TINTS = ['#6b727d', '#7b828d', '#5b626d', '#80807c', '#666c76']
/** The small stuff between the big stones is darker: it lies in their shadow */
const CORE = ['#5a5852', '#4e4d4a', '#63605a']
const [TRIM, WOOD, IRON, BRONZE] = ['#d8d6cc', '#4a3c2c', '#222428', '#8a7440']

/** One stone of the wall: where its middle is, half its length, height and thickness, and how it is turned */
export type WallStone = { x: number; y: number; z: number; half: Vec3; yaw: number; seed: number }

/** The four runs of the wall as [from, to] corners, going round; the front one is broken by the gateway */
function runs(): [[number, number], [number, number]][] {
  const { x, back, front } = YARD
  const post = GATE.half + 0.5
  return [[[post, front], [x, front]], [[x, front], [x, back]], [[x, back], [-x, back]], [[-x, back], [-x, front]], [[-x, front], [-post, front]]]
}

/** The wall, stone by stone: a course of big ones on the snow, and smaller ones laid over most of their joints */
export function wallStones(): WallStone[] {
  const random = seededRandom(77)
  const out: WallStone[] = []
  for (const [[x0, z0], [x1, z1]] of runs()) {
    const far = Math.hypot(x1 - x0, z1 - z0)
    const count = Math.max(1, Math.round(far / 1.18))
    const along = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2
    for (let i = 0; i < count; i++) {
      const at = (k: number): [number, number] => [x0 + ((x1 - x0) * k) / count + (random() - 0.5) * 0.12, z0 + ((z1 - z0) * k) / count + (random() - 0.5) * 0.12]
      const [x, z] = at(i + 0.5)
      const tall = 0.26 + random() * 0.08
      out.push({ x, y: landAt(x, z) + tall * 0.62, z, half: [0.56 + random() * 0.1, tall, 0.28 + random() * 0.07], yaw: along + (random() - 0.5) * 0.25, seed: Math.floor(random() * 97) })
      if (i === count - 1 || random() < 0.6) continue
      const [ux, uz] = at(i + 1)
      out.push({ x: ux, y: landAt(ux, uz) + 0.6 + random() * 0.06, z: uz, half: [0.3 + random() * 0.1, 0.16 + random() * 0.05, 0.2 + random() * 0.05], yaw: along + (random() - 0.5) * 0.5, seed: Math.floor(random() * 97) })
    }
  }
  return out
}

/** The stones the turf walls end against at all four corners of the church, and the slab before the door */
export function footingStones(): WallStone[] {
  const out: WallStone[] = []
  let seed = 5
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const [x, z] = [side * (NAVE.w / 2 + 0.75), end * (NAVE.l / 2 - 0.05)]
      const low = landAt(x, z)
      out.push({ x, y: low + 0.2, z, half: [0.52, 0.3, 0.3], yaw: 0.1 * side, seed: seed++ })
      out.push({ x: x - side * 0.12, y: low + 0.68, z: z - end * 0.04, half: [0.4, 0.24, 0.27], yaw: -0.2 * end, seed: seed++ })
    }
  }
  out.push({ x: 0, y: landAt(0, NAVE.l / 2 + 0.45) - 0.05, z: NAVE.l / 2 + 0.45, half: [0.62, 0.13, 0.38], yaw: 0.06, seed: 3 })
  return out
}

const stonePart = (shapes: THREE.BufferGeometry[], s: WallStone, i: number): Part => put(rock(shapes, s.seed, s.half), TINTS[i % TINTS.length], [s.x, s.y, s.z], [0, s.yaw, 0])

const LEAN = new THREE.Euler(0, 0, 0, 'YXZ')
const UP = new THREE.Vector3()

/** One marker: a cross of white boards, or a thinner one of iron, standing in the snow as it has come to lean */
export function markerParts(m: Marker): Part[] {
  const foot = landAt(m.x, m.z) - 0.15
  const turn: Vec3 = [m.lean[0], m.yaw, m.lean[1]]
  // A point up the leaning post, in the church's frame
  const up = (y: number): Vec3 => {
    UP.set(0, y, 0).applyEuler(LEAN.set(turn[0], turn[1], turn[2], 'YXZ'))
    return [m.x + UP.x, foot + UP.y, m.z + UP.z]
  }
  const [thick, wide] = m.iron ? [0.03, 0.34] : [0.07, 0.46]
  const parts = [put(board(thick, m.tall + 0.15, thick * 0.7), m.iron ? IRON : TRIM, up((m.tall + 0.15) / 2), turn), put(board(wide, thick, thick * 0.7), m.iron ? IRON : TRIM, up(m.tall * 0.76 + 0.15), turn)]
  return m.iron ? kind('iron', parts) : made('paint', parts)
}

/** The gate, painted white: two posts, a beam over the way in, a little roof above the bell, and a picket leaf standing half open into the yard */
export function gateParts(): Part[] {
  const { z, half, beam, post } = GATE
  const foot = Math.min(landAt(-half, z), landAt(half, z)) - 0.2
  const posts = [-1, 1].map((side) => put(board(0.13, post - foot, 0.13), TRIM, [side * (half + 0.07), (post + foot) / 2, z]))
  const roof = [-1, 1].map((side) => put(board(2 * half + 0.6, 0.03, 0.46), TRIM, [0, post + 0.14, z + side * 0.17], [side * 0.62, 0, 0]))
  // The leaf hangs on the left post going in and stands open, swung into the yard
  const [open, hinge] = [1.15, -half + 0.02]
  const along = (d: number): [number, number] => [hinge + Math.cos(open) * d, z - Math.sin(open) * d]
  const low = landAt(0, z) + 0.12
  const pickets = [0.1, 0.36, 0.62, 0.88, 1.14].map((d, i) => put(board(0.08, 0.9 + (i % 2) * 0.05, 0.025), TRIM, [along(d)[0], low + 0.47, along(d)[1]], [0, open, 0]))
  const rails = [0.22, 0.7].map((y) => put(board(1.24, 0.06, 0.03), TRIM, [along(0.62)[0] + 0.02, low + y, along(0.62)[1] + 0.02], [0, open, 0]))
  return [
    ...made('paint', [...posts, put(board(2 * half + 0.4, 0.12, 0.13), TRIM, [0, beam, z]), put(board(2 * half + 0.4, 0.1, 0.1), TRIM, [0, post - 0.05, z]), ...roof, ...pickets, ...rails]),
    // The bell rope, led down the post and made fast so that nobody walks into it
    put(tube([[0.2, BELL.y + 0.16, z], [half - 0.1, BELL.y - 0.25, z + 0.06], [half - 0.02, 1.5, z + 0.09], [half + 0.0, 1.2, z + 0.1]], 0.012, 5, 14), '#a8946a', [0, 0, 0]),
  ]
}

/** The bed of small stones and earth the big ones are laid on and against: a low lumpy bank along every run of the wall */
export function wallCore(): Part[] {
  const out: Part[] = []
  for (const [[x0, z0], [x1, z1]] of runs()) {
    const far = Math.hypot(x1 - x0, z1 - z0)
    const count = Math.ceil(far / 0.5)
    const yaw = Math.atan2(x1 - x0, z1 - z0)
    for (let i = 0; i < count; i++) {
      const [x, z] = [x0 + ((x1 - x0) * (i + 0.5)) / count, z0 + ((z1 - z0) * (i + 0.5)) / count]
      const size = 0.27 + 0.08 * noise2(x * 1.7 + 3, z * 1.7)
      out.push(put(boulder(size, i * 7 + x, [1.15, 0.85, 0.95], 1), CORE[(i * 3) % CORE.length], [x, landAt(x, z) + size * 0.4, z], [0, yaw + (i % 3) * 0.4, 0]))
    }
  }
  return made('plain', out)
}

/**
 * The bell in its own frame: it hangs from the origin and swings about it. A lathe-turned bronze, its yoke of wood
 * across the top, the arm the rope pulls on, and the clapper hanging inside.
 */
export function bellGeometry(): THREE.BufferGeometry {
  const profile: [number, number][] = [[0.0, -0.06], [0.05, -0.065], [0.085, -0.1], [0.1, -0.17], [0.11, -0.25], [0.135, -0.31], [0.17, -0.345], [0.175, -0.36], [0.15, -0.36], [0.1, -0.3], [0.085, -0.2], [0.06, -0.11], [0.0, -0.09]]
  const parts: Part[] = [
    ...made('smooth', [put(lathe(profile, 20), BRONZE, [0, 0, 0]), put(rod(0.012, 0.26, 6), IRON, [0, -0.2, 0]), put(new THREE.SphereGeometry(0.035, 8, 6), IRON, [0, -0.33, 0])]),
    ...made('wood', [put(board(0.36, 0.07, 0.09), WOOD, [0, -0.03, 0]), put(board(0.3, 0.035, 0.035), WOOD, [0.16, 0.07, 0], [0, 0, 0.55])]),
  ]
  return weather(mergeKinds(parts), false)
}

/**
 * The last coat over what was built, written into `aCoat` for the shader (stoneLook.ts): white paint gets a little
 * light of its own so that it reads by the moon alone, and snow lies on what faces up, thicker in a scanned rock's
 * hollows than on its shoulders. What was told to glow is left alone.
 */
export function weather(g: THREE.BufferGeometry, snowy = true): THREE.BufferGeometry {
  const { position: p, normal: n, color: c, aCoat: coat, aLook: look } = g.attributes
  for (let i = 0; i < p.count; i++) {
    if (coat.getX(i) > 0) continue
    const pale = Math.min(c.getX(i), c.getY(i), c.getZ(i)) > 0.45
    const scanned = look.getZ(i) === KIND.rock
    const lie = smoothstep(scanned ? 0.62 : 0.5, scanned ? 0.92 : 0.82, n.getY(i) + (noise2(p.getX(i) * 1.9 + 11, p.getZ(i) * 1.9) - 0.5) * (scanned ? 0.6 : 0.4))
    coat.setXYZ(i, pale ? 1 : 0.3, snowy ? lie : 0, 0)
  }
  return g
}

/** Everything that stands still: the turf, the timber, the wall, the gate and the markers, as one geometry */
export function stillGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const turf = turfGeometry()
  const stones = [...wallStones(), ...footingStones()].map((s, i) => stonePart(shapes, s, i))
  const built = [...timberParts(), ...stones, ...wallCore(), ...gateParts(), ...MARKERS.flatMap(markerParts), ...tufts(turf)]
  return mergeGeometries([turf, weather(mergeKinds(built))], false)
}

/** The lantern flame: a drop of light, drawn as it is */
export const flameGeometry = (): THREE.BufferGeometry => new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1.6, 1)
