import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { SEA_LEVEL, noise2, smoothstep } from '../terrain'
import { mergeKinds, rock } from './stoneSurface'

/**
 * The eagle's rock: one stack standing out of the fjord west of the seals' skerry, nine metres off the beach, where
 * nobody can walk up to it. It is piled of the scanned rocks that lie along the shore (rocks.glb) and drawn as they
 * are (stoneLook.ts): snow on what faces up, wet and dark where the sea washes it, and whitewashed under the perch.
 * Everything here is in the world's own metres; heights are above the sea.
 */
export const ROCK = { x: -34, z: -58 }
/** How high its top stands over the sea: the knob the bird grips */
export const TOP = 1.9
/** No rock beyond this far from its middle */
export const REACH = 3.2
/** Where on the rock the knob is: at its landward lip */
export const PERCH = { x: 0.1, z: 0.35 } as const
/** The shoulder the knob stands on is this far under it, so that folded wings and a tail hang clear of the stone */
export const DROP = 0.42
/** How far down under the water the rocks go */
const DEEP = 0.9

/** One rock of the pile: where from the middle, half its length and width, from how high to how high it stands, how it is turned, which scan */
type Lump = { x: number; z: number; a: number; b: number; foot: number; top: number; yaw: number; seed: number; fine?: boolean }
/** The big rock, whose shoulder under the perch is brought to DROP below the top whatever the scan's own shape */
const MAIN: Lump = { x: 0, z: -0.1, a: 1.45, b: 1.2, foot: -DEEP, top: TOP - DROP, yaw: 0.4, seed: 3, fine: true }
/** The knob: a stone under the branch the bird grips, which is before its feet, and little wider, so that wings and tail hang free. It is cut off level at TOP. */
const KNOB: Lump = { x: PERCH.x + 0.04, z: PERCH.z + 0.14, a: 0.26, b: 0.29, foot: TOP - DROP - 0.3, top: TOP + 0.2, yaw: 0.3, seed: 7, fine: true }
const REST: Lump[] = [
  { x: -0.5, z: -0.45, a: 0.75, b: 0.62, foot: TOP - 1.5, top: TOP - 0.28, yaw: 2.2, seed: 12, fine: true },
  { x: 1.35, z: 0.55, a: 1.0, b: 0.8, foot: -DEEP, top: 0.8, yaw: 1.3, seed: 8 },
  { x: -1.3, z: -0.75, a: 0.85, b: 0.7, foot: -DEEP, top: 0.5, yaw: 2.6, seed: 5 },
  { x: 0.2, z: 1.5, a: 0.55, b: 0.45, foot: -DEEP, top: 0.3, yaw: 0.9, seed: 11 },
]
const TINTS = ['#6b727d', '#5b626d', '#666c76', '#7b828d']

/** One scanned rock stood where its lump says, in the world */
function stand(shapes: THREE.BufferGeometry[], l: Lump): THREE.BufferGeometry {
  const made = rock(shapes, l.seed, [l.a, (l.top - l.foot) / 2, l.b], l.fine)
  return made.rotateY(l.yaw).translate(ROCK.x + l.x, SEA_LEVEL + (l.top + l.foot) / 2, ROCK.z + l.z)
}

/** How high a rock stands above the sea within `r` of a spot of the pile: its highest corner there */
export function heightNear(g: THREE.BufferGeometry, x: number, z: number, r: number): number {
  const p = g.attributes.position
  let top = -Infinity
  for (let i = 0; i < p.count; i++) {
    if (Math.hypot(p.getX(i) - ROCK.x - x, p.getZ(i) - ROCK.z - z) < r) top = Math.max(top, p.getY(i) - SEA_LEVEL)
  }
  return top
}

/** The rocks of the pile as parts: the big one, the knob and a shoulder standing in it, the rest in the water at its foot */
export function stackParts(shapes: THREE.BufferGeometry[]): Part[] {
  const main = stand(shapes, MAIN)
  // A scan is highest where it pleases: the big rock is lifted until it is the shoulder under the perch that stands DROP below the top
  const under = heightNear(main, KNOB.x, KNOB.z, 0.45)
  if (Number.isFinite(under)) main.translate(0, Math.min(1.2, TOP - DROP - under), 0)
  return [main, stand(shapes, KNOB), ...REST.map((l) => stand(shapes, l))].map((shape, i) => ({ shape, color: TINTS[i % TINTS.length] }))
}

const [WHITE, TINT] = [new THREE.Color('#cfccbd'), new THREE.Color()]

/**
 * The last coat, written into `aCoat` for the shader and into the colour: snow on what faces up and is out of the
 * spray, the stone wet below that, and the eagle's whitewash run down the stone from under its perch in streaks.
 */
export function weather(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, normal: n, color: c, aCoat: coat } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const [x, up, z] = [p.getX(i) - ROCK.x - PERCH.x, p.getY(i) - SEA_LEVEL, p.getZ(i) - ROCK.z - PERCH.z]
    const wet = 1 - smoothstep(0.2, 0.95, up + (noise2(p.getX(i) * 1.3, p.getZ(i) * 1.3) - 0.5) * 0.4)
    const below = TOP - up
    // A streak keeps to its bearing from the perch as it runs down
    const streak = smoothstep(0.35, 0.6, noise2(Math.atan2(x, z) * 2.6 + 4, below * 0.5))
    const white = streak * smoothstep(1.15, 0.5, Math.hypot(x, z)) * smoothstep(1.5, 0.3, below) * smoothstep(0.02, 0.12, below)
    TINT.fromBufferAttribute(c as THREE.BufferAttribute, i).lerp(WHITE, white * 0.9)
    c.setXYZ(i, TINT.r, TINT.g, TINT.b)
    coat.setXYZ(i, 0.4, smoothstep(0.55, 0.85, n.getY(i)) * (1 - wet) * (1 - white * 0.6), wet)
  }
  return g
}

/** The rock as one mesh. `shapes` are the scanned rocks (woodStones' `unitShapes`). */
export function rockGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeKinds(stackParts(shapes))
  const { position: p, normal: n } = g.attributes
  // Worn level where the bird grips: nothing stands above the top
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= SEA_LEVEL + TOP) continue
    p.setY(i, SEA_LEVEL + TOP)
    n.setXYZ(i, 0, 1, 0)
  }
  weather(g)
  g.computeBoundingSphere()
  return g
}
