import type { Part } from '../../room/geometry'
import type { Solid } from '../colliders'
import * as THREE from 'three'
import { drapeGeometry, placed, sawnLog, snowGeometry, stoneGeometry, type V3 } from './campfireForms'
import { scannedProp, stony } from './dressLook'
import { LOG_LENGTH, LOG_RADIUS, seatAt } from './campfireMath'
import { hatchetOn, kettleParts, mugParts, stackParts, stickParts, stumpParts, tripodParts, ukuleleParts } from './campfireProps'

const SNOW = '#dfe9f5'
const WOOL = ['#f6e6c4', '#ebd6aa', '#faefd6']
const BARK = ['#3d2e22', '#36291d', '#423224']
const ENDS = ['#b3936a', '#a5855c', '#bd9d74']

/** A spot round the fire: `a` is the angle from due south, `r` how far out */
export const spot = (a: number, r: number): V3 => [Math.sin(a) * r, 0, Math.cos(a) * r]

/** One sitting log wearing a sheepskin, with snow banked against its back and heaped on its ends */
function seatParts(i: number): Part[] {
  const { x, z, turn } = seatAt(i)
  const y = LOG_RADIUS * 0.84
  const local: Part[] = [
    ...placed(sawnLog(LOG_LENGTH, LOG_RADIUS, i * 7 + 1.3, { sides: 20, steps: 7 }, BARK[i], ENDS[i]), [0, y, 0]),
    { shape: drapeGeometry(0.95, LOG_RADIUS, 1.4, i * 3 + 2), color: WOOL[i], at: [(i - 1) * 0.1, y, 0] },
    { shape: snowGeometry(0.16, 0.14, 0.09, i + 9), color: SNOW, at: [LOG_LENGTH * 0.42, y + 0.15, 0.02] },
    { shape: snowGeometry(0.2, 0.16, 0.07, i + 1), color: SNOW, at: [-LOG_LENGTH * 0.42, y + 0.18, -0.03] },
    { shape: snowGeometry(0.26, 0.2, 0.09, i + 6), color: SNOW, at: [LOG_LENGTH * 0.58, 0, -0.1] },
  ]
  return placed(local, [x, 0, z], [0, turn, 0])
}

/** Where the ukulele stands: leaning on the log of seat 2, a little along it, out on the far side */
export function ukuleleBase(): { x: number; z: number; turn: number } {
  const { x, z, turn } = seatAt(2)
  const out = LOG_RADIUS + 0.5
  return { x: x + Math.sin(turn) * out - Math.cos(turn) * 0.5, z: z + Math.cos(turn) * out + Math.sin(turn) * 0.5, turn }
}

/** The ukulele leans on that log, face out, its neck resting on the bark */
function leaningUkulele(): Part[] {
  const { x, z, turn } = ukuleleBase()
  return placed(placed(ukuleleParts(), [0, 0, 0], [-0.5, 0, 0]), [x, 0.02, z], [0, turn, 0])
}

/** A few stones that never made it into the ring, half sunk, with snow on top */
function strayStones(): Part[] {
  const at: [number, number, number, number][] = [[2.9, 3.6, 0.3, 1], [-2.2, 3.7, 0.2, 2], [3.6, 3.4, 0.26, 3], [-3.9, 3.0, 0.18, 4]]
  return at.flatMap(([a, r, s, k]): Part[] => {
    const p = spot(a, r)
    return [
      stony({ shape: stoneGeometry(s, s * 0.7, s * 0.85, k * 5, 2), color: '#2d2e33', at: [p[0], s * 0.12, p[2]], turn: [0, k, 0] }),
      { shape: snowGeometry(s * 0.8, s * 0.7, 0.05, k), color: SNOW, at: [p[0], s * 0.5, p[2]] },
    ]
  })
}

const STUMP = { at: spot(2.25, 3.1), turn: 2.25 + 2.4 }
/** The scanned ring of hearth stones is a bowl: this much bigger than it was photographed, sunk until its rim stands on the ground */
const PIT = { scale: 1.3, sink: 0.16 }

/** The photographed things: the ring of stones round the fire and the hatchet in the stump */
export function scannedParts(model: THREE.Object3D): THREE.BufferGeometry[] {
  const own = hatchetOn()
  const [c, s] = [Math.cos(STUMP.turn), Math.sin(STUMP.turn)]
  const [x, y, z] = own.at
  const hatchet = scannedProp(model, 'hatchet', { ...own, at: [STUMP.at[0] + x * c + z * s, y, STUMP.at[2] - x * s + z * c], turn: [own.turn?.[0] ?? 0, STUMP.turn, 0] })
  return [scannedProp(model, 'pit', { at: [0, -PIT.sink * PIT.scale, 0], turn: [0, 0.6, 0], scale: PIT.scale }), hatchet]
}

/** Everything that stays put and is made in code, in metres from the fire, y up from the ground */
export function staticParts(): Part[] {
  const [stackAt, stumpAt, sticksAt, mugAt] = [spot(-2.38, 3.05), STUMP.at, spot(0.6, 1.75), spot(-0.92, 1.62)]
  return [
    ...tripodParts(),
    ...kettleParts(),
    ...[0, 1, 2].flatMap(seatParts),
    ...leaningUkulele(),
    ...placed(stackParts(3), stackAt, [0, -2.38, 0]),
    ...placed(stumpParts(), stumpAt, [0, STUMP.turn, 0]),
    ...placed(stickParts(), sticksAt, [0, 0.6, 0]),
    ...placed(mugParts(), mugAt),
    ...strayStones(),
  ]
}

/** Things to walk round: the ring and kettle fire, the three logs, the stack and the stump; x and z from the fire */
export function solidsAround(cx: number, cz: number): Solid[] {
  const stack = spot(-2.38, 3.05)
  const stump = spot(2.25, 3.1)
  const logs = [0, 1, 2].map((i): Solid => {
    const { x, z, turn } = seatAt(i)
    return { x: cx + x, z: cz + z, w: LOG_LENGTH, d: LOG_RADIUS * 2, turn }
  })
  return [{ x: cx, z: cz, r: 1.02 }, ...logs, { x: cx + stack[0], z: cz + stack[2], w: 1.3, d: 0.6, turn: -2.38 }, { x: cx + stump[0], z: cz + stump[2], r: 0.24 }]
}
