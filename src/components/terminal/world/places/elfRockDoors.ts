import * as THREE from 'three'
import { rod } from '../../room/geometry'
import { box, BRASS, BRASS_LIGHT, arch, ball, disc, frame, lit, moving, pebble, put, ring, type Piece } from './elfRockGeo'
import type { Door, Placed, Window } from './elfRockLayout'

const IRON = '#1b1a1c'
const STONE = '#2d2b2c'

/** Everything lit by a window, or a flame: what goes in the glowing mesh */
export type Built = { village: Piece[]; glow: Piece[] }

/** What a window's light falls on beside the glass: the colour of lamplit stone */
const LAMPLIT = '#ffa24d'

/** Which window goes dark with each door (they share a household): by the door's place in the plan */
const HOUSEHOLD = [1, 3, 5, 7]

/**
 * A little rounded door in a stone frame, with strap hinges, a brass knob and a worn step. In its top is a pane the
 * size of a lentil, which goes dark with the household's window.
 */
export function doorPieces(d: Placed<Door>, index: number): Built {
  const { w, h, color } = d
  const dark = '#14100e'
  const local: Piece[] = [
    put(arch(w + 0.07, h + 0.04, 0.05, 0.012), STONE, [0, -0.004, 0.002]),
    put(arch(w, h, 0.04, 0.008), color, [0, 0, 0.014]),
    ...[-1, 1].map((s) => put(box(0.004, h * 0.72, 0.006), dark, [s * w * 0.17, h * 0.36, 0.034])),
    ...[0.27, 0.62].map((k) => put(box(w * 0.78, 0.012, 0.007), IRON, [0, h * k, 0.036])),
    put(ball(0.0105, 10, 8), BRASS, [w * 0.3, h * 0.45, 0.047]),
    put(rod(0.016, 0.004, 10), BRASS, [w * 0.3, h * 0.45, 0.039], [Math.PI / 2, 0, 0]),
    put(pebble(w * 0.6, 0.03, 0.1, d.x * 13), '#4a4a4f', [0, 0.004, 0.1]),
    put(ring(w * 0.1, 0.004, 12), BRASS, [0, h * 0.8, 0.043]),
    // A knocker ring on the larger doors, a boot scraper on the small
    ...(w > 0.24 ? [put(ring(0.012, 0.0022, 12), BRASS, [0, h * 0.62, 0.046])] : []),
  ]
  const win = HOUSEHOLD[index % HOUSEHOLD.length]
  const glow = lit([put(disc(w * 0.1, 12), '#ffffff', [0, h * 0.8, 0.0432])], win)
  return { village: frame(local, d.at, d.yaw), glow: frame(glow, d.at, d.yaw) }
}

/**
 * A round window set deep: a surround of dressed stone standing proud of the wall, the reveal inside it lit by the
 * room, then the ring, the cross bars and the open shutters. The pane and the reveal are in the glow mesh.
 */
export function windowPieces(w: Placed<Window>): Built {
  const { r } = w
  const deep = 0.03
  const village: Piece[] = [
    put(ring(r + 0.031, 0.009, 18), '#77726b', [0, 0, deep - 0.008]),
    put(ring(r + 0.004, 0.006, 18), '#46301f', [0, 0, 0.006]),
    put(box(0.0035, r * 1.96, 0.004), '#241810', [0, 0, 0.012]),
    put(box(r * 1.96, 0.0035, 0.004), '#241810', [0, 0, 0.012]),
    put(box(r * 2.7, 0.014, 0.06, 0.005), '#4f4a46', [0, -r - 0.024, 0.03]),
    ...[-1, 1].map((s) => put(box(r * 0.7, r * 1.9, 0.007, 0.002), w.shutter, [s * (r + 0.06), 0, deep], [0, s * 0.7, 0])),
  ]
  // Splayed, as a window in a thick wall is, and turned inside out so that it is its inner side that shows; uv.y runs from the wall's face (0) to the glass (1)
  const reveal = put(new THREE.CylinderGeometry(r + 0.007, r + 0.025, deep, 18, 1, true), LAMPLIT, [0, 0, deep / 2 + 0.003], [Math.PI / 2, 0, 0], [1, -1, 1])
  const glow = lit([put(disc(r * 0.98, 24), '#ffffff', [0, 0, 0.004]), reveal], w.win)
  return { village: frame(village, w.at, w.yaw), glow: frame(glow, w.at, w.yaw) }
}

/** A lantern hung from a bracket: it sways a little, and its flame is in the glow mesh */
export function lanternPieces(at: [number, number, number], yaw: number): Built {
  const swing = (parts: Piece[]) => moving(parts, 4, [0, 0.07, 0.04], [0, 0, 1])
  const local: Piece[] = [
    put(rod(0.0025, 0.07, 5), IRON, [0, 0.035, 0], [0, 0, 0]),
    put(rod(0.0025, 0.06, 5), IRON, [0, 0.07, 0.03], [Math.PI / 2, 0, 0]),
    ...swing([
      put(rod(0.0012, 0.02, 4), IRON, [0, 0.06, 0.04]),
      put(box(0.026, 0.004, 0.026, 0.002), IRON, [0, 0.047, 0.04]),
      put(box(0.026, 0.004, 0.026, 0.002), IRON, [0, 0.012, 0.04]),
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => put(rod(0.0013, 0.036, 4), IRON, [a * 0.011, 0.03, 0.04 + b * 0.011]))),
    ]),
  ]
  const flame = swing([put(ball(0.0095, 8, 6), '#ffcf7a', [0, 0.03, 0.04], [0, 0, 0], [1, 1.35, 1])])
  return { village: frame(local, at, yaw), glow: frame(lit(flame, 0), at, yaw) }
}

/** The thimble bell: a brass cup on a bracket beside the door, which swings when rung */
export function bellPieces(at: [number, number, number], yaw: number): Piece[] {
  const bell: Piece[] = [
    put(rod(0.016, 0.026, 14, 0.007), BRASS, [0, -0.02, 0]),
    put(rod(0.0185, 0.003, 14), BRASS, [0, -0.035, 0]),
    put(ball(0.004, 6, 5), BRASS_LIGHT, [0, -0.039, 0]),
  ]
  const local: Piece[] = [
    put(box(0.07, 0.007, 0.006, 0.002), '#2a2022', [0.025, 0.002, 0]),
    put(rod(0.0018, 0.02, 5), '#2a2022', [0.058, -0.008, 0]),
    ...moving(bell, 2, [0, 0, 0], [0, 0, 1]),
  ]
  return frame(local, at, yaw)
}

/** Lantern posts no taller than a hand, marking the way in: iron post, a little cage, a flame */
export function postPieces([x, z]: [number, number]): Built {
  const village: Piece[] = [
    put(rod(0.0045, 0.17, 6, 0.003), IRON, [x, 0.085, z]),
    put(rod(0.011, 0.012, 8, 0.007), IRON, [x, 0.003, z]),
    put(box(0.034, 0.005, 0.034, 0.002), IRON, [x, 0.172, z]),
    put(box(0.034, 0.004, 0.034, 0.002), IRON, [x, 0.2, z], [0, 0.4, 0]),
    put(rod(0.001, 0.025, 4), IRON, [x, 0.213, z]),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => put(rod(0.0012, 0.03, 4), IRON, [x + a * 0.014, 0.186, z + b * 0.014]))),
  ]
  return { village, glow: lit([put(ball(0.0105, 8, 6), '#ffcf7a', [x, 0.186, z], [0, 0, 0], [1, 1.3, 1])], 0) }
}
