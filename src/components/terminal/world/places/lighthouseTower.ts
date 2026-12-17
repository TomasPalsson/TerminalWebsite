import * as THREE from 'three'
import { box, lathe, rod, type Part } from '../../room/geometry'
import { put } from './lighthouseGeometry'
import { FLOOR, LAMP_Y, PLINTH, RAIL_R, SHAFT_TOP, TOP, shaftRadius } from './lighthouseLayout'

const ORANGE = '#e2701c'
const WHITE = '#dcd9cf'
const IRON = '#25282d'
const FACE = Math.PI / 8
const TAU = Math.PI * 2

/** One painted band of the tapering octagon, with a worn lip at each end */
function band(y0: number, y1: number, color: string): Part {
  const rows = Math.max(2, Math.round((y1 - y0) / 0.35))
  const profile: [number, number][] = [[shaftRadius(y0) - 0.03, y0], [shaftRadius(y0) + 0.022, y0 + 0.035]]
  for (let i = 1; i < rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows
    profile.push([shaftRadius(y) + 0.012 + 0.004 * Math.sin(i * 2.3), y])
  }
  profile.push([shaftRadius(y1) + 0.022, y1 - 0.035], [shaftRadius(y1) - 0.03, y1])
  return put(lathe(profile, 8), color, [0, 0, 0], [0, FACE, 0])
}

/** A narrow window in one face of the shaft, `k` eighths round from the door */
function slit(k: number, y: number): Part[] {
  const a = (k * Math.PI) / 4
  const r = shaftRadius(y) * Math.cos(FACE)
  const at = (d: number, up = 0): [number, number, number] => [Math.sin(a) * (r + d), y + up, Math.cos(a) * (r + d)]
  return [
    put(box(0.34, 0.12, 0.2, 0.001), WHITE, at(0.0, 0.46), [0, a, 0]),
    put(box(0.2, 0.8, 0.16, 0.001), '#0b0d12', at(0.0), [0, a, 0]),
    put(box(0.42, 0.07, 0.3, 0.001), WHITE, at(0.03, -0.43), [0, a, 0]),
  ]
}

function shaft(): Part[] {
  const stone = lathe([[2.34, 0], [2.36, 0.12], [2.3, PLINTH - 0.1], [2.18, PLINTH], [1.9, PLINTH]], 32)
  return [
    put(stone, '#858995', [0, 0, 0]),
    band(PLINTH, 2.5, WHITE),
    band(2.5, 6, ORANGE),
    band(6, 7.7, WHITE),
    band(7.7, 10.4, ORANGE),
    band(10.4, SHAFT_TOP, WHITE),
    ...[[1, 4.2], [3, 5.1], [5, 8.9], [7, 9.8], [2, 11.4], [6, 3.4]].flatMap(([k, y]) => slit(k, y)),
  ]
}

/** The concrete gallery on its brackets, the railing and its icicles */
function gallery(): Part[] {
  const slab = lathe([[1.42, SHAFT_TOP - 0.45], [1.55, SHAFT_TOP - 0.32], [1.78, SHAFT_TOP - 0.2], [2.05, SHAFT_TOP - 0.1], [2.24, SHAFT_TOP + 0.02], [2.26, SHAFT_TOP + 0.26], [2.2, FLOOR], [1.1, FLOOR]], 40)
  const parts: Part[] = [put(slab, WHITE, [0, 0, 0])]
  // Small corbels under the lip, one to every second rail post
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU
    parts.push(put(box(0.1, 0.22, 0.3, 0.001), '#cfccc2', [Math.sin(a) * 2.0, SHAFT_TOP - 0.1, Math.cos(a) * 2.0], [0, a, 0]))
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU
    parts.push(put(new THREE.CylinderGeometry(0.022, 0.022, 1.06, 6, 1, true), IRON, [Math.sin(a) * RAIL_R, FLOOR + 0.53, Math.cos(a) * RAIL_R]))
    if (i % 3 === 1) parts.push(put(new THREE.CylinderGeometry(0.03, 0, 0.18 + (i % 4) * 0.1, 6), '#cfe9f6', [Math.sin(a + 0.05) * (RAIL_R + 0.14), FLOOR - 0.1, Math.cos(a + 0.05) * (RAIL_R + 0.14)]))
  }
  const ring = (y: number, r: number) => put(new THREE.TorusGeometry(RAIL_R, r, 6, 56).rotateX(Math.PI / 2), IRON, [0, y, 0])
  return [...parts, ring(FLOOR + 1.07, 0.036), ring(FLOOR + 0.56, 0.02), ring(FLOOR + 0.08, 0.02)]
}

const LANTERN_R = 1.12
const ROOM_TOP = 14.9

/** Sill, mullions, roof, ball and rod of the lantern room: the frame the glass sits in */
function lantern(): Part[] {
  const sill = lathe([[LANTERN_R + 0.08, FLOOR], [LANTERN_R + 0.08, FLOOR + 0.5], [LANTERN_R + 0.14, FLOOR + 0.56], [LANTERN_R - 0.2, FLOOR + 0.6]], 8)
  const parts: Part[] = [put(sill, WHITE, [0, 0, 0], [0, FACE, 0])]
  for (let k = 0; k < 8; k++) {
    const a = FACE + (k * Math.PI) / 4
    parts.push(put(rod(0.03, ROOM_TOP - FLOOR - 0.6, 8), IRON, [Math.sin(a) * LANTERN_R, (FLOOR + 0.6 + ROOM_TOP) / 2, Math.cos(a) * LANTERN_R]))
  }
  const eave = lathe([[LANTERN_R + 0.3, ROOM_TOP - 0.06], [LANTERN_R + 0.32, ROOM_TOP + 0.08], [LANTERN_R + 0.1, ROOM_TOP + 0.2], [0, ROOM_TOP + 0.2]], 24)
  const dome = lathe([[LANTERN_R + 0.15, ROOM_TOP + 0.18], [1.08, ROOM_TOP + 0.5], [0.8, ROOM_TOP + 0.85], [0.46, ROOM_TOP + 1.12], [0.2, ROOM_TOP + 1.26], [0.18, ROOM_TOP + 1.34]], 24)
  return [
    ...parts,
    put(eave, WHITE, [0, 0, 0]),
    put(dome, '#7a2a1d', [0, 0, 0]),
    put(new THREE.SphereGeometry(0.19, 16, 12), '#6b2418', [0, ROOM_TOP + 1.42, 0]),
    put(rod(0.016, TOP - ROOM_TOP - 1.5, 6, 0.008), IRON, [0, (TOP + ROOM_TOP + 1.5) / 2, 0]),
    put(box(0.5, 0.05, 0.02, 0.001), IRON, [0.1, TOP - 0.35, 0], [0, 0.4, 0]),
  ]
}

export const towerParts = (): Part[] => [...shaft(), ...gallery(), ...lantern()]

/** The eight panes of the lantern room, one open-ended prism */
export const glassGeometry = () =>
  new THREE.CylinderGeometry(LANTERN_R, LANTERN_R, ROOM_TOP - FLOOR - 0.6, 8, 1, true).rotateY(FACE).translate(0, (FLOOR + 0.6 + ROOM_TOP) / 2, 0)

const CREAM = ['#fff3cf', '#ffd790']

/** A Fresnel lens: bright rings stepping out from a bull's eye, facing +x, built as a lathe about x */
function bullseye(sign: number): Part {
  const profile: [number, number][] = [[0, 0]]
  for (let i = 1; i <= 5; i++) profile.push([i * 0.09, 0.004 * i], [i * 0.09 + 0.05, 0.035])
  const g = lathe([...profile, [0.48, 0.02], [0.5, 0]], 28).rotateZ(-Math.PI / 2)
  return put(g, CREAM[0], [sign * 0.42, LAMP_Y, 0], [0, sign > 0 ? 0 : Math.PI, 0])
}

/** Lamp, two lenses and their brass cage: what turns */
export function lensParts(): Part[] {
  const brass = '#4a3416'
  const ring = (y: number) => put(new THREE.TorusGeometry(0.5, 0.025, 6, 32).rotateX(Math.PI / 2), brass, [0, y, 0])
  return [
    put(new THREE.SphereGeometry(0.11, 16, 12), '#ffffff', [0, LAMP_Y, 0]),
    put(rod(0.05, 0.9, 8), '#ffeeb8', [0, LAMP_Y, 0]),
    bullseye(1),
    bullseye(-1),
    ring(LAMP_Y - 0.5),
    ring(LAMP_Y + 0.5),
    put(rod(0.02, 1.0, 6), brass, [0, LAMP_Y, 0.5]),
    put(rod(0.02, 1.0, 6), brass, [0, LAMP_Y, -0.5]),
    put(new THREE.CylinderGeometry(0.55, 0.62, 0.12, 24), brass, [0, LAMP_Y - 0.56, 0]),
  ]
}
