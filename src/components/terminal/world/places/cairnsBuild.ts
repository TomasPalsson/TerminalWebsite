import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import type { Solid } from '../colliders'
import { groundAt } from '../terrain'
import { SNOW, stone } from './starHillGeo'
import { kind, mergeKinds, rock } from './stoneSurface'

/** Along the ways from the cabin to everywhere else */
export const SPOTS: [number, number][] = [
  [-6, 12], [-16, 18], [8, 13], [19, 15], [12, -5], [20, -10], [-9, -8], [2, -22], [4, -32], [-24, -20], [-38, -30], [-50, -40],
  [40, -15], [54, -17], [66, -18], [40, 26], [46, 35], [58, 50], [-12, 34], [-40, 34], [-54, 43],
]
export const SOLIDS: Solid[] = SPOTS.map(([x, z]) => ({ x, z, r: 0.32 }))
const IRON = '#15161a'

const TINTS = ['#6b727d', '#7b828d', '#5b626d', '#80807c', '#666c76']
/** Half the width, height and depth of each stone from the ground up; the lowest course is two side by side */
const COURSES: [number, number, number][] = [[0.25, 0.13, 0.21], [0.25, 0.13, 0.21], [0.31, 0.13, 0.26], [0.25, 0.125, 0.21], [0.19, 0.12, 0.16]]
/** Where the lantern's foot stands above the ground */
const TOP = 0.675
/** Where its flame lights from (Cairns.tsx puts the lamp there) */
export const FLAME_UP = 0.85

/** The last stone, chosen for its flat top: whatever stands above the lantern's foot is taken off */
function capstone(g: THREE.BufferGeometry, top: number): THREE.BufferGeometry {
  const { position, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < top) continue
    position.setY(i, top)
    normal.setXYZ(i, 0, 1, 0)
  }
  return g
}

/** Stones piled knee high by travellers, flat ones chosen and each laid across the gap in the course below */
export function cairnStones(shapes: THREE.BufferGeometry[], x: number, z: number, seed: number): Part[] {
  const random = seededRandom(seed)
  const y = groundAt(x, z)
  const swing = random() * Math.PI
  let up = -0.03
  return COURSES.map((half, i): Part => {
    const pair = i < 2 ? (i ? -1 : 1) * 0.17 : 0
    const turn = swing + (i < 2 ? 0 : i * 1.9 + (random() - 0.5) * 0.8)
    if (i !== 1) up += half[1] * (i ? 1.3 : 0.9)
    const last = i === COURSES.length - 1
    const shape = rock(shapes, Math.floor(random() * 97), half)
    if (last) capstone(shape, TOP - 0.005 - up)
    return {
      shape,
      color: TINTS[Math.floor(random() * TINTS.length)],
      at: [x + Math.cos(swing) * pair + (random() - 0.5) * 0.05, y + up, z - Math.sin(swing) * pair + (random() - 0.5) * 0.05],
      turn: [last ? 0 : (random() - 0.5) * 0.14, turn, last ? 0 : (random() - 0.5) * 0.14],
    }
  })
}

/** A lantern stood on the top stone: iron, four posts and a roof */
function lanternParts(x: number, z: number): Part[] {
  const y = groundAt(x, z)
  return kind('iron', [
    { shape: box(0.15, 0.02, 0.15), color: IRON, at: [x, y + 0.685, z] },
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]): Part => ({ shape: rod(0.006, 0.16, 6), color: IRON, at: [x + a * 0.06, y + 0.77, z + b * 0.06] })),
    { shape: rod(0.1, 0.06, 4, 0.02), color: IRON, at: [x, y + 0.88, z], turn: [0, Math.PI / 4, 0] },
  ])
}

/**
 * What cairnsLook.ts needs to know of every corner (`aCairn`): x whether snow may lie there if it faces up (on a
 * `snowy` thing: out on a ledge, not under the next stone up, and not round the lantern, where it has melted), y how
 * far it is from the flame.
 */
function lit(g: THREE.BufferGeometry, x: number, z: number, snowy: boolean): THREE.BufferGeometry {
  const { position } = g.attributes
  const y = groundAt(x, z)
  const cairn = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const out = Math.hypot(position.getX(i) - x, position.getZ(i) - z)
    const up = position.getY(i) - y
    cairn[i * 2] = snowy ? THREE.MathUtils.smoothstep(out, 0.08, 0.2) * (1 - THREE.MathUtils.smoothstep(up, 0.5, 0.62)) : 0
    cairn[i * 2 + 1] = Math.hypot(out, up - FLAME_UP)
  }
  return g.setAttribute('aCairn', new THREE.BufferAttribute(cairn, 2))
}

/** One cairn: its stones, a drift blown against its foot, a lantern on top */
export function cairnGeometry(shapes: THREE.BufferGeometry[], i: number): THREE.BufferGeometry {
  const [x, z] = SPOTS[i]
  const drift: Part = { shape: stone(1.1, 0.2, 0.95, i + 3, true), color: SNOW, at: [x, groundAt(x, z) - 0.055, z], turn: [0, i * 1.3, 0] }
  const g = mergeGeometries([lit(mergeKinds(cairnStones(shapes, x, z, i + 5)), x, z, true), lit(mergeKinds([drift, ...lanternParts(x, z)]), x, z, false)])
  g.computeBoundingSphere()
  return g
}

/**
 * How far off a cairn's stones are still drawn: knee high, they are a few pixels by then, and it is the lantern that
 * is seen from afar, which is always drawn. A device to be spared lets them go sooner.
 */
export const STONES_TO = { full: 62, spared: 40 }
/** Let go this much further off than they are taken up again, so that a walker on the line does not flick them */
const SLACK = 3

/** Whether a cairn `away` metres off shows its stones; `was` is what was answered last */
export const stonesShown = (away: number, spared: boolean, was: boolean): boolean => away < (spared ? STONES_TO.spared : STONES_TO.full) + (was ? SLACK : -SLACK)
