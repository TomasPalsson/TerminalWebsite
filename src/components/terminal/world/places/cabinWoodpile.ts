import { box, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { pillow } from './cabinGeo'
import { GROUND, Z_SOUTH } from './cabinDims'
import { made } from './farmSurface'
import { billet, laid } from './firewood'
import { timber, type Standing } from './dressLook'

const SNOW = '#dfe9f5'
const BARKS = ['#3a2c20', '#43332a', '#30241a', '#4a4038']
const SAWN = ['#e8c892', '#d9b57c', '#c2a070', '#a88c64']

/** The chopping block, in the yard east of the door */
const BLOCK = { x: 3.05, z: 6.68, top: GROUND + 0.38 }

function stakes(x0: number, w: number): Part[] {
  return timber([x0 - 0.04, x0 + w + 0.04].map((x, i): Part => ({ shape: box(0.07, 1.5, 0.07, 0.004), color: '#2a221c', at: [x, GROUND + 0.7, Z_SOUTH + 0.5], turn: [0, 0, i ? -0.03 : 0.04] })))
}

/** The block itself, its top sawn and scarred, and the chips that flew */
function chopping(random: () => number): Part[] {
  const { x, z, top } = BLOCK
  const chips = Array.from({ length: 14 }, (): Part => ({ shape: box(0.07, 0.012, 0.03, 0.004), color: '#c4a06a', at: [x + (random() - 0.5) * 1.3, GROUND + 0.01, z + (random() - 0.5) * 1.1], turn: [0, random() * 3, 0] }))
  return [
    made('bark', { shape: rod(0.19, 0.4, 14, 0.18), color: '#3b2e22', at: [x, GROUND + 0.18, z] }),
    made('end', { shape: rod(0.172, 0.012, 14), color: '#b3946a', at: [x, top - 0.004, z] }),
    ...timber(chips),
  ]
}

/** Where the scanned hatchet stands: struck into the block, its helve up and out towards whoever left it */
export function hatchetAt(): Standing {
  const [lean, scale] = [2.15, 1.75]
  // The bit's edge, in the hatchet's own metres, is what meets the wood
  const [y, z] = [0.23 * scale, 0.048 * scale]
  const yaw = 0.9
  const [dy, dz] = [y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean)]
  return { at: [BLOCK.x + 0.02 - Math.sin(yaw) * dz, BLOCK.top - 0.035 - dy, BLOCK.z - Math.cos(yaw) * dz], turn: [lean, yaw, 0], scale }
}

/** Split birch stacked against the wall, ends out, and a block with a hatchet left in it */
export function woodpile(): { timber: Part[]; snow: Part[] } {
  const random = seededRandom(404)
  const heights = [6, 7, 8, 8, 8, 8, 7]
  const [x0, w] = [2.3, 1.12]
  const wood: Part[] = []
  const snow: Part[] = []
  heights.forEach((rows, c) => {
    const x = x0 + (c + 0.5) * (w / heights.length)
    for (let r = 0; r < rows; r++) {
      const radius = 0.056 + random() * 0.04
      const at: [number, number, number] = [x + (random() - 0.5) * 0.03 + (r % 2) * 0.03, GROUND + 0.08 + r * 0.152 + (random() - 0.5) * 0.012, Z_SOUTH + 0.27 + (random() - 0.5) * 0.1]
      const tilt: [number, number, number] = [Math.PI / 2 + (random() - 0.5) * 0.05, 0, (random() - 0.5) * 0.06]
      const cut = random()
      // Halves and wedges come off thicker logs, so they fill the same room in the stack
      const [share, grow] = cut < 0.4 ? [1, 1] : cut < 0.8 ? [0.5, 1.3] : [0.36, 1.45]
      const piece = billet(radius * grow, 0.5 + random() * 0.04, share, BARKS[Math.floor(random() * BARKS.length)], SAWN[Math.floor(random() * SAWN.length)])
      wood.push(...laid(piece, at, tilt, random() * Math.PI * 2))
    }
    snow.push({ shape: pillow(w / heights.length + 0.05, 0.6, 0.1 + random() * 0.05, 30 + c, 3, 6), color: SNOW, at: [x, GROUND + 0.08 + rows * 0.152 - 0.04, Z_SOUTH + 0.27] })
  })
  const cap: Part = { shape: pillow(0.2, 0.2, 0.05, 12, 3, 6), color: SNOW, at: [BLOCK.x - 0.08, BLOCK.top, BLOCK.z + 0.06] }
  return { timber: [...wood, ...stakes(x0, w), ...chopping(random)], snow: [...snow, cap] }
}
