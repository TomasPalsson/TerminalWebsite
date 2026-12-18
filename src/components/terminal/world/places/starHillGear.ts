import * as THREE from 'three'
import { box, lathe, rod, tube, type Part } from '../../room/geometry'
import { sleek } from './dressLook'
import { cord, fine, metred } from './fineLook'
import { SNOW, between, stone, type V3 } from './starHillGeo'
import { PIVOT_H } from './starHillScope'
import { kind } from './stoneSurface'

const WOOD = '#5a4636'
const DARK_WOOD = '#43342a'
const BRASS = '#9d7a38'
const IRON = '#1b1d21'

/** Three splayed legs of ash, a brass head and the ball the tube turns on; iron shoes, bands and stays, and a little snow blown against the feet */
export function tripodParts(x: number, y: number, z: number): Part[] {
  const apex: V3 = [x, y + PIVOT_H - 0.16, z]
  const parts: Part[] = fine('brass', [
    { shape: lathe([[0, 0], [0.11, 0], [0.115, 0.03], [0.08, 0.05], [0.045, 0.1], [0.035, 0.16], [0.0, 0.16]], 32), color: BRASS, at: [x, apex[1] - 0.07, z] },
    { shape: new THREE.SphereGeometry(0.075, 28, 18), color: BRASS, at: [x, y + PIVOT_H, z] },
  ])
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4
    const out = (r: number, up: number, turn = 0): V3 => [x + Math.cos(a + turn) * r, up, z + Math.sin(a + turn) * r]
    const foot = out(0.78, y + 0.1)
    const top = out(0.07, apex[1])
    const along = (t: number): V3 => [foot[0] + (top[0] - foot[0]) * t, foot[1] + (top[1] - foot[1]) * t, foot[2] + (top[2] - foot[2]) * t]
    parts.push(between(foot, top, { r: 0.02, top: 0.032, color: WOOD }))
    parts.push(...kind('iron', [
      { shape: rod(0.027, 0.1, 12, 0.012), color: IRON, at: [foot[0], y + 0.05, foot[2]] },
      // Bands shrunk on where a leg would split, and the one the stay is pinned to
      between(along(0.02), along(0.06), { r: 0.0235, top: 0.0245, color: IRON }),
      between(along(0.36), along(0.39), { r: 0.0275, top: 0.028, color: IRON }),
      between(along(0.93), along(0.985), { r: 0.034, top: 0.0345, color: IRON }),
      between(out(0.44, y + 0.55), out(0.44, y + 0.55, (Math.PI * 2) / 3), { r: 0.006, color: IRON, sides: 6 }),
    ]))
    parts.push(fine('brass', { shape: new THREE.SphereGeometry(0.014, 10, 8), color: BRASS, at: out(0.475, y + 0.55) }))
    parts.push({ shape: stone(0.1, 0.03, 0.1, 1), color: SNOW, at: out(0.83, y + 0.012) })
  }
  return parts
}

/** A slatted bench against the wall with a backrest, snow along the top of it */
export function benchParts(): Part[] {
  const parts: Part[] = []
  for (let i = 0; i < 3; i++) parts.push({ shape: box(1.7, 0.045, 0.14, 0.004), color: i % 2 ? WOOD : DARK_WOOD, at: [0, 0.45, -0.15 + i * 0.15] })
  for (let i = 0; i < 3; i++) parts.push({ shape: box(1.7, 0.1, 0.03, 0.004), color: i % 2 ? DARK_WOOD : WOOD, at: [0, 0.78 + i * 0.13, -0.3 - i * 0.04], turn: [-0.2, 0, 0] })
  for (const side of [-0.78, 0.78]) {
    parts.push({ shape: box(0.07, 0.45, 0.07, 0.004), color: DARK_WOOD, at: [side, 0.225, 0.14] })
    parts.push({ shape: box(0.07, 0.95, 0.07, 0.004), color: DARK_WOOD, at: [side, 0.475, -0.24], turn: [-0.2, 0, 0] })
    parts.push({ shape: box(0.07, 0.06, 0.5, 0.004), color: WOOD, at: [side, 0.62, -0.02] })
  }
  parts.push({ shape: stone(1.66, 0.04, 0.05, 2), color: SNOW, at: [0, 1.06, -0.43], turn: [-0.2, 0, 0] })
  return parts
}

/** Wool blankets: one folded on the seat, one thrown over the back with an end hanging */
export function blanketParts(): Part[] {
  const stripe = (x: number, y: number, z: number, w: number, color: string): Part => ({ shape: box(w, 0.012, 0.4, 0.004), color, at: [x, y, z] })
  const rug = '#7d2c2c'
  return kind('cloth', [
    { shape: box(0.85, 0.075, 0.42, 0.035), color: rug, at: [-0.45, 0.51, 0.02], turn: [0, 0.06, 0] },
    { shape: box(0.82, 0.05, 0.4, 0.03), color: '#8b3333', at: [-0.46, 0.575, 0.03], turn: [0, -0.04, 0] },
    stripe(-0.1, 0.619, 0.03, 0.03, '#d9cba6'),
    stripe(-0.17, 0.619, 0.03, 0.015, '#d9cba6'),
    stripe(-0.8, 0.6, 0.03, 0.03, '#d9cba6'),
    // Blue one over the back, falling down behind the slats in two uneven folds, like cloth and not a board
    { shape: stone(0.95, 0.09, 0.36, 61, true), color: '#4a6a94', at: [0.5, 1.025, -0.42], turn: [-0.3, 0.05, 0.02] },
    { shape: stone(0.58, 0.3, 0.07, 62, true), color: '#55769f', at: [0.7, 0.87, -0.52], turn: [-0.15, 0.05, 0.03] },
    { shape: stone(0.4, 0.22, 0.07, 63, true), color: '#4d6d98', at: [0.28, 0.9, -0.52], turn: [-0.2, 0.05, -0.02] },
  ])
}

/** A tree stump for a table: rings on its top, snow melting off one side */
export function stumpParts(): Part[] {
  const rings = [0.34, 0.27, 0.2, 0.13, 0.06].map((r, i): Part => ({ shape: rod(r, 0.004, 28), color: i % 2 ? '#8a6a46' : '#7a5c3c', at: [0, 0.502 + i * 0.0008, 0] }))
  const roots = [0.3, 2.2, 4.1, 5.3].map((a, i): Part => ({ shape: stone(0.3, 0.09, 0.12, 20 + i), color: '#4d3b2b', at: [Math.cos(a) * 0.36, 0.04, Math.sin(a) * 0.36], turn: [0, -a, 0] }))
  return [
    // Bark up the side, four copies of its picture round it
    fine('twig', { shape: metred(lathe([[0.43, 0], [0.4, 0.1], [0.33, 0.3], [0.35, 0.5]], 28), 4, 1), color: '#5b4733' }),
    { shape: rod(0.35, 0.004, 28), color: '#6f5437', at: [0, 0.498, 0] },
    { shape: lathe([[0.352, 0.46], [0.36, 0.5], [0.348, 0.5]], 28), color: '#3d2f22' },
    ...roots,
    ...rings,
    { shape: stone(0.2, 0.04, 0.22, 9), color: SNOW, at: [-0.22, 0.52, 0.1], turn: [0, 0.4, 0.05] },
  ]
}

/** A flask with a steel cup for a lid, a dent in one side, and two enamel mugs; all sat on the stump's top */
export function suppliesParts(): Part[] {
  const flask = lathe([[0, 0], [0.04, 0], [0.046, 0.02], [0.046, 0.23], [0.04, 0.26], [0.04, 0.275]], 28)
  const cup = lathe([[0, 0.275], [0.042, 0.275], [0.046, 0.285], [0.046, 0.34], [0.04, 0.345], [0.0, 0.345]], 28)
  const mug = lathe([[0, 0], [0.036, 0], [0.04, 0.01], [0.04, 0.095], [0.0375, 0.098], [0.0375, 0.01]], 24)
  const handle = tube([[0.04, 0.075, 0], [0.07, 0.07, 0], [0.072, 0.03, 0], [0.04, 0.025, 0]], 0.006, 6, 12)
  const spots: [number, number][] = [[0.16, 0.12], [0.07, 0.2]]
  return [
    ...fine('enamel', [
      { shape: flask, color: '#2f5a4a', at: [-0.12, 0.504, -0.04] },
      { shape: tube([[0.046, 0.2, 0], [0.085, 0.19, 0], [0.085, 0.09, 0], [0.046, 0.08, 0]], 0.008, 6, 12), color: '#202f29', at: [-0.12, 0.504, -0.04] },
    ]),
    fine('steel', { shape: cup, color: '#b9bec2', at: [-0.12, 0.504, -0.04] }),
    ...spots.flatMap(([x, z], i): Part[] => [
      ...fine('enamel', [
        { shape: mug.clone(), color: i ? '#e7e1cf' : '#d8dfe6', at: [x, 0.504, z] },
        { shape: handle.clone(), color: i ? '#e7e1cf' : '#d8dfe6', at: [x, 0.504, z], turn: [0, i * 2.4, 0] },
      ]),
      sleek({ shape: rod(0.0385, 0.006, 20), color: '#22252a', at: [x, 0.504 + 0.09, z] }),
    ]),
  ]
}

/** A hurricane lantern, brass-black with a glass chimney (which is only a light and a frame) */
export function lanternParts(x: number, y: number, z: number, size = 1): Part[] {
  const s = size
  const post = (a: number, b: number): Part => ({ shape: rod(0.005 * s, 0.2 * s, 6), color: '#16181b', at: [x + a * 0.05 * s, y + 0.11 * s, z + b * 0.05 * s] })
  return kind('iron', [
    { shape: lathe([[0, 0], [0.065 * s, 0], [0.07 * s, 0.02 * s], [0.04 * s, 0.035 * s], [0, 0.035 * s]], 20), color: '#16181b', at: [x, y, z] },
    post(1, 1), post(-1, 1), post(1, -1), post(-1, -1),
    { shape: lathe([[0.045 * s, 0], [0.058 * s, 0.01 * s], [0.02 * s, 0.07 * s], [0.01 * s, 0.1 * s], [0, 0.1 * s]], 20), color: '#16181b', at: [x, y + 0.22 * s, z] },
    { shape: tube([[x - 0.03 * s, y + 0.3 * s, z], [x, y + 0.36 * s, z], [x + 0.03 * s, y + 0.3 * s, z]], 0.004 * s, 6, 10), color: '#16181b' },
    sleek({ shape: rod(0.014 * s, 0.05 * s, 10), color: '#d8cfb4', at: [x, y + 0.06 * s, z] }),
  ])
}

/** A two-legged easel for the star chart, its board tipped back and a ledge to rest the corner of the card on */
export function easelParts(): Part[] {
  const lean = -0.32
  return [
    { shape: box(0.82, 0.66, 0.03, 0.004), color: DARK_WOOD, at: [0, 1.08, -0.03], turn: [lean, 0, 0] },
    { shape: box(0.9, 0.035, 0.1, 0.004), color: WOOD, at: [0, 0.74, 0.04] },
    { shape: stone(0.8, 0.02, 0.07, 4), color: SNOW, at: [0, 0.765, 0.04] },
    between([-0.3, 1.2, -0.2], [-0.46, 0, 0.18], { r: 0.022, top: 0.028, color: WOOD }),
    between([0.3, 1.2, -0.2], [0.46, 0, 0.18], { r: 0.022, top: 0.028, color: WOOD }),
    between([0, 1.25, -0.22], [0, 0, -0.62], { r: 0.02, top: 0.026, color: WOOD }),
    { shape: stone(0.84, 0.03, 0.03, 5), color: SNOW, at: [0, 1.405, -0.105], turn: [lean, 0, 0] },
  ]
}

/** Small signs of someone having been here: a notebook and pencil on the seat, a scarf over the arm, boots by the bench */
export function storyParts(): Part[] {
  const boot = (x: number, z: number, turn: number): Part[] => [
    sleek({ shape: stone(0.11, 0.1, 0.28, 11 + z), color: '#2a1d16', at: [x, 0.05, z], turn: [0, turn, 0] }),
    sleek({ shape: rod(0.05, 0.16, 12, 0.045), color: '#2a1d16', at: [x - Math.sin(turn) * -0.07, 0.17, z - Math.cos(turn) * 0.07], turn: [0, 0, 0] }),
    { shape: stone(0.09, 0.03, 0.17, 3 + z), color: SNOW, at: [x, 0.115, z + 0.02], turn: [0, turn, 0] },
  ]
  return [
    ...sleek([
      { shape: box(0.17, 0.016, 0.23, 0.004), color: '#27465a', at: [0.3, 0.482, 0.02], turn: [0, 0.3, 0] },
      { shape: box(0.15, 0.006, 0.21, 0.002), color: '#e6dec6', at: [0.3, 0.493, 0.02], turn: [0, 0.3, 0] },
    ]),
    { shape: rod(0.0045, 0.17, 6), color: '#c9a24a', at: [0.4, 0.5, 0.04], turn: [0, 0.4, Math.PI / 2] },
    ...fine('knit', [
      { shape: cord([[0.78, 0.66, 0.1], [0.84, 0.5, 0.13], [0.85, 0.28, 0.1], [0.83, 0.14, 0.12]], 0.028, { segments: 16 }), color: '#b8452f' },
      { shape: cord([[0.8, 0.5, 0.14], [0.82, 0.3, 0.14], [0.81, 0.17, 0.15]], 0.029, { segments: 10 }), color: '#b8452f' },
    ]),
    ...boot(-1.05, 0.55, 0.3),
    ...boot(-0.9, 0.62, -0.1),
  ]
}

/** A shepherd's hook on a pole with a lantern hung from it, tall enough to be seen from far down the hill */
export function hookLampParts(x: number, y: number, z: number): { parts: Part[]; flame: V3 } {
  const iron = '#1b1d21'
  const parts: Part[] = [
    ...kind('iron', [
      { shape: rod(0.07, 0.07, 14, 0.05), color: iron, at: [x, y + 0.035, z] },
      { shape: rod(0.022, 2.3, 10, 0.016), color: iron, at: [x, y + 1.15, z] },
      { shape: tube([[x, y + 2.3, z], [x, y + 2.4, z], [x + 0.13, y + 2.44, z], [x + 0.26, y + 2.38, z], [x + 0.27, y + 2.32, z]], 0.011, 6, 20), color: iron },
    ]),
    { shape: stone(0.22, 0.06, 0.22, 77), color: SNOW, at: [x, y + 0.08, z] },
    ...lanternParts(x + 0.27, y + 1.94, z, 1.05),
  ]
  return { parts, flame: [x + 0.27, y + 2.0, z] }
}
