import * as THREE from 'three'
import { box, lathe, rod, tube, type Part } from '../../room/geometry'
import { made } from './farmSurface'
import { put } from './lighthouseGeometry'
import { FLOOR, PLINTH, RAIL_R, SHAFT_TOP, TOP, shaftRadius } from './lighthouseLayout'
import { glowing, kind } from './stoneSurface'

const ORANGE = '#e2701c'
const WHITE = '#dcd9cf'
const IRON = '#25282d'
const GLASS = '#0a0e16'
const FACE = Math.PI / 8
const TAU = Math.PI * 2
/** How far the shaft's flat faces lean in, for what is fixed to them */
const BATTER = Math.atan(0.052 * Math.cos(FACE))

/** One painted band of the tapering octagon, with a worn lip at each end */
function band(y0: number, y1: number, color: string): Part {
  const rows = Math.max(2, Math.round((y1 - y0) / 0.35))
  const profile: [number, number][] = [[shaftRadius(y0) - 0.03, y0], [shaftRadius(y0) + 0.022, y0 + 0.035]]
  for (let i = 1; i < rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows
    profile.push([shaftRadius(y) + 0.012 + 0.004 * Math.sin(i * 2.3), y])
  }
  profile.push([shaftRadius(y1) + 0.022, y1 - 0.035], [shaftRadius(y1) - 0.03, y1])
  return kind('plaster', put(lathe(profile, 8), color, [0, 0, 0], [0, FACE, 0]))
}

/**
 * A narrow window in one face of the shaft, `k` eighths round from the door: the glass lies in the wall and a
 * rendered surround stands a hand proud of it, so the pane is seen down a reveal. One of them has a lamp on the stair.
 */
function slit(k: number, y: number, lit = false): Part[] {
  const a = (k * Math.PI) / 4
  const at = (out: number, up = 0, across = 0): [number, number, number] => {
    const r = shaftRadius(y + up) * Math.cos(FACE) + out
    return [Math.sin(a) * r + Math.cos(a) * across, y + up, Math.cos(a) * r - Math.sin(a) * across]
  }
  const lean: [number, number, number] = [-BATTER, a, 0]
  const pane = put(box(0.26, 0.82, 0.02, 0.001), lit ? '#d98a3a' : GLASS, at(0.012), lean)
  return [
    lit ? glowing(3.2, made('smooth', pane)) : made('smooth', pane),
    ...kind('plaster', [
      put(box(0.46, 0.11, 0.16, 0.001), WHITE, at(0.05, 0.46), lean),
      put(box(0.5, 0.07, 0.22, 0.001), WHITE, at(0.07, -0.445), lean),
      ...[-1, 1].map((s) => put(box(0.08, 0.82, 0.13, 0.001), WHITE, at(0.045, 0, s * 0.17), lean)),
    ]),
    ...kind('iron', [put(box(0.26, 0.022, 0.025, 0.001), IRON, at(0.03, 0.12), lean), put(box(0.02, 0.82, 0.025, 0.001), IRON, at(0.03), lean)]),
  ]
}

function shaft(): Part[] {
  const stone = lathe([[2.34, 0], [2.36, 0.12], [2.3, PLINTH - 0.1], [2.18, PLINTH], [1.9, PLINTH]], 32)
  const slits: [number, number][] = [[1, 4.2], [3, 5.1], [5, 8.9], [7, 9.8], [2, 11.4], [6, 3.4]]
  return [
    made('plain', put(stone, '#858995', [0, 0, 0])),
    band(PLINTH, 2.5, WHITE),
    band(2.5, 6, ORANGE),
    band(6, 7.7, WHITE),
    band(7.7, 10.4, ORANGE),
    band(10.4, SHAFT_TOP, WHITE),
    ...slits.flatMap(([k, y], i) => slit(k, y, i === 3)),
  ]
}

/** The concrete gallery on its brackets, the iron railing with a knob on every post, and its icicles */
function gallery(): Part[] {
  const slab = lathe([[1.42, SHAFT_TOP - 0.45], [1.55, SHAFT_TOP - 0.32], [1.78, SHAFT_TOP - 0.2], [2.05, SHAFT_TOP - 0.1], [2.24, SHAFT_TOP + 0.02], [2.26, SHAFT_TOP + 0.26], [2.2, FLOOR], [1.1, FLOOR]], 40)
  const plaster: Part[] = [put(slab, WHITE, [0, 0, 0])]
  const iron: Part[] = []
  const ice: Part[] = []
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU
    const [sin, cos] = [Math.sin(a), Math.cos(a)]
    // Small corbels under the lip, one to every rail post
    plaster.push(put(box(0.1, 0.22, 0.3, 0.001), '#cfccc2', [sin * 2.0, SHAFT_TOP - 0.1, cos * 2.0], [0, a, 0]))
    iron.push(put(new THREE.CylinderGeometry(0.022, 0.026, 1.06, 6, 1, true), IRON, [sin * RAIL_R, FLOOR + 0.53, cos * RAIL_R]))
    iron.push(put(new THREE.SphereGeometry(0.04, 5, 3), IRON, [sin * RAIL_R, FLOOR + 1.12, cos * RAIL_R]))
    if (i % 3 === 1) ice.push(put(new THREE.CylinderGeometry(0.03, 0, 0.18 + (i % 4) * 0.1, 6), '#cfe9f6', [Math.sin(a + 0.05) * (RAIL_R + 0.14), FLOOR - 0.1, Math.cos(a + 0.05) * (RAIL_R + 0.14)]))
  }
  const ring = (y: number, r: number) => put(new THREE.TorusGeometry(RAIL_R, r, 6, 56).rotateX(Math.PI / 2), IRON, [0, y, 0])
  iron.push(ring(FLOOR + 1.07, 0.034), ring(FLOOR + 0.56, 0.018), ring(FLOOR + 0.1, 0.018))
  return [...kind('plaster', plaster), ...kind('iron', iron), ...made('smooth', ice)]
}

const LANTERN_R = 1.12
const ROOM_TOP = 14.9
const SILL_TOP = FLOOR + 0.6
const DOME: [number, number][] = [[LANTERN_R + 0.15, ROOM_TOP + 0.18], [1.08, ROOM_TOP + 0.5], [0.8, ROOM_TOP + 0.85], [0.46, ROOM_TOP + 1.12], [0.2, ROOM_TOP + 1.26]]

/**
 * The iron the glass sits in: a flat standard at each corner of the octagon, a frame round the foot and the head
 * of the panes, and two bars across every face, so that each side is three panes high.
 */
function glazing(): Part[] {
  const height = ROOM_TOP - SILL_TOP
  const [wide, out] = [2 * LANTERN_R * Math.sin(FACE), LANTERN_R * Math.cos(FACE)]
  const parts: Part[] = []
  for (let k = 0; k < 8; k++) {
    const corner = FACE + (k * Math.PI) / 4
    parts.push(put(box(0.055, height, 0.07, 0.001), IRON, [Math.sin(corner) * LANTERN_R, (SILL_TOP + ROOM_TOP) / 2, Math.cos(corner) * LANTERN_R], [0, corner, 0]))
    const a = (k * Math.PI) / 4
    const bar = (y: number, tall: number, deep: number) => put(box(wide, tall, deep, 0.001), IRON, [Math.sin(a) * out, y, Math.cos(a) * out], [0, a, 0])
    parts.push(bar(SILL_TOP + 0.03, 0.06, 0.07), bar(ROOM_TOP - 0.03, 0.06, 0.07), bar(SILL_TOP + height / 3, 0.028, 0.04), bar(SILL_TOP + (height * 2) / 3, 0.028, 0.04))
  }
  return kind('iron', parts)
}

/** Sill, roof with its ribs, ball, rod and vane of the lantern room */
function lantern(): Part[] {
  const sill = lathe([[LANTERN_R + 0.08, FLOOR], [LANTERN_R + 0.08, FLOOR + 0.5], [LANTERN_R + 0.14, FLOOR + 0.56], [LANTERN_R - 0.2, SILL_TOP]], 8)
  const eave = lathe([[LANTERN_R + 0.3, ROOM_TOP - 0.06], [LANTERN_R + 0.32, ROOM_TOP + 0.08], [LANTERN_R + 0.1, ROOM_TOP + 0.2], [0, ROOM_TOP + 0.2]], 24)
  const roof: Part[] = [
    put(lathe([...DOME, [0.18, ROOM_TOP + 1.34]], 24), '#7a2a1d', [0, 0, 0]),
    put(new THREE.SphereGeometry(0.19, 16, 12), '#6b2418', [0, ROOM_TOP + 1.42, 0]),
    put(rod(0.016, TOP - ROOM_TOP - 1.5, 6, 0.008), IRON, [0, (TOP + ROOM_TOP + 1.5) / 2, 0]),
    put(box(0.5, 0.05, 0.02, 0.001), IRON, [0.1, TOP - 0.35, 0], [0, 0.4, 0]),
  ]
  // A rib over every corner of the roof, where its sheets are lapped
  for (let k = 0; k < 8; k++) {
    const a = FACE + (k * Math.PI) / 4
    roof.push(put(tube(DOME.map(([r, y]) => [Math.sin(a) * (r + 0.012), y + 0.012, Math.cos(a) * (r + 0.012)]), 0.028, 4, 10), '#5e2016', [0, 0, 0]))
  }
  return [...kind('plaster', [put(sill, WHITE, [0, 0, 0], [0, FACE, 0]), put(eave, WHITE, [0, 0, 0])]), ...glazing(), ...kind('iron', roof)]
}

export const towerParts = (): Part[] => [...shaft(), ...gallery(), ...lantern()]

/** The eight panes of the lantern room, one open-ended prism */
export const glassGeometry = () =>
  new THREE.CylinderGeometry(LANTERN_R, LANTERN_R, ROOM_TOP - SILL_TOP, 8, 1, true).rotateY(FACE).translate(0, (SILL_TOP + ROOM_TOP) / 2, 0)
