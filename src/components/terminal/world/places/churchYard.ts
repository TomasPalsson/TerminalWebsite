import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lathe, rod, tube, type Part } from '../../room/geometry'
import { noise2, smoothstep } from '../terrain'
import { sodParts } from './churchSods'
import { board, put, timberParts } from './churchBuild'
import { BELL, GATE, MARKERS, NAVE, landAt, type Marker } from './churchLayout'
import { faceAt, tufts, turfGeometry } from './churchTurf'
import { cornerStones, fallenStones, slab, wallCore, wallStones, type WallStone } from './churchWall'
import { made } from './farmSurface'
import { KIND, kind, mergeKinds, rock } from './stoneSurface'

type Vec3 = [number, number, number]

/**
 * What stands round the turf church, in the church's frame: the gate with its little roof and the bell under it,
 * grave markers that have had a hundred winters to lean, and the stones the turf walls stand on and end against.
 * The yard wall is churchWall.ts. `stillGeometry` joins all of it to the church as one draw call.
 */

const TINTS = ['#6b727d', '#7b828d', '#5b626d', '#80807c', '#666c76']
/** Stones laid in a wall are darker than the scanned ones: basalt off the hill, not river boulders */
const LAID = ['#4c5058', '#5a5e66', '#43464d', '#5e5c57', '#50545c', '#3e4148']
const [TRIM, WOOD, IRON, BRONZE] = ['#d8d6cc', '#4a3c2c', '#222428', '#8a7440']

/** The scanned stones the turf walls end against at all four corners of the church, and the slab before the door */
export function footingStones(): WallStone[] {
  const out: WallStone[] = []
  let seed = 5
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const z = end * (NAVE.l / 2 - 0.05)
      const x = side * (faceAt(landAt(side * 2.8, z)) - 0.25)
      const low = landAt(x, z)
      out.push({ x, y: low + 0.2, z, half: [0.52, 0.3, 0.3], yaw: 0.1 * side, seed: seed++ })
      out.push({ x: x - side * 0.5, y: low + 0.3, z: z - end * 0.02, half: [0.36, 0.34, 0.26], yaw: -0.2 * end, seed: seed++ })
    }
  }
  out.push({ x: 0, y: landAt(0, NAVE.l / 2 + 0.45) - 0.05, z: NAVE.l / 2 + 0.45, half: [0.62, 0.13, 0.38], yaw: 0.06, seed: 3 })
  return out
}

/** The course of flat stones the sod walls stand on, along the foot of both long sides */
export function plinthStones(): WallStone[] {
  const out: WallStone[] = []
  for (const side of [-1, 1]) {
    for (let i = 0, z = -NAVE.l / 2 + 0.75; z < NAVE.l / 2 - 0.5; i++) {
      const long = 0.5 + noise2(i * 3.7 + side, 1.5) * 0.3
      const x = side * (faceAt(landAt(side * 2.8, z)) + 0.04)
      out.push({ x, y: landAt(x, z + long / 2) + 0.09, z: z + long / 2, half: [long / 2 + 0.02, 0.15, 0.24], yaw: Math.PI / 2 + (noise2(i * 1.9, side + 4) - 0.5) * 0.16, seed: 40 + i * 2 + side })
      z += long
    }
  }
  return out
}

const tint = (i: number) => TINTS[i % TINTS.length]
/** A scanned rock pressed into a stone's box, and a slab made for it */
const rockPart = (shapes: THREE.BufferGeometry[], s: WallStone, i: number): Part => put(rock(shapes, s.seed, s.half), tint(i), [s.x, s.y, s.z], [0, s.yaw, 0])
const slabPart = (s: WallStone, i: number): Part => put(slab(s.half, s.seed), LAID[(i + s.seed) % LAID.length], [s.x, s.y, s.z], [s.tip?.[0] ?? 0, s.yaw, s.tip?.[1] ?? 0])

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

/** Wind has packed snow into the joints of the sod walls and left it there in patches: no face of them is quite bare */
export function dusted(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, aCoat: coat } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const blown = 0.3 + 0.3 * noise2(p.getZ(i) * 0.9 + p.getX(i), p.getY(i) * 2.3)
    coat.setY(i, Math.max(coat.getY(i), blown))
  }
  return g
}

/** Everything that stands still: the turf and its facing of sods, the timber, the wall, the gate and the markers, as one geometry */
export function stillGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const turf = turfGeometry()
  const scanned = footingStones().map((s, i) => rockPart(shapes, s, i))
  const laid = [...wallStones(), ...cornerStones(), ...fallenStones(), ...plinthStones()].map(slabPart)
  const built = [...timberParts(), ...scanned, ...laid, ...wallCore(), ...gateParts(), ...MARKERS.flatMap(markerParts), ...tufts(turf)]
  return mergeGeometries([turf, dusted(weather(mergeKinds(sodParts()))), weather(mergeKinds(built))], false)
}

/** The lantern flame: a drop of light, drawn as it is */
export const flameGeometry = (): THREE.BufferGeometry => new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1.6, 1)
