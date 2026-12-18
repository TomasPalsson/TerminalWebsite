import { box, lathe, rod, type Part } from '../../room/geometry'
import { fine } from './fineLook'
import { between, type V3 } from './starHillGeo'

const BRASS = '#cf9a48'
const AGED = '#93682c'
/** The tube's paint: cream once, yellowed */
const PAINT = '#cfc8b2'
const BLACK = '#16171a'

/** Height of the ball the tube turns on, above the deck */
export const PIVOT_H = 1.34

/** A lens, a little proud of its cell, facing along +y */
const lens = (r: number, y: number, flip = false): Part => ({ shape: lathe([[0, r * 0.22], [r * 0.6, r * 0.14], [r, 0]], 24), color: '#14283a', at: [0, y, 0], turn: [flip ? Math.PI : 0, 0, 0] })

/** The brass end you look into: eyepiece, drawtube with its rack, and the casting they slide in */
const backEnd = (): Part[] => [
  {
    shape: lathe([[0.004, -0.66], [0.012, -0.655], [0.017, -0.62], [0.017, -0.545], [0.022, -0.54], [0.022, -0.47], [0.017, -0.465], [0.017, -0.43], [0.027, -0.42], [0.027, -0.2], [0.038, -0.19], [0.038, -0.13], [0.047, -0.12], [0.049, -0.1]], 48),
    color: BRASS,
  },
  // Knurled rings on the eyepiece, to turn it by
  ...[-0.535, -0.475].map((y): Part => ({ shape: rod(0.0235, 0.012, 20), color: AGED, at: [0, y, 0] })),
  // Focus knobs either side of the drawtube, and the rack they drive
  ...[1, -1].map((side): Part => ({ shape: rod(0.017, 0.014, 18), color: AGED, at: [side * 0.036, -0.32, 0], turn: [0, 0, Math.PI / 2] })),
  { shape: rod(0.008, 0.08, 10), color: AGED, at: [0, -0.32, 0], turn: [0, 0, Math.PI / 2] },
  { shape: box(0.008, 0.2, 0.006, 0.001), color: AGED, at: [0, -0.31, -0.029] },
]

/** The finder: a small tube on two brackets, on the side that faces up when aimed high */
const finder = (): Part[] => [
  { shape: rod(0.014, 0.34, 18), color: BRASS, at: [0, 0.3, 0.092] },
  { shape: rod(0.02, 0.05, 18, 0.016), color: AGED, at: [0, 0.465, 0.092] },
  { shape: rod(0.012, 0.03, 12), color: AGED, at: [0, 0.14, 0.092] },
  between([0, 0.2, 0.05], [0, 0.2, 0.092], { r: 0.008, color: AGED }),
  between([0, 0.42, 0.05], [0, 0.42, 0.092], { r: 0.008, color: AGED }),
]

/**
 * The refractor, built along its own y axis with the pivot at the origin: eyepiece below, lens above. A painted
 * steel tube between brass ends. The whole mesh is turned to aim it, so it is the only brass that moves.
 */
export function scopeParts(): Part[] {
  const band = (y: number, r = 0.054): Part => ({ shape: lathe([[0.046, 0], [r, 0.004], [r, 0.022], [0.046, 0.026]], 40), color: AGED, at: [0, y, 0] })
  return [
    ...fine('brass', [
      ...backEnd(),
      ...finder(),
      band(0.02), band(0.5), band(-0.15, 0.047), band(0.585, 0.058), band(-0.11, 0.053),
      // The cell that holds the lens, at the mouth of the dew shield
      { shape: lathe([[0.064, 0.845], [0.069, 0.85], [0.069, 0.885], [0.061, 0.885], [0.061, 0.88]], 48), color: BRASS },
    ]),
    ...fine('enamel', [
      { shape: lathe([[0.049, -0.1], [0.049, 0.6], [0.064, 0.61], [0.064, 0.845]], 48), color: PAINT },
      // Blacked inside, so nothing shines into the glass
      { shape: lathe([[0.061, 0.88], [0.059, 0.72]], 32), color: BLACK },
    ]),
    ...fine('glass', [lens(0.059, 0.72), lens(0.016, -0.66, true), lens(0.019, 0.49), lens(0.011, 0.125, true)].map((part, i) => (i > 1 ? { ...part, at: [0, part.at![1], 0.092] as V3 } : part))),
    // The cradle the ball takes it by: a steel saddle and two straps round the tube
    ...fine('steel', [
      { shape: box(0.1, 0.06, 0.1, 0.02), color: '#4c5058', at: [0, 0, 0] },
      ...[-0.04, 0.04].map((y): Part => ({ shape: lathe([[0.0495, -0.008], [0.0525, -0.008], [0.0525, 0.008], [0.0495, 0.008]], 40), color: '#4c5058', at: [0, y, 0] })),
    ]),
  ]
}
