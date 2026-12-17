import { rod, tube, type Part } from '../../room/geometry'
import { sagging, type Vec3 } from './cabinGeo'
import { OVERHANG, STOVE, Z_NORTH, Z_SOUTH, roofY } from './cabinDims'
import { LANTERN } from './cabinProps'

/** A bulb on a string: where it hangs, how big its halo is, its colour and when it twinkles */
export type Bulb = { at: Vec3; size: number; tint: Vec3; phase: number }

const WARM: Vec3 = [3.2, 1.75, 0.7]

/** Hooks along a line, with the cord sagging between them and a bulb every so often */
function span(from: Vec3, to: Vec3, hooks: number, per: number, sag: number): { bulbs: Bulb[]; cord: Vec3[][] } {
  const bulbs: Bulb[] = []
  const cord: Vec3[][] = []
  for (let h = 0; h < hooks; h++) {
    const [a, b]: [Vec3, Vec3] = [
      [from[0] + ((to[0] - from[0]) * h) / hooks, from[1], from[2]],
      [from[0] + ((to[0] - from[0]) * (h + 1)) / hooks, to[1], to[2]],
    ]
    cord.push(Array.from({ length: 9 }, (_, i) => sagging(a, b, sag, i / 8)))
    for (let i = 0; i < per; i++) {
      const [x, y, z] = sagging(a, b, sag, (i + 0.5) / per)
      bulbs.push({ at: [x, y - 0.045, z], size: 0.42, tint: WARM, phase: (h * per + i) * 2.399 })
    }
  }
  return { bulbs, cord }
}

/** Strings under the south and north eaves and along the porch's front beam */
export function strings() {
  const south = Z_SOUTH + OVERHANG - 0.05
  const north = Z_NORTH - OVERHANG + 0.05
  const lines = [
    span([-3.6, roofY(south) - 0.28, south], [3.6, roofY(south) - 0.28, south], 8, 5, 0.17),
    span([-3.6, roofY(north) - 0.28, north], [3.6, roofY(north) - 0.28, north], 8, 5, 0.17),
    span([-2.4, 1.55, Z_SOUTH + 1.02], [-0.3, 1.55, Z_SOUTH + 1.02], 2, 4, 0.1),
  ]
  const { x, y, z } = LANTERN
  const flame: Bulb = { at: [x, y, z], size: 1.1, tint: [4.2, 2.2, 0.9], phase: 9.1 }
  // The stove's glow under the chimney's hat, which is what lights the smoke from below
  const ember: Bulb = { at: [STOVE.x, 5.2, STOVE.z], size: 1.0, tint: [2.0, 0.75, 0.25], phase: 4.4 }
  return { bulbs: [...lines.flatMap((l) => l.bulbs), flame, ember], cord: lines.flatMap((l) => l.cord) }
}

let made: ReturnType<typeof strings> | null = null
/** The strings are worked out once and shared by what draws them and what holds them */
export function stringsOnce() {
  made ??= strings()
  return made
}

/** The cords and the sockets the bulbs screw into, black against the glow */
export function cordParts(): Part[] {
  const { bulbs, cord } = stringsOnce()
  return [
    ...cord.map((points): Part => ({ shape: tube(points, 0.0035, 4, 8), color: '#0a0a0b' })),
    ...bulbs.filter((b) => b.size < 0.5).map(({ at: [x, y, z] }): Part => ({ shape: rod(0.011, 0.045, 5), color: '#0d0d0e', at: [x, y + 0.04, z] })),
  ]
}
