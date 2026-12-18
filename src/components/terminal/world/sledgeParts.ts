import { box, rod, tube, type Part } from '../room/geometry'
import { painted, timber } from './places/dressLook'
import { cord, fine, rail } from './places/fineLook'
import { between, stone } from './places/starHillGeo'
import { kind } from './places/stoneSurface'

const WOODS = ['#8a5a34', '#7d5130', '#93633b', '#84562f']
const RED = '#a5261f'
const STEEL = '#8d929b'
const IRON = '#1e2024'
const HEMP = '#b49a6c'
/** Where the uprights and the bars across stand along the sledge */
const FRAMES = [-0.42, 0, 0.42]
/** Where the slats lie across it */
const SLATS = [-0.17, -0.085, 0, 0.085, 0.17]

/** A runner: an ash rail steamed up into a horn at the front, shod with a steel strip that the snow keeps bright */
function runner(x: number): Part[] {
  const line = (y: number): [number, number, number][] => [[x, y + 0.005, 0.62], [x, y, 0], [x, y + 0.005, -0.52], [x, y + 0.075, -0.72], [x, y + 0.225, -0.78], [x, y + 0.285, -0.7]]
  return [
    fine('steel', { shape: tube(line(0.018), 0.012, 8, 60), color: STEEL }),
    { shape: rail(line(0.04), 0.016, 8, 60), color: WOODS[1] },
  ]
}

/** The frame: uprights let into the runners, bars across under the slats, an iron stay from each upright to its bar */
function frame(): Part[] {
  return FRAMES.flatMap((z): Part[] => [
    ...[-0.21, 0.21].flatMap((x): Part[] => [
      { shape: rod(0.014, 0.17, 10), color: WOODS[0], at: [x * 0.97, 0.125, z], turn: [0, 0, x * 0.35] },
      kind('iron', between([x * 0.99, 0.07, z + 0.012], [x * 0.55, 0.2, z + 0.012], { r: 0.004, color: IRON, sides: 5 })),
    ]),
    { shape: rod(0.014, 0.44, 10), color: WOODS[2], at: [0, 0.205, z], turn: [0, 0, Math.PI / 2] },
  ])
}

/** Slats of sawn ash, the middle one painted, each held by a nail at every bar */
function seat(): Part[] {
  return SLATS.flatMap((x, i): Part[] => {
    const slat: Part = { shape: box(0.07, 0.016, 1.16, 0.006), color: x === 0 ? RED : WOODS[i % WOODS.length], at: [x, 0.225 + (i % 2) * 0.0015, -0.02 + (i % 3) * 0.006] }
    const nails = kind('iron', FRAMES.map((z): Part => ({ shape: rod(0.005, 0.004, 6), color: IRON, at: [x, 0.2345, z] })))
    return [x === 0 ? painted(slat) : timber(slat), ...nails]
  })
}

/** The rope it is pulled by, tied through the horns and lying slack over the front */
function rope(): Part[] {
  const line = cord([[-0.21, 0.31, -0.71], [-0.17, 0.24, -0.9], [-0.07, 0.1, -1.08], [0, 0.045, -1.15], [0.07, 0.1, -1.08], [0.17, 0.24, -0.9], [0.21, 0.31, -0.71]], 0.009, { sides: 8, segments: 56, turns: true })
  const knots = [-0.21, 0.21].map((x): Part => ({ shape: stone(0.04, 0.04, 0.04, 3, true), color: HEMP, at: [x, 0.315, -0.705] }))
  return [fine('rope', { shape: line, color: HEMP }), ...knots]
}

/** A wooden sledge, built round the middle of its runners, its front towards -z */
export const sledgeParts = (): Part[] => [...runner(-0.21), ...runner(0.21), ...frame(), ...seat(), ...rope()]

/** Two poles in the snow that the run starts between: tarred below, a red band, a cap of snow; `side` is -1 or 1 */
export function markerParts(side: number): Part[] {
  return [
    { shape: rod(0.032, 1.5, 10, 0.026), color: '#5a4636', at: [0, 0.7, 0], turn: [0.03 * side, 0, 0.02] },
    painted({ shape: rod(0.031, 0.16, 10, 0.029), color: RED, at: [0.004, 1.2, side * -0.01] }),
    { shape: stone(0.075, 0.05, 0.075, 5 + side, true), color: '#dfe9f5', at: [0.008, 1.455, side * -0.02] },
    { shape: stone(0.34, 0.09, 0.3, 8 + side, true), color: '#dfe9f5', at: [0, -0.01, 0] },
  ]
}
