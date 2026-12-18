import * as THREE from 'three'
import { rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { FX, FZ, HOUSE, SPOTS, ground, roofAt } from './farmLayout'
import { COLORS, at, cut, onFront, part, shade, type Vec3 } from './farmParts'
import { made } from './farmSurface'

/** Something that glows: a lit window pane or the flame of the lantern */
export type Glowing = { kind: 0 | 1; size: Vec3; position: Vec3 }

const PAINT = [COLORS.white, COLORS.ochre, COLORS.white] as const
const TRIM = [COLORS.ochre, COLORS.white, COLORS.ochre] as const

/** How far a gable runs from its middle towards `side` (-1 north, 1 south): to its eaves, or to the valley it shares with the house next door */
export function reach(i: number, side: number): number {
  const next = HOUSE.zs[i + side]
  return next === undefined ? HOUSE.width / 2 : Math.abs(next - HOUSE.zs[i]) / 2
}

/** Vertical boards across the gable, a little different each, cut to the roof's slope */
function boards(i: number): Part[] {
  const random = seededRandom(40 + i)
  const out: Part[] = []
  for (let dz = -2.5; dz <= 2.5; dz += 0.2) {
    // Past the valley the wall is the neighbour's
    if (Math.abs(dz) > reach(i, Math.sign(dz)) + 0.1) continue
    const top = roofAt(dz) + 0.01
    const h = top + 0.45
    out.push(part(cut(0.06, h, 0.19, 0), shade(PAINT[i], 0.88 + random() * 0.2), onFront(i, dz, top - h / 2, 0.03 + random() * 0.008), [0, 0, (random() - 0.5) * 0.012]))
  }
  return made('paint', out)
}

/** Barge boards along the gable's edges and a threshold of stone, snow on the step */
function trim(i: number): Part[] {
  const rise = (HOUSE.ridge - HOUSE.eaves) / (HOUSE.width / 2)
  const slope = Math.atan(rise)
  return [-1, 1].flatMap((side) => {
    const half = reach(i, side) / 2
    const [run, mid] = [(half * 2) / Math.cos(slope), HOUSE.ridge - half * rise + 0.05]
    return [
      made('paint', part(cut(0.1, 0.13, run + 0.1, 0.012), TRIM[i], onFront(i, side * half, mid, 0.055), [side * slope, 0, 0])),
      // The roof's load of snow, rolled over the edge of the gable
      part(cut(0.3, 0.13, run + 0.16, 0.06), COLORS.snow, onFront(i, side * half, mid + 0.115, -0.02), [side * slope, 0, 0]),
    ]
  })
}

/** Icicles along the gables' edges, where the day's melt ran down the boards and froze again */
function gableIcicles(i: number, random: () => number): Part[] {
  const rise = (HOUSE.ridge - HOUSE.eaves) / (HOUSE.width / 2)
  return Array.from({ length: 16 }, () => {
    const side = random() < 0.5 ? -1 : 1
    const dz = side * random() * reach(i, side) * 0.92
    const length = 0.06 + random() * random() * 0.3
    const shape = new THREE.CylinderGeometry(0.003, 0.011 + random() * 0.007, length, 5, 1, true)
    const under = HOUSE.ridge - Math.abs(dz) * rise - 0.04
    return made('smooth', part(shape, '#d3e8f5', onFront(i, dz, under - length / 2, 0.07)))
  })
}

type WindowSpec = { dz: number; y: number; w: number; h: number; lit?: boolean }

/** A small paned window: frame, cross of bars, and glass that is dark or lit from within */
function windowAt(i: number, { dz, y, w, h, lit }: WindowSpec, glowing: Glowing[]): Part[] {
  const f = 0.04
  const frame = made('paint', [
    part(cut(0.05, f, w + f * 2), COLORS.white, onFront(i, dz, y + h / 2 + f / 2, 0.085)),
    part(cut(0.05, f, w + f * 2), COLORS.white, onFront(i, dz, y - h / 2 - f / 2, 0.085)),
    part(cut(0.05, h, f), COLORS.white, onFront(i, dz - w / 2 - f / 2, y, 0.085)),
    part(cut(0.05, h, f), COLORS.white, onFront(i, dz + w / 2 + f / 2, y, 0.085)),
    part(cut(0.03, 0.022, w), COLORS.white, onFront(i, dz, y, 0.075)),
    part(cut(0.03, h, 0.022), COLORS.white, onFront(i, dz, y, 0.075)),
    // A sill for the snow to lie on
    part(cut(0.1, 0.035, w + f * 3.2), COLORS.white, onFront(i, dz, y - h / 2 - f - 0.015, 0.1)),
  ])
  frame.push(part(cut(0.11, 0.035, w + f * 3, 0.03), COLORS.snow, onFront(i, dz, y - h / 2 - f + 0.02, 0.105)))
  // Dark behind the lit panes too: the room is painted on them in light (farmLights.tsx), and its shadows must stay dark
  frame.push(made('smooth', part(cut(0.01, h, w, 0), lit ? '#0b0705' : COLORS.glass, onFront(i, dz, y, 0.068))))
  if (lit) glowing.push({ kind: 0, size: [0.01, h, w], position: onFront(i, dz, y, 0.075) })
  return frame
}

/** A plank door with iron straps, a latch and a worn stone step under snow */
function doorAt(i: number, dz: number, w = 0.85, h = 1.75): Part[] {
  const out: Part[] = []
  const n = 4
  for (let k = 0; k < n; k++) out.push(part(cut(0.045, h, w / n - 0.012, 0.004), shade(COLORS.door, 0.9 + k * 0.05), onFront(i, dz - w / 2 + ((k + 0.5) * w) / n, h / 2, 0.075)))
  for (const y of [0.35, h - 0.35]) out.push(part(cut(0.02, 0.06, w - 0.05, 0.004), COLORS.iron, onFront(i, dz, y, 0.105)))
  out.push(part(cut(0.1, 0.03, 0.05, 0.005), COLORS.iron, onFront(i, dz + w / 2 - 0.1, 1.0, 0.115)))
  for (const s of [-1, 1]) out.push(made('paint', part(cut(0.06, h + 0.06, 0.05, 0.006), COLORS.white, onFront(i, dz + (s * (w + 0.06)) / 2, h / 2 + 0.03, 0.07))))
  out.push(made('paint', part(cut(0.07, 0.06, w + 0.18, 0.006), COLORS.white, onFront(i, dz, h + 0.06, 0.07))))
  out.push(part(cut(0.09, 0.04, w + 0.2, 0.03), COLORS.snow, onFront(i, dz, h + 0.105, 0.075)))
  const [sx, , sz] = onFront(i, dz, 0, 0.45)
  out.push(part(cut(0.55, 0.14, w + 0.4, 0.04), '#3a3b40', [sx, ground(sx - FX, sz - FZ) + 0.02, sz], [0, 0.04, 0.02]))
  out.push(part(cut(0.5, 0.03, w + 0.32, 0.015), COLORS.snow, [sx, ground(sx - FX, sz - FZ) + 0.1, sz]))
  return out
}

/** The stable door: split in two, the top leaf swung open on a dark inside */
function stableDoor(i: number, dz: number): Part[] {
  const [w, h] = [1.0, 1.7]
  const out: Part[] = []
  out.push(part(cut(0.01, h * 0.55, w, 0), '#06080b', onFront(i, dz, h * 0.72, 0.07)))
  for (let k = 0; k < 4; k++) out.push(part(cut(0.045, h * 0.45, w / 4 - 0.012, 0.004), shade(COLORS.door, 0.9 + k * 0.05), onFront(i, dz - w / 2 + ((k + 0.5) * w) / 4, h * 0.225, 0.075)))
  // The top leaf stands open, turned back on its hinge at the right-hand post
  const [hinge, swing] = [dz + w / 2, 1.2]
  for (let k = 0; k < 4; k++) {
    const along = -((k + 0.5) * w) / 4
    out.push(part(cut(0.04, h * 0.55, w / 4 - 0.012), shade(COLORS.door, 0.92 + k * 0.04), onFront(i, hinge + along * Math.cos(swing), h * 0.72, 0.075 - along * Math.sin(swing)), [0, swing, 0]))
  }
  out.push(part(cut(0.07, 0.07, w + 0.2, 0.006), COLORS.ochre, onFront(i, dz, h + 0.07, 0.07)))
  for (const s of [-1, 1]) out.push(part(cut(0.06, h + 0.07, 0.05, 0.006), COLORS.ochre, onFront(i, dz + (s * (w + 0.06)) / 2, h / 2 + 0.035, 0.07)))
  made('paint', out.slice(-3))
  return out
}

/** A course of dark footing stones under each front, snow lying in the gaps */
function footing(i: number, random: () => number): Part[] {
  const out: Part[] = []
  for (let dz = -2.5; dz <= 2.5; dz += 0.34) {
    const w = 0.28 + random() * 0.12
    out.push(part(cut(0.16, 0.14 + random() * 0.08, w), shade('#34363c', 0.8 + random() * 0.5), onFront(i, dz + (random() - 0.5) * 0.05, 0.04, 0.06 + random() * 0.04), [0, (random() - 0.5) * 0.3, (random() - 0.5) * 0.1]))
  }
  return out
}

/** Icicles under the sills and the stable lintel, longest where the lamp's warmth runs off */
function icicles(random: () => number): Part[] {
  const spots: [number, number, number, number][] = [[0, -1.15, 0.92, 0.3], [0, 0, 1.97, 0.22], [1, 0, 2.1, 0.25], [1, -1.5, 0.92, 0.25], [1, 1.5, 0.92, 0.25], [2, 1.4, 0.85, 0.28], [2, -0.55, 1.78, 0.5]]
  return spots.flatMap(([i, dz, y, span]) =>
    Array.from({ length: 5 }, (_, k) => {
      const length = 0.05 + random() * 0.17
      const shape = new THREE.CylinderGeometry(0.003, 0.012 + random() * 0.006, length, 5, 1, true)
      return made('smooth', part(shape, '#d3e8f5', onFront(i, dz + ((k - 2) * span) / 2.4, y - length / 2, 0.11), [0, 0, 0]))
    })
  )
}

/** A pair of boots left by the middle door, one fallen over */
function boots(): Part[] {
  const leather = '#2a211b'
  const boot = (dz: number, fallen: boolean): Part[] => {
    const [x, y] = [HOUSE.front - 0.75, 0]
    const turn: [number, number, number] = fallen ? [0, 0.4, 1.45] : [0, 0.4, 0]
    return [
      part(rod(0.06, 0.34, 7, 0.07), leather, at(x, y + (fallen ? 0.07 : 0.17), HOUSE.zs[1] + dz), turn),
      part(cut(0.26, 0.07, 0.11), '#17120f', at(x - (fallen ? 0.0 : 0.07), y + (fallen ? 0.06 : 0.035), HOUSE.zs[1] + dz + (fallen ? 0.12 : 0)), [0, 0.4, 0]),
    ]
  }
  return [...boot(-0.62, false), ...boot(-0.78, true), part(rod(0.11, 0.05, 7, 0.08), COLORS.snow, at(HOUSE.front - 0.75, 0.0, HOUSE.zs[1] - 0.7))]
}

/** A loft hatch with hay hanging out of it */
function hatch(i: number, dz: number, y: number, random: () => number): Part[] {
  const out = [part(cut(0.01, 0.5, 0.6, 0), '#0a0c0f', onFront(i, dz, y, 0.07)), part(cut(0.07, 0.05, 0.7, 0.006), COLORS.ochre, onFront(i, dz, y + 0.28, 0.08)), part(cut(0.07, 0.05, 0.7, 0.006), COLORS.ochre, onFront(i, dz, y - 0.28, 0.08))]
  for (let k = 0; k < 14; k++) out.push(part(rod(0.009, 0.3 + random() * 0.25, 4, 0.003), shade(COLORS.hay, 0.8 + random() * 0.3), onFront(i, dz + (random() - 0.5) * 0.55, y - 0.36, 0.1 + random() * 0.06), [(random() - 0.5) * 0.4, 0, (random() - 0.5) * 0.3]))
  return out
}

/** Iron bracket, chain and a lantern with its glass: the light itself is drawn apart */
function lantern(glowing: Glowing[]): Part[] {
  const [lx, ly, lz] = SPOTS.lantern
  const [wall, top] = [HOUSE.front - 0.07, 2.42]
  const out = [
    part(rod(0.012, wall - lx + 0.04, 6), COLORS.iron, at((wall + lx) / 2, top, lz), [0, 0, Math.PI / 2]),
    part(rod(0.01, 0.2, 5), COLORS.iron, at(lx, top - 0.1, lz)),
    part(rod(0.07, 0.04, 4, 0.012), COLORS.iron, at(lx, ly + 0.14, lz), [0, Math.PI / 4, 0]),
    part(cut(0.13, 0.025, 0.13, 0.006), COLORS.iron, at(lx, ly - 0.115, lz)),
    part(cut(0.11, 0.012, 0.11, 0.004), COLORS.snow, at(lx, ly + 0.185, lz)),
  ]
  for (const a of [-1, 1]) for (const b of [-1, 1]) out.push(part(rod(0.006, 0.23, 5), COLORS.iron, at(lx + a * 0.055, ly, lz + b * 0.055)))
  glowing.push({ kind: 1, size: [0.075, 0.12, 0.075], position: at(lx, ly - 0.03, lz) })
  return out
}

/** A wooden flue through the turf behind the middle house's ridge */
function chimney(): Part[] {
  const [x, z] = [HOUSE.front + 4.7, HOUSE.zs[1] + 0.3]
  return [
    part(cut(0.5, 1.5, 0.5, 0.02), COLORS.driftwoodDark, at(x, 2.75, z), [0, 0.1, 0]),
    part(cut(0.6, 0.06, 0.6, 0.02), COLORS.iron, at(x, 3.52, z), [0, 0.1, 0]),
    part(cut(0.56, 0.05, 0.56, 0.02), COLORS.snow, at(x, 3.58, z), [0, 0.1, 0]),
  ]
}

/** The three wooden fronts, with their doors, windows and lantern; and what glows in them */
export function houseFronts(): { wood: Part[]; glowing: Glowing[] } {
  const glowing: Glowing[] = []
  const random = seededRandom(91)
  const windows: [number, WindowSpec][] = [
    [0, { dz: -1.15, y: 1.25, w: 0.55, h: 0.6, lit: true }], [0, { dz: 0, y: 2.2, w: 0.4, h: 0.45 }],
    [1, { dz: 0, y: 2.35, w: 0.5, h: 0.5, lit: true }], [1, { dz: -1.5, y: 1.2, w: 0.45, h: 0.5 }], [1, { dz: 1.5, y: 1.2, w: 0.45, h: 0.5 }],
    [2, { dz: 1.4, y: 1.15, w: 0.5, h: 0.55 }],
  ]
  const wood = [
    ...[0, 1, 2].flatMap((i) => [...boards(i), ...trim(i), ...footing(i, random), ...gableIcicles(i, random)]),
    ...windows.flatMap(([i, spec]) => windowAt(i, spec, glowing)),
    ...doorAt(0, 0.55),
    ...doorAt(1, 0),
    ...stableDoor(2, -0.55),
    ...hatch(2, 0.2, 2.35, random),
    ...lantern(glowing),
    ...chimney(),
    ...icicles(random),
    ...boots(),
  ]
  return { wood, glowing }
}
