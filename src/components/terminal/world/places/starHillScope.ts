import { box, lathe, rod, type Part } from '../../room/geometry'
import { between, type V3 } from './starHillGeo'

const BRASS = '#c9a050'
const AGED = '#8d6b30'
const LEATHER = '#3a2315'

/** Height of the ball the tube turns on, above the deck */
export const PIVOT_H = 1.34

/**
 * The refractor, built along its own y axis with the pivot at the origin: eyepiece below, lens above. The whole
 * mesh is turned to aim it, so it is the only brass that moves.
 */
export function scopeParts(): Part[] {
  const shaft = lathe(
    [
      [0.004, -0.66], [0.012, -0.655], [0.017, -0.62], [0.017, -0.545], [0.022, -0.54], [0.022, -0.47], [0.017, -0.465], [0.017, -0.43],
      [0.027, -0.42], [0.027, -0.2], [0.038, -0.19], [0.038, -0.13], [0.047, -0.12], [0.049, -0.1], [0.049, 0.6], [0.064, 0.61], [0.064, 0.86],
      [0.069, 0.865], [0.069, 0.885], [0.061, 0.885], [0.061, 0.88], [0.059, 0.62], [0.0, 0.615],
    ],
    48
  )
  const band = (y: number, r = 0.054) => ({ shape: lathe([[0.046, 0], [r, 0.004], [r, 0.022], [0.046, 0.026]], 40), color: AGED, at: [0, y, 0] as V3 })
  const wrap = lathe([[0.048, 0.16], [0.0515, 0.17], [0.0515, 0.2], [0.05, 0.205], [0.0515, 0.21], [0.0515, 0.25], [0.05, 0.255], [0.0515, 0.26], [0.0515, 0.3], [0.05, 0.305], [0.0515, 0.31], [0.0515, 0.4], [0.048, 0.41]], 40)
  const knob = (side: number, y: number): Part => ({ shape: rod(0.017, 0.014, 18), color: AGED, at: [side * 0.036, y, 0], turn: [0, 0, Math.PI / 2] })
  return [
    { shape: shaft, color: BRASS },
    { shape: wrap, color: LEATHER },
    band(0.02), band(0.5), band(-0.15, 0.047), band(0.585, 0.058),
    // Dark glass deep in the dew shield
    { shape: rod(0.058, 0.004, 32), color: '#14283a', at: [0, 0.7, 0] },
    // Focus knobs either side of the drawtube
    knob(1, -0.32), knob(-1, -0.32), { shape: rod(0.008, 0.08, 10), color: AGED, at: [0, -0.32, 0], turn: [0, 0, Math.PI / 2] },
    // The finder: a small tube on two brackets, on the side that faces up when aimed high
    { shape: rod(0.014, 0.34, 18), color: BRASS, at: [0, 0.3, 0.092] },
    { shape: rod(0.02, 0.05, 18, 0.016), color: AGED, at: [0, 0.465, 0.092] },
    { shape: rod(0.012, 0.03, 12), color: AGED, at: [0, 0.14, 0.092] },
    between([0, 0.2, 0.05], [0, 0.2, 0.092], { r: 0.008, color: AGED }),
    between([0, 0.42, 0.05], [0, 0.42, 0.092], { r: 0.008, color: AGED }),
    // A collar where the ball takes it
    { shape: box(0.1, 0.06, 0.1, 0.02), color: AGED, at: [0, 0, 0] },
  ]
}
