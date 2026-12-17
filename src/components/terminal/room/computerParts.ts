import * as THREE from 'three'
import { DESK_TOP_Y } from '../exhibits'
import { box, loft, mergeParts, rod, tube, type Part } from './geometry'

/** Aged ABS: warm beige shell, a greyer front panel, charcoal around the tube */
const SHELL = '#cdbf9f'
const SHELL_DARK = '#a89c82'
const PANEL = '#857c6a'
const CHARCOAL = '#26251f'
const INK = '#0c0c0b'

/** The tube sits here (see CrtScreen); the case is shaped around it */
const TUBE_Y = 0.411
const MONITOR_Y = 0.394
const MONITOR_FRONT = 0.27
const UNIT = { width: 0.57, height: 0.168, depth: 0.5, front: 0.305 } as const
const UNIT_Y = DESK_TOP_Y + 0.01 + UNIT.height / 2
export const UNIT_TOP = UNIT_Y + UNIT.height / 2

const dark = (w: number, h: number, d: number, at: Part['at'], color = INK): Part => ({ shape: box(w, h, d, 0.0008), color, at })

/** A row of identical slots */
const slots = (count: number, at: (i: number) => NonNullable<Part['at']>, size: [number, number, number]) =>
  Array.from({ length: count }, (_, i) => dark(...size, at(i)))

function monitorShell(): Part[] {
  const full = { w: 0.476, h: 0.416, r: 0.024, y: MONITOR_Y }
  const shell = loft(
    [
      { z: MONITOR_FRONT - 0.016, ...full },
      { z: 0.168, ...full },
      { z: 0.166, w: 0.468, h: 0.408, r: 0.022, y: MONITOR_Y },
      { z: 0.16, w: 0.468, h: 0.408, r: 0.022, y: MONITOR_Y },
      { z: 0.158, ...full },
      { z: -0.06, w: 0.47, h: 0.412, r: 0.026, y: MONITOR_Y },
      { z: -0.1, w: 0.44, h: 0.386, r: 0.04, y: MONITOR_Y },
      { z: -0.135, w: 0.33, h: 0.3, r: 0.04, y: MONITOR_Y - 0.004 },
      { z: -0.29, w: 0.29, h: 0.262, r: 0.04, y: MONITOR_Y - 0.008 },
      { z: -0.3, w: 0.27, h: 0.242, r: 0.036, y: MONITOR_Y - 0.008 },
    ],
    { back: true }
  )
  const face = loft([
    { z: MONITOR_FRONT - 0.022, w: 0.412, h: 0.342, r: 0.03, y: TUBE_Y },
    { z: MONITOR_FRONT - 0.003, w: 0.42, h: 0.35, r: 0.032, y: TUBE_Y },
    { z: MONITOR_FRONT, w: 0.428, h: 0.358, r: 0.034, y: TUBE_Y - 0.001 },
    { z: MONITOR_FRONT, w: 0.464, h: 0.404, r: 0.02, y: MONITOR_Y },
    { z: MONITOR_FRONT - 0.004, w: 0.474, h: 0.414, r: 0.023, y: MONITOR_Y },
    { z: MONITOR_FRONT - 0.016, ...full },
  ])
  const funnel = loft([
    { z: 0.2385, w: 0.39, h: 0.322, r: 0.024, y: TUBE_Y },
    { z: 0.243, w: 0.398, h: 0.33, r: 0.027, y: TUBE_Y },
    { z: MONITOR_FRONT - 0.02, w: 0.413, h: 0.343, r: 0.03, y: TUBE_Y },
  ])
  return [{ shape: shell, color: SHELL }, { shape: face, color: SHELL }, { shape: funnel, color: CHARCOAL }]
}

function monitorDetails(): Part[] {
  const top = MONITOR_Y + 0.2078
  const side = 0.2372
  const chin = MONITOR_Y - 0.188
  return [
    ...slots(13, (i) => [-0.09 + i * 0.015, top, 0.05], [0.0065, 0.002, 0.15]),
    ...[-1, 1].flatMap((s) => slots(9, (i) => [s * side, MONITOR_Y + 0.115 - i * 0.014, 0.05], [0.002, 0.006, 0.13])),
    // Brightness, contrast, and the rocker at the other end
    ...[0.075, 0.108].map((x): Part => ({ shape: rod(0.0085, 0.012, 28, 0.0078), color: CHARCOAL, at: [x, chin, MONITOR_FRONT + 0.005], turn: [Math.PI / 2, 0, 0] })),
    ...[0.075, 0.108].map((x) => dark(0.0012, 0.007, 0.001, [x, chin + 0.003, MONITOR_FRONT + 0.0113], '#e8e2d0')),
    dark(0.034, 0.016, 0.004, [0.17, chin, MONITOR_FRONT + 0.0005], CHARCOAL),
    { shape: box(0.028, 0.0105, 0.006), color: '#3a3832', at: [0.17, chin, MONITOR_FRONT + 0.002], turn: [0.1, 0, 0] },
    // Tilt-and-swivel foot
    { shape: rod(0.15, 0.012, 48, 0.146), color: SHELL_DARK, at: [0, UNIT_TOP + 0.006, 0.04] },
    { shape: rod(0.105, 0.03, 48, 0.125), color: SHELL, at: [0, UNIT_TOP + 0.026, 0.04] },
    { shape: rod(0.128, 0.012, 48), color: SHELL_DARK, at: [0, UNIT_TOP + 0.044, 0.04] },
    { shape: box(0.2, 0.03, 0.2, 0.01), color: SHELL, at: [0, UNIT_TOP + 0.06, 0.04] },
  ]
}

/** Half-height 5¼" drive: slot, latch and a drive light */
function floppyDrive(x: number, y: number): Part[] {
  const z = UNIT.front
  return [
    { shape: box(0.19, 0.052, 0.014, 0.003), color: CHARCOAL, at: [x, y, z - 0.002] },
    dark(0.166, 0.0045, 0.004, [x, y + 0.004, z + 0.0046]),
    { shape: box(0.172, 0.005, 0.004, 0.0015), color: '#35332c', at: [x, y + 0.0105, z + 0.0055] },
    { shape: box(0.172, 0.005, 0.004, 0.0015), color: '#35332c', at: [x, y - 0.0025, z + 0.0055] },
    { shape: box(0.014, 0.03, 0.01, 0.003), color: '#1a1915', at: [x + 0.012, y + 0.006, z + 0.009], turn: [0.12, 0, 0] },
  ]
}

function systemUnit(): Part[] {
  const { width: w, height: h, depth, front } = UNIT
  const back = front - depth
  const size = (inset: number) => ({ w: w - inset, h: h - inset, r: 0.012, y: UNIT_Y })
  const body = loft(
    [
      { z: front - 0.004, ...size(0.01) },
      { z: front - 0.012, ...size(0) },
      { z: front - 0.042, ...size(0) },
      { z: front - 0.044, ...size(0.007) },
      { z: front - 0.049, ...size(0.007) },
      { z: front - 0.051, ...size(0.001) },
      { z: back + 0.006, ...size(0.001) },
      { z: back, ...size(0.012) },
    ],
    { front: true, back: true }
  )
  const feet = [-1, 1].flatMap((x) => [front - 0.06, back + 0.06].map((z): Part => ({ shape: rod(0.016, 0.012), color: INK, at: [x * (w / 2 - 0.05), DESK_TOP_Y + 0.006, z] })))
  return [
    { shape: body, color: SHELL },
    { shape: box(w - 0.034, h - 0.036, 0.006, 0.003), color: PANEL, at: [0, UNIT_Y, front - 0.003] },
    ...floppyDrive(0.152, UNIT_Y + 0.029),
    ...floppyDrive(0.152, UNIT_Y - 0.029),
    // Air intake
    ...slots(8, (i) => [-0.13, UNIT_Y + 0.004 - i * 0.0078, front + 0.0002], [0.22, 0.0036, 0.002]),
    // Seams on the lid
    dark(w - 0.03, 0.0008, 0.0016, [0, UNIT_TOP - 0.0003, back + 0.09], '#7d725b'),
    // Big red switch on the side
    { shape: box(0.006, 0.05, 0.034), color: CHARCOAL, at: [w / 2, UNIT_Y + 0.01, back + 0.1] },
    { shape: box(0.012, 0.036, 0.02), color: '#a3201a', at: [w / 2 + 0.004, UNIT_Y + 0.01, back + 0.1], turn: [0, 0, 0.14] },
    ...[-1, 1].flatMap((s) => slots(7, (i) => [s * (w / 2 - 0.0002), UNIT_Y + 0.045 - i * 0.012, front - 0.16], [0.0016, 0.005, 0.12])),
    ...feet,
  ]
}

function cables(): Part[] {
  const y = DESK_TOP_Y
  return [
    { shape: tube([[0.09, 0.3, -0.29], [0.13, 0.16, -0.4], [0.16, 0.06, -0.33], [0.16, 0.04, -0.19]], 0.0062), color: CHARCOAL },
    { shape: tube([[-0.1, 0.02, -0.19], [-0.13, y + 0.01, -0.33], [-0.3, y + 0.006, -0.48], [-0.34, y + 0.004, -0.69], [-0.35, -0.3, -0.74], [-0.36, -0.8, -0.7]], 0.005), color: CHARCOAL },
    { shape: tube([[0.02, 0.02, -0.19], [0.05, y + 0.01, -0.36], [0.22, y + 0.006, -0.5], [0.3, y + 0.006, -0.69], [0.31, -0.3, -0.74], [0.34, -0.8, -0.7]], 0.005), color: SHELL_DARK },
  ]
}

/** Everything moulded in plastic, as one mesh */
export const buildComputer = (): THREE.BufferGeometry => mergeParts([...monitorShell(), ...monitorDetails(), ...systemUnit(), ...cables()])

/** Indicator lights: where they are and what they mean */
export const COMPUTER_LIGHTS = {
  monitor: [0.137, MONITOR_Y - 0.188, MONITOR_FRONT + 0.0005],
  power: [-0.032, UNIT_Y + 0.052, UNIT.front + 0.001],
  disk: [-0.052, UNIT_Y + 0.052, UNIT.front + 0.001],
  driveA: [0.078, UNIT_Y + 0.029 - 0.014, UNIT.front + 0.006],
} as const

export const BADGES = {
  unit: [-0.185, UNIT_Y + 0.048, UNIT.front + 0.0012],
  monitor: [-0.15, MONITOR_Y - 0.188, MONITOR_FRONT + 0.0008],
} as const
