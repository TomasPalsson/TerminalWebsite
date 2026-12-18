import * as THREE from 'three'
import { mergeParts, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { chip, plank, slab } from './pierShapes'
import { SEA_LEVEL, groundAt } from '../terrain'
import { HALF, POST_X, PX, ROWS, TOP, WIDTH, Z0, Z1 } from './pierLayout'

const BOARDS = ['#6b6153', '#5a5145', '#7a705f', '#4d4338', '#665d50', '#837865', '#35302a']
const TAR = '#211c18'
const WET = '#171d20'

/** Boards laid across, each a little off: length, level and angle */
export function plankParts(): Part[] {
  const random = seededRandom(31)
  const parts: Part[] = []
  for (let z = Z0; z > Z1; ) {
    const w = 0.15 + random() * 0.08
    const len = WIDTH - 0.02 + (random() - 0.5) * 0.05
    parts.push({
      shape: plank(len, w, 0.06),
      color: BOARDS[Math.floor(random() * BOARDS.length)],
      at: [PX + (random() - 0.5) * 0.05, TOP - 0.03 + (random() - 0.5) * 0.006, z - w / 2],
      turn: [(random() - 0.5) * 0.01, (random() - 0.5) * 0.012, (random() - 0.5) * 0.008],
    })
    z -= w + 0.012
  }
  return parts
}

/** Beams under the boards, and the facing boards along both edges */
export function frameParts(): Part[] {
  const random = seededRandom(7)
  const parts: Part[] = []
  const length = Z0 - Z1
  for (const x of [-0.95, 0, 0.95]) {
    parts.push({ shape: slab(0.14, 0.2, length, 0.01), color: TAR, at: [PX + x, TOP - 0.16, (Z0 + Z1) / 2] })
  }
  for (let z = Z0; z > Z1 + 0.5; ) {
    const run = 2.6 + random() * 1.2
    const mid = z - run / 2
    for (const side of [-1, 1]) {
      parts.push({
        shape: slab(0.04, 0.24, run - 0.02, 0.008),
        color: BOARDS[Math.floor(random() * BOARDS.length)],
        at: [PX + side * (HALF + 0.005 + random() * 0.01), TOP - 0.12, mid],
        turn: [0, 0, (random() - 0.5) * 0.01],
      })
    }
    z -= run
  }
  for (const z of ROWS) parts.push({ shape: slab(WIDTH + 0.1, 0.14, 0.13, 0.01), color: TAR, at: [PX, TOP - 0.3, z] })
  return parts
}

/** One tarred post, dark and wet below the tide mark; `above` is how far it stands over the boards */
function postAt(x: number, z: number, above: number, random: () => number): Part[] {
  const bed = groundAt(x, z) - 0.25
  const top = TOP + above
  const mark = SEA_LEVEL + 0.55
  const lean: [number, number, number] = [(random() - 0.5) * 0.02, 0, (random() - 0.5) * 0.02]
  const r = 0.12 + random() * 0.02
  return [
    { shape: rod(r + 0.012, mark - bed, 10, r + 0.004), color: WET, at: [x, (bed + mark) / 2, z], turn: lean },
    { shape: rod(r + 0.004, top - mark, 10, r - 0.004), color: TAR, at: [x, (mark + top) / 2, z], turn: lean },
    { shape: rod(r + 0.02, 0.1, 10), color: '#6f726a', at: [x, SEA_LEVEL - 0.35, z] },
  ]
}

export function postParts(): Part[] {
  const random = seededRandom(19)
  const parts: Part[] = []
  ROWS.forEach((z, row) => {
    for (const side of [-1, 1]) {
      const above = row % 3 === 1 ? 0.5 : -0.1
      parts.push(...postAt(PX + side * POST_X, z + (random() - 0.5) * 0.06, above, random))
    }
    // X-brace between the pair, in the water on the way up
    if (row % 2 === 0) {
      const rise = TOP - 0.45 - (SEA_LEVEL - 0.6)
      const run = POST_X * 2
      const turn = Math.atan2(rise, run)
      parts.push({ shape: slab(Math.hypot(rise, run), 0.1, 0.05, 0.006), color: WET, at: [PX, (TOP - 0.45 + SEA_LEVEL - 0.6) / 2, z + 0.13], turn: [0, 0, turn] })
      parts.push({ shape: slab(Math.hypot(rise, run), 0.1, 0.05, 0.006), color: WET, at: [PX, (TOP - 0.45 + SEA_LEVEL - 0.6) / 2, z + 0.16], turn: [0, 0, -turn] })
    }
  })
  return parts
}

/** Ice that has grown up each post where the water laps it */
export function collarParts(): Part[] {
  const random = seededRandom(23)
  const parts: Part[] = []
  ROWS.forEach((z, row) => {
    for (const side of [-1, 1]) {
      const r = 0.128
      const profile: [number, number][] = [
        [r, -0.2], [r + 0.02 + random() * 0.015, -0.12], [r + 0.04 + random() * 0.025, -0.02], [r + 0.03 + random() * 0.02, 0.1], [r + 0.015, 0.2], [r + 0.002, 0.27],
      ]
      parts.push({ shape: chip(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 10), 0.022, row), color: ['#8fb7cb', '#7fa9bf', '#9cc2d3'][Math.floor(random() * 3)], at: [PX + side * POST_X, SEA_LEVEL, z], turn: [(random() - 0.5) * 0.06, random() * 6, 0] })
    }
  })
  // Icicles along the facing boards
  for (let i = 0; i < 44; i++) {
    const len = 0.07 + random() ** 2 * 0.3
    const side = i % 2 ? 1 : -1
    parts.push({ shape: rod(0.014 + random() * 0.01, len, 5, 0.002), color: '#d6eaf3', at: [PX + side * (HALF + 0.02), TOP - 0.24 - len / 2, Z0 - 0.4 - random() * (Z0 - Z1 - 0.8)], turn: [Math.PI, 0, 0] })
  }
  return parts
}

/** Where posts meet the water: centres for the ripples */
export const waterSpots = (): [number, number][] => ROWS.flatMap((z) => [-1, 1].map((s): [number, number] => [PX + s * POST_X, z]))

export const snowCap = (x: number, y: number, z: number, r: number): Part => ({ shape: new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), color: '#dfe9f5', at: [x, y, z] })

/** The planks' photograph: five boards side by side, 1.5 m of them, a row of nail heads this far down the picture */
const PHOTO = { boards: 5, span: 1.5, nails: 0.146 }
/** The beams the boards are nailed to lie this far either side of the middle */
const NAILED = 0.95

/** Which photographed board a deck board wears, and which way round: the same for the same board every time */
export const boardPick = (i: number): { board: number; flip: number } => ({ board: (i * 7 + Math.floor(i / 3)) % PHOTO.boards, flip: (i * 5 + Math.floor(i / 2)) % 2 ? 1 : -1 })

/**
 * Where a point of deck board i lies in the photograph: `across` runs 0 to 1 over the board's width, x is metres from
 * the pier's centre line. Each board keeps inside one photographed board, and the nail heads land on the two beams.
 */
export function boardUv(i: number, across: number, x: number): [number, number] {
  const { board, flip } = boardPick(i)
  return [(board + 0.07 + 0.86 * across) / PHOTO.boards, PHOTO.nails + (flip * (x - flip * NAILED)) / (2 * NAILED)]
}

/** The deck boards as one geometry, each unwrapped over a photographed board of its own */
export function plankGeometry(): THREE.BufferGeometry {
  const parts = plankParts()
  const g = mergeParts(parts)
  const { position, uv } = g.attributes
  const each = position.count / parts.length
  parts.forEach((_, i) => {
    const zs = Array.from({ length: each }, (_, k) => position.getZ(i * each + k))
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)]
    for (let k = i * each; k < (i + 1) * each; k++) uv.setXY(k, ...boardUv(i, (position.getZ(k) - z0) / (z1 - z0), position.getX(k) - PX))
  })
  return g
}

/** Beams and facing boards, their grain running along them at the photograph's own scale, each side cut from a board of its own */
export function frameGeometry(): THREE.BufferGeometry {
  const g = mergeParts(frameParts())
  const { position, uv } = g.attributes
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (TOP - position.getY(k) + 0.03) / PHOTO.span + Math.round(position.getX(k)) / PHOTO.boards, position.getZ(k) / PHOTO.span)
  return g
}
