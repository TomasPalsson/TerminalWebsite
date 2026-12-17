import { box, rod, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { pillow } from './cabinGeo'
import { GROUND, X_OUT, Z_MID, Z_NORTH, Z_SOUTH } from './cabinDims'

/** What a prop is made of: things that stay dark, and snow that lies on their tops */
export type Kit = { timber: Part[]; snow: Part[] }

export const SNOW = '#dfe9f5'
const IRON = '#1a1c20'
const STONE = '#3b3e45'

/** Snow of the given size lying with its underside at y */
const lump = (x: number, y: number, z: number, w: number, d: number, h: number, seed: number, turn?: [number, number, number]): Part => ({
  shape: pillow(w, d, h, seed, 3, Math.max(6, Math.min(12, Math.round(Math.max(w, d) * 6)))),
  color: SNOW,
  at: [x, y, z],
  turn,
})

/** The lantern's bracket, chain and iron cage; the flame itself is drawn with the other lights */
export const LANTERN = { x: -0.62, y: 0.9, z: 5.8 }

function lantern(): Part[] {
  const { x, y, z } = LANTERN
  const cage = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]): Part => ({ shape: rod(0.007, 0.2, 5), color: IRON, at: [x + a * 0.05, y, z + b * 0.05] }))
  return [
    { shape: box(0.04, 0.04, 0.4, 0.004), color: IRON, at: [x, 1.32, Z_SOUTH + 0.2] },
    { shape: box(0.03, 0.34, 0.03, 0.004), color: IRON, at: [x, 1.15, Z_SOUTH + 0.06], turn: [0, 0, 0] },
    { shape: rod(0.006, 0.2, 5), color: IRON, at: [x, y + 0.2, z] },
    { shape: box(0.13, 0.03, 0.13, 0.004), color: IRON, at: [x, y - 0.11, z] },
    { shape: rod(0.095, 0.07, 4, 0.02), color: IRON, at: [x, y + 0.14, z], turn: [0, Math.PI / 4, 0] },
    { shape: rod(0.028, 0.02, 8), color: IRON, at: [x, y + 0.19, z] },
    ...cage,
  ]
}

/** A pent roof over the door on two posts, with the snow of the whole winter on it */
function porch(): Kit {
  const [x0, x1] = [-2.4, -0.3]
  const cx = (x0 + x1) / 2
  const tilt = Math.atan(0.23 / 0.95)
  const timber: Part[] = [
    { shape: box(x1 - x0 + 0.1, 0.05, 1.05, 0.004), color: '#1a1b1e', at: [cx, 1.84, Z_SOUTH + 0.5], turn: [tilt, 0, 0] },
    { shape: box(x1 - x0 + 0.1, 0.13, 0.09, 0.004), color: '#1c1d20', at: [cx, 1.66, Z_SOUTH + 0.95] },
    { shape: box(x1 - x0, 0.12, 0.1, 0.004), color: '#1c1d20', at: [cx, 1.88, Z_SOUTH + 0.06] },
    ...[x0 + 0.1, x1 - 0.1].flatMap((x): Part[] => [
      { shape: box(0.1, 2.7, 0.1, 0.004), color: '#1f2023', at: [x, (GROUND + 1.72) / 2, Z_SOUTH + 0.88] },
      { shape: box(0.05, 0.5, 0.05, 0.004), color: '#1f2023', at: [x + (x < cx ? 0.18 : -0.18), 1.4, Z_SOUTH + 0.88], turn: [0, 0, x < cx ? -0.8 : 0.8] },
    ]),
  ]
  return { timber, snow: [lump(cx, 1.88, Z_SOUTH + 0.5, 2.55, 1.2, 0.2, 21, [tilt, 0, 0])] }
}

/** Slabs of basalt from the door out into the yard, each a little out of line */
function steps(): Kit {
  const slabs: [number, number, number, number, number, number][] = [
    [-1.35, 5.72, 1.3, 0.55, -0.88, 0.02],
    [-1.43, 6.2, 1.5, 0.5, -0.935, -0.04],
    [-1.55, 6.72, 0.95, 0.65, -0.96, 0.07],
  ]
  const timber = slabs.map(([x, z, w, d, top, turn]): Part => ({ shape: box(w, 0.3, d, 0.05), color: STONE, at: [x, top - 0.15, z], turn: [0, turn, 0] }))
  const scraper: Part[] = [
    { shape: box(0.36, 0.03, 0.13, 0.004), color: IRON, at: [-2.2, GROUND + 0.02, 6.0] },
    ...[-0.14, 0.14].map((dx): Part => ({ shape: box(0.035, 0.34, 0.035, 0.004), color: IRON, at: [-2.2 + dx, GROUND + 0.18, 6.0] })),
    { shape: box(0.33, 0.02, 0.05, 0.004), color: IRON, at: [-2.2, GROUND + 0.3, 6.0] },
    { shape: box(0.25, 0.05, 0.07, 0.004), color: '#2a241f', at: [-2.2, GROUND + 0.1, 6.0] },
  ]
  return { timber: [...timber, ...scraper, ...boots()], snow: [lump(-1.8, -0.9, 6.25, 0.5, 0.3, 0.05, 3), lump(-0.95, -0.945, 6.35, 0.5, 0.3, 0.05, 5), lump(-1.5, -0.97, 7.1, 0.6, 0.4, 0.07, 6)] }
}

/** Two boots kicked off at the door, one of them fallen over */
function boots(): Part[] {
  const boot = (x: number, z: number, fall: number): Part[] => [
    { shape: box(0.11, 0.045, 0.3, 0.004), color: '#0f0f10', at: [x, -0.86, z], turn: [0, 0.3, fall] },
    { shape: box(0.1, 0.17, 0.12, 0.03), color: '#2a2018', at: [x - fall * 0.1, -0.76 - fall * 0.15, z - 0.07], turn: [0, 0.3, fall] },
    { shape: box(0.09, 0.08, 0.14, 0.025), color: '#2a2018', at: [x + 0.03 * Math.sin(0.3), -0.83, z + 0.06], turn: [0, 0.3, fall] },
  ]
  return [...boot(-1.82, 5.7, 0), ...boot(-1.64, 5.78, 1.2)]
}

/** A bench against the wall with a mug somebody left on it */
export const BENCH = { x: 1.3, z: 5.72, w: 1.7, d: 0.5 }

function bench(): Kit {
  const { x, z } = BENCH
  const timber: Part[] = [
    ...[-0.16, 0, 0.16].map((dz): Part => ({ shape: box(1.7, 0.045, 0.14, 0.004), color: '#3a2e25', at: [x, -0.52, z + dz] })),
    ...[-0.72, 0.72].flatMap((dx) => [-0.17, 0.17].map((dz): Part => ({ shape: box(0.07, 0.46, 0.07, 0.004), color: '#2a221c', at: [x + dx, -0.75, z + dz] }))),
    { shape: box(1.5, 0.08, 0.03, 0.004), color: '#2a221c', at: [x, -0.585, z + 0.2] },
    { shape: rod(0.04, 0.09, 12), color: '#7a1d1d', at: [x - 0.12, -0.45, z + 0.02] },
    { shape: tube([[x - 0.08, -0.42, z + 0.02], [x - 0.03, -0.45, z + 0.02], [x - 0.08, -0.49, z + 0.02]], 0.006, 5), color: '#7a1d1d' },
  ]
  return { timber, snow: [lump(x + 0.58, -0.5, z, 0.62, 0.46, 0.1, 8), lump(x - 0.63, -0.5, z + 0.02, 0.4, 0.44, 0.08, 9), lump(x - 0.12, -0.425, z + 0.02, 0.1, 0.1, 0.012, 2)] }
}

/** Split birch stacked against the wall, ends out, and a block with an axe left in it */
function woodpile(): Kit {
  const random = seededRandom(404)
  const heights = [6, 7, 8, 8, 8, 8, 7]
  const [x0, w] = [2.3, 1.12]
  const timber: Part[] = []
  const snow: Part[] = []
  heights.forEach((rows, c) => {
    const x = x0 + (c + 0.5) * (w / heights.length)
    for (let r = 0; r < rows; r++) {
      const radius = 0.056 + random() * 0.04
      const [px, py, pz] = [x + (random() - 0.5) * 0.03 + (r % 2) * 0.03, GROUND + 0.08 + r * 0.152 + (random() - 0.5) * 0.012, Z_SOUTH + 0.27 + (random() - 0.5) * 0.1]
      const tilt: [number, number, number] = [Math.PI / 2 + (random() - 0.5) * 0.05, 0, (random() - 0.5) * 0.06]
      const wood = ['#e8c892', '#d9b57c', '#c2a070', '#a88c64'][Math.floor(random() * 4)]
      timber.push({ shape: rod(radius, 0.5, 10), color: ['#3a2c20', '#43332a', '#30241a'][Math.floor(random() * 3)], at: [px, py, pz], turn: tilt })
      timber.push({ shape: rod(radius * 0.86, 0.512, 10), color: wood, at: [px, py, pz], turn: tilt })
      // The heart of the log, darker, so each end reads as a cut face with rings
      timber.push({ shape: rod(radius * 0.32, 0.518, 7), color: '#7a5a3a', at: [px, py, pz], turn: tilt })
    }
    snow.push(lump(x, GROUND + 0.08 + rows * 0.152 - 0.04, Z_SOUTH + 0.27, w / heights.length + 0.05, 0.6, 0.1 + random() * 0.05, 30 + c, undefined))
  })
  return { timber: [...timber, ...stakes(x0, w), ...chopping(random)], snow: [...snow, lump(3.05, GROUND + 0.4, 6.68, 0.36, 0.36, 0.06, 12)] }
}

function stakes(x0: number, w: number): Part[] {
  return [x0 - 0.04, x0 + w + 0.04].map((x, i): Part => ({ shape: box(0.07, 1.5, 0.07, 0.004), color: '#2a221c', at: [x, GROUND + 0.7, Z_SOUTH + 0.5], turn: [0, 0, i ? -0.03 : 0.04] }))
}

function chopping(random: () => number): Part[] {
  const [bx, bz] = [3.05, 6.68]
  const chips = Array.from({ length: 14 }, (): Part => ({ shape: box(0.07, 0.012, 0.03, 0.004), color: '#c4a06a', at: [bx + (random() - 0.5) * 1.3, GROUND + 0.01, bz + (random() - 0.5) * 1.1], turn: [0, random() * 3, 0] }))
  return [
    { shape: rod(0.19, 0.4, 14, 0.18), color: '#3b2e22', at: [bx, GROUND + 0.18, bz] },
    { shape: rod(0.012, 0.75, 6), color: '#6b5238', at: [bx - 0.02, GROUND + 0.7, bz + 0.1], turn: [0.15, 0, 0.5] },
    { shape: box(0.05, 0.13, 0.16, 0.004), color: '#23262b', at: [bx + 0.1, GROUND + 0.5, bz - 0.06], turn: [0.15, 0, 0.5] },
    ...chips,
  ]
}

/** Skis, poles and a shovel leant on the wall west of the porch */
function gear(): Kit {
  const lean = -0.17
  const ski = (x: number, color: string): Part[] => [
    { shape: box(0.075, 1.95, 0.014, 0.004), color, at: [x, GROUND + 0.96, Z_SOUTH + 0.2], turn: [lean, 0, 0] },
    { shape: box(0.08, 0.1, 0.03, 0.004), color: IRON, at: [x, GROUND + 0.9, Z_SOUTH + 0.28], turn: [lean, 0, 0] },
  ]
  const pole = (x: number): Part[] => [
    { shape: rod(0.008, 1.3, 5), color: '#454851', at: [x, GROUND + 0.65, Z_SOUTH + 0.14], turn: [lean * 0.8, 0, 0] },
    { shape: rod(0.04, 0.008, 10), color: '#7a1d1d', at: [x, GROUND + 0.1, Z_SOUTH + 0.26], turn: [lean * 0.8, 0, 0] },
  ]
  const shovel: Part[] = [
    { shape: rod(0.014, 1.25, 6), color: '#8a6b45', at: [-3.28, GROUND + 0.62, Z_SOUTH + 0.2], turn: [-0.12, 0, 0] },
    { shape: box(0.34, 0.02, 0.38, 0.004), color: '#b4551f', at: [-3.28, GROUND + 0.2, Z_SOUTH + 0.37], turn: [-0.12 - 0.35, 0, 0] },
    { shape: box(0.2, 0.025, 0.03, 0.004), color: '#8a6b45', at: [-3.28, GROUND + 1.26, Z_SOUTH + 0.12], turn: [-0.12, 0, 0] },
  ]
  return { timber: [...ski(-3.0, '#e0dac6'), ...ski(-2.9, '#8a9bb0'), ...pole(-2.76), ...pole(-2.7), ...shovel], snow: [lump(-3.28, GROUND + 0.02, Z_SOUTH + 0.6, 0.6, 0.35, 0.08, 14)] }
}

/** Turns parts about the x axis through a pivot, as one thing leaning against a wall */
function leant(parts: Part[], pivot: [number, number], tilt: number): Part[] {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)]
  return parts.map((p) => {
    const [x, y, z] = p.at ?? [0, 0, 0]
    const [dy, dz] = [y - pivot[0], z - pivot[1]]
    const turn = p.turn ?? [0, 0, 0]
    return { ...p, at: [x, pivot[0] + dy * c - dz * s, pivot[1] + dy * s + dz * c], turn: [turn[0] + tilt, turn[1], turn[2]] }
  })
}

/** A kick-sled stood on its end against the north wall, where the fjord side can see it */
function sled(): Kit {
  const [x, z] = [-2.75, Z_NORTH - 0.06]
  const wood = '#6d4b2e'
  const upright: Part[] = [
    ...[-0.12, 0.12].map((dx): Part => ({ shape: box(0.025, 1.25, 0.04, 0.004), color: '#2a2d33', at: [x + dx, GROUND + 0.63, z] })),
    ...[0.25, 0.55, 0.85, 1.12].map((y): Part => ({ shape: box(0.3, 0.05, 0.02, 0.004), color: wood, at: [x, GROUND + y, z - 0.03] })),
    { shape: box(0.34, 0.025, 0.025, 0.004), color: '#2a2d33', at: [x, GROUND + 1.3, z] },
  ]
  return { timber: leant(upright, [GROUND, z - 0.05], -0.2), snow: [lump(x, GROUND + 0.02, z - 0.35, 0.6, 0.5, 0.1, 17)] }
}

/** Banks of snow where the wind piled it against the walls */
function drifts(): Part[] {
  return [
    lump(0, GROUND - 0.02, Z_NORTH - 0.05, 7.8, 1.3, 0.34, 40),
    lump(-3.3, GROUND - 0.02, Z_NORTH - 0.3, 1.8, 1.8, 0.5, 41),
    lump(3.2, GROUND - 0.02, Z_NORTH - 0.25, 2.2, 1.6, 0.45, 42),
    lump(X_OUT + 0.05, GROUND - 0.02, Z_MID, 1.2, 7.3, 0.46, 43),
    lump(-X_OUT - 0.05, GROUND - 0.02, Z_MID, 1.3, 7.3, 0.5, 44),
    lump(-3.1, GROUND - 0.02, Z_SOUTH + 0.2, 1.1, 0.7, 0.2, 45),
    lump(0.2, GROUND - 0.02, Z_SOUTH + 0.1, 1.0, 0.5, 0.12, 46),
    lump(3.35, GROUND - 0.02, Z_SOUTH + 0.5, 0.8, 1.2, 0.3, 47),
  ]
}

const merge = (kits: Kit[]): Kit => ({ timber: kits.flatMap((k) => k.timber), snow: kits.flatMap((k) => k.snow) })

/** Everything that stands about the cabin's feet */
export function propKit(): Kit {
  return merge([porch(), steps(), bench(), woodpile(), gear(), sled(), { timber: lantern(), snow: drifts() }])
}

