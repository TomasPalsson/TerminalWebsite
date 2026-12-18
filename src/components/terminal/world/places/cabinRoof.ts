import * as THREE from 'three'
import { box, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { noise2, smoothstep } from '../terrain'
import { corrugated, pillow } from './cabinGeo'
import { sleek, stony, timber } from './dressLook'
import { OVERHANG, PITCH, RIDGE_Y, STOVE, X_OUT, Z_MID, Z_NORTH, Z_SOUTH, roofY } from './cabinDims'

const TILT = Math.atan(PITCH)
const SHEET_W = 2 * (X_OUT + OVERHANG)
const SOUTH_EDGE = Z_SOUTH + OVERHANG
const NORTH_EDGE = Z_NORTH - OVERHANG
const SLOPE = (SOUTH_EDGE - Z_MID) / Math.cos(TILT)
/** Where the snow's own lip hangs out past the sheet */
const LIP = 0.1

/** Corrugated steel on both slopes with a deck under it, fascias, soffits and the ridge */
export function roofParts(): Part[] {
  const sheets = [1, -1].map((dir): Part => ({ shape: corrugated(SHEET_W, SLOPE, dir === 1 ? 1 : -1), color: '#2b3239', at: [0, RIDGE_Y, Z_MID], turn: [dir * TILT, 0, 0] }))
  const zMid = (Z_MID + SOUTH_EDGE) / 2
  const decks = [1, -1].map((dir): Part => ({ shape: box(SHEET_W, 0.05, SLOPE, 0.004), color: '#121316', at: [0, roofY(Z_MID + dir * (zMid - Z_MID)) - 0.04, Z_MID + dir * (zMid - Z_MID)], turn: [dir * TILT, 0, 0] }))
  const eaves = [SOUTH_EDGE, NORTH_EDGE].flatMap((z): Part[] => [
    { shape: box(SHEET_W, 0.2, 0.04, 0.004), color: '#17181b', at: [0, roofY(z) - 0.11, z] },
    { shape: box(SHEET_W, 0.03, OVERHANG, 0.004), color: '#101114', at: [0, 2.5, (z + (z > Z_MID ? Z_SOUTH : Z_NORTH)) / 2] },
  ])
  const barges = [1, -1].flatMap((sx) => [1, -1].map((dir): Part => ({ shape: box(0.04, 0.2, SLOPE, 0.004), color: '#17181b', at: [sx * (X_OUT + OVERHANG), roofY(Z_MID + dir * (zMid - Z_MID)) - 0.1, Z_MID + dir * (zMid - Z_MID)], turn: [dir * TILT, 0, 0] })))
  const ridge: Part = { shape: rod(0.07, SHEET_W - 0.1, 10), color: '#252b31', at: [0, RIDGE_Y + 0.035, Z_MID], turn: [0, 0, Math.PI / 2] }
  return [...sleek([...sheets, ridge]), ...timber([...decks, ...eaves, ...barges])]
}

const BASALT = ['#3d3f45', '#33353a', '#474a50', '#2b2d32', '#41403f', '#383b42']

/** Split basalt laid in courses round the flue: no two blocks alike, each a little proud of the mortar or back in it */
function masonry(): Part[] {
  const { x, z } = STOVE
  const random = seededRandom(909)
  const parts: Part[] = []
  for (let y = 2.82; y < 4.5; ) {
    const h = Math.min(0.13 + random() * 0.09, 4.53 - y)
    for (let side = 0; side < 4; side++) {
      const [c, s] = [Math.cos((side * Math.PI) / 2), Math.sin((side * Math.PI) / 2)]
      for (let u = -0.3; u < 0.299; ) {
        const want = 0.16 + random() * 0.2
        // Never a sliver at the corner: the last block takes what is left
        const w = 0.3 - u - want < 0.1 ? 0.3 - u : want
        const proud = 0.012 + random() * 0.03
        const mid = u + w / 2
        parts.push({
          shape: new THREE.BoxGeometry(w - 0.012, h - 0.014, 0.1),
          color: BASALT[Math.floor(random() * BASALT.length)],
          at: [x + mid * c + (0.26 + proud) * s, y + h / 2, z - mid * s + (0.26 + proud) * c],
          turn: [(random() - 0.5) * 0.05, (side * Math.PI) / 2 + (random() - 0.5) * 0.05, (random() - 0.5) * 0.03],
        })
        u += w
      }
    }
    y += h
  }
  return parts
}

/** Stone chimney over the stove with a steel pipe and a rain hat, a little out of true */
export function chimneyParts(): Part[] {
  const { x, z } = STOVE
  return [
    ...stony([
      // The mortar the blocks are bedded in, dark in the joints
      { shape: box(0.58, 2.3, 0.58, 0.004), color: '#17181a', at: [x, 3.4, z] },
      ...masonry(),
      { shape: box(0.8, 0.1, 0.8, 0.025), color: '#34363b', at: [x, 4.58, z] },
    ]),
    ...sleek([
      { shape: rod(0.095, 0.7, 14), color: '#1b1d20', at: [x + 0.01, 4.98, z], turn: [0.012, 0, -0.02] },
      { shape: rod(0.2, 0.1, 14, 0.03), color: '#202226', at: [x + 0.02, 5.38, z], turn: [0.012, 0, -0.02] },
    ]),
  ]
}

/** Snow lying on the chimney's cap and banked against its uphill side */
export function chimneySnow(): Part[] {
  const { x, z } = STOVE
  const snow = '#dfe9f5'
  return [
    { shape: pillow(0.78, 0.78, 0.1, 3), color: snow, at: [x, 4.62, z] },
    { shape: pillow(1.3, 0.8, 0.5, 4), color: snow, at: [x, roofY(z - 0.5) + 0.12, z - 0.5], turn: [-TILT * 0.3, 0, 0] },
  ]
}

type Ring = [number, number][]

/** Snow depth at a point of the roof: thicker on the ridge and in drifts, heaviest on the lip */
function depth(x: number, z: number): number {
  const ridge = Math.exp(-(((z - Z_MID) / 0.5) ** 2))
  return 0.17 + 0.13 * noise2(x * 0.7 + 3, z * 0.7) + 0.16 * ridge + 0.09 * smoothstep(1.2, 3.1, Math.abs(z - Z_MID)) * noise2(x * 1.3, z * 1.3 + 9)
}

/** Cross-section of the snow at x: up one slope, over the ridge, down the other, round the lip, and back under */
function snowRing(x: number, scale: number): Ring {
  const ring: Ring = []
  const [N, A] = [14, 6]
  for (const dir of [-1, 1]) {
    const edge = dir > 0 ? SOUTH_EDGE + LIP : NORTH_EDGE - LIP
    const side: Ring = []
    for (let i = 0; i <= N; i++) {
      const z = Z_MID + (edge - Z_MID) * (i / N) ** 0.9
      side.push([z, roofY(z) + depth(x, z) * scale])
    }
    // Round the lip: a half circle from the top of the snow down to the roof's line
    const [zt, yt] = side[N]
    const yb = roofY(edge) - 0.005
    const r = (yt - yb) / 2
    for (let a = 1; a < A; a++) {
      const phi = (a / A) * Math.PI
      side.push([zt - dir * r * 0.4 + dir * Math.sin(phi) * r * 1.4, (yt + yb) / 2 + Math.cos(phi) * r])
    }
    side.push([edge - dir * r * 0.4, yb])
    // Under the sheet, back to the ridge
    for (let i = 1; i <= 4; i++) side.push([edge + (Z_MID - edge) * (i / 5), roofY(edge + (Z_MID - edge) * (i / 5)) - 0.012])
    ring.push(...(dir < 0 ? side : side.reverse()))
  }
  return ring
}

/** The roof's whole coat of snow as one skin, lofted along x with rounded ends */
export function roofSnow(): THREE.BufferGeometry {
  const [M, XE, R] = [38, X_OUT + OVERHANG - 0.06, 0.28]
  const sections: Ring[] = []
  const xs: number[] = []
  for (let k = 0; k <= M; k++) {
    const x = XE * Math.sin((k / M - 0.5) * Math.PI)
    const t = Math.max(0, (Math.abs(x) - (XE - R)) / R)
    xs.push(x)
    sections.push(snowRing(x, Math.sqrt(Math.max(0, 1 - t * t))))
  }
  const per = sections[0].length
  const pos = sections.flatMap((ring, k) => ring.flatMap(([z, y]) => [xs[k], y, z]))
  const index: number[] = []
  for (let k = 0; k < M; k++) {
    for (let i = 0; i < per; i++) {
      const [a, b] = [k * per + i, k * per + ((i + 1) % per)]
      index.push(a, a + per, b, b, a + per, b + per)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Icicles hanging from both eaves, in clumps where the gutter would have been */
export function icicleParts(): Part[] {
  const random = seededRandom(77)
  return sleek([SOUTH_EDGE + LIP * 0.6, NORTH_EDGE - LIP * 0.6].flatMap((z) =>
    Array.from({ length: 38 }, (_, i): Part => {
      const clump = Math.sin(i * 1.7) * 0.5 + 0.5
      const len = 0.08 + clump * clump * 0.5 * random() + random() * 0.08
      const r = 0.012 + len * 0.045
      return { shape: rod(0.002, len, 6, r), color: '#c4dcf0', at: [-3.55 + (i / 37) * 7.1 + (random() - 0.5) * 0.12, roofY(z) - len / 2 - 0.02, z + (random() - 0.5) * 0.05], turn: [(random() - 0.5) * 0.1, 0, (random() - 0.5) * 0.1] }
    })
  ))
}
