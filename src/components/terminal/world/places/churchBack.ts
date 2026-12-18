import { box, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { NAVE, landAt } from './churchLayout'
import { made, sawn } from './farmSurface'

type Vec3 = [number, number, number]

/**
 * What has been left against the back gable of the turf church, in the church's frame (churchLayout.ts): sods cut
 * in the autumn and stacked to dry for mending the walls, and a few spare boards stood against the gable beside
 * them. The gable faces away from the cabin and the lantern, so this is what gives it something to be seen by.
 */

/** The outer face of the back gable's boards */
const BACK = -NAVE.l / 2 - 0.025
/** The stack of sods: where its middle is across the gable, how many lie side by side, deep and high, and the size of one */
export const STACK = { x: -0.95, across: 3, deep: 2, high: 5, sod: [0.4, 0.13, 0.27] as Vec3 } as const
/** Cut turf: earth below and dead grass above, as it comes off the spade */
const SODS = ['#7a6c3a', '#8a7a44', '#5f5a30', '#6a6034', '#4a3f26']
/** Boards left out a few winters: grey, not brown */
const BOARD = '#7a7268'

/** How far out from the gable the stack reaches, and how wide and tall it is: for whoever walks into it */
export const STACK_SIZE = { w: STACK.across * STACK.sod[0] + 0.1, d: STACK.deep * STACK.sod[2] + 0.08, h: STACK.high * STACK.sod[1] } as const
/** The middle of the stack on the ground, in the church's frame */
export const STACK_AT = { x: STACK.x, z: BACK - STACK_SIZE.d / 2 } as const

/** Sods laid in courses, each course across the joints of the one below, the top course short of a full one */
export function sodStack(): Part[] {
  const random = seededRandom(61)
  const [w, h, d] = STACK.sod
  const foot = Math.min(landAt(STACK.x - 0.6, STACK_AT.z), landAt(STACK.x + 0.6, STACK_AT.z)) - 0.04
  const parts: Part[] = []
  for (let course = 0; course < STACK.high; course++) {
    const top = course === STACK.high - 1
    for (let row = 0; row < STACK.deep; row++) {
      for (let i = 0; i < STACK.across - (top ? 1 : 0); i++) {
        if (top && row === 1 && i === 0) continue
        const x = STACK.x + (i - (STACK.across - 1) / 2 + (course % 2 ? 0.25 : -0.1)) * (w + 0.02) + (random() - 0.5) * 0.07
        const z = BACK - 0.03 - (row + 0.5) * (d + 0.01) + (random() - 0.5) * 0.05
        const at: Vec3 = [x, foot + (course + 0.5) * h, z]
        parts.push({ shape: box(w, h, d, 0.004), color: SODS[Math.floor(random() * SODS.length)], at, turn: [(random() - 0.5) * 0.1, (random() - 0.5) * 0.3, (random() - 0.5) * 0.09] })
      }
    }
  }
  return made('plain', parts)
}

/** Spare boards stood against the gable on the other side of the window, feet in the snow */
export function spareBoards(): Part[] {
  const random = seededRandom(67)
  return made(
    'wood',
    [0, 1, 2].map((i): Part => {
      const long = 2.3 - i * 0.28 + random() * 0.1
      const x = 0.78 + i * 0.2 + (random() - 0.5) * 0.03
      const out = 0.42 - i * 0.05
      const lean = Math.atan2(out, long)
      const foot = landAt(x, BACK - out) - 0.06
      // Its foot stands out from the wall and its top rests on the battens
      return { shape: sawn(box(0.17, long, 0.028, 0.001)), color: BOARD, at: [x, foot + (long / 2) * Math.cos(lean), BACK - 0.05 - out / 2 - i * 0.012], turn: [lean, 0, (random() - 0.5) * 0.05] }
    })
  )
}

/** All that leans on the back gable */
export const backParts = (): Part[] => [...sodStack(), ...spareBoards()]
