import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { groundAt, noise2, smoothstep } from '../terrain'
import { made } from './farmSurface'
import { roofAt } from './fossColumns'
import { BROOK, CAP, LIP, capped, cragAt, faceLine, fromBrook, inOpen, inward, rimLine, topAt, type Spot } from './fossLayout'

/**
 * The lava itself, as it lies on the hillside under its snow: the top of it as a web of squares that goes under
 * the land wherever the land is higher, the edge of the cap rock round the horseshoe with a roll of snow hanging
 * over it, the roof of the overhang, and the banks of snow the brook runs between further up the hill.
 */

const [CAPROCK, DARK, SNOW] = ['#4b4e55', '#24262b', '#dfe9f5']
/** The squares of the web are this wide, and it reaches this far round the lip: [west, east, seaward, inland] */
const CELL = 0.6
const REACH = [15.6, 13.8, 6.6, 13.8] as const
/** How many spots the rim is walked in */
const ROUND = 64

function meshed(at: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** The top of the lava: left out where the land covers it, and inside the horseshoe */
export function topShape(): THREE.BufferGeometry {
  const [across, deep] = [Math.round((REACH[0] + REACH[1]) / CELL), Math.round((REACH[2] + REACH[3]) / CELL)]
  const at: number[] = []
  const shown: boolean[] = []
  for (let j = 0; j <= deep; j++) {
    for (let i = 0; i <= across; i++) {
      const [x, z] = [LIP.x - REACH[0] + i * CELL, LIP.z - REACH[2] + j * CELL]
      const [rock, land] = [cragAt(x, z), groundAt(x, z)]
      at.push(x, Math.max(rock, land - 0.35), z)
      shown.push(rock > land - 0.05 && !inOpen(x, z))
    }
  }
  const index: number[] = []
  for (let j = 0; j < deep; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i
      const corners = [a, a + 1, a + across + 1, a + across + 2]
      // A square with a corner in the horseshoe is left to the rim's own strip; one wholly under the land to the land
      if (corners.some((c) => inOpen(at[c * 3], at[c * 3 + 2])) || !corners.some((c) => shown[c])) continue
      index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2)
    }
  }
  return meshed(at, index)
}

/**
 * A band that runs round the rim: each `row` is [how far back into the rock, how far below the top there], joined
 * to the next. `thin` rows are of the cap rock and go with it where it has broken away.
 */
function band(rows: [number, number][], seed: number, thin = false): THREE.BufferGeometry {
  const line = rimLine(ROUND)
  const at: number[] = []
  line.forEach((spot, n) => {
    const [ix, iz] = inward(line, n)
    rows.forEach(([back, down], r) => {
      // The rock is rough and no two metres of it stand alike; its first and last rows are left true
      const rough = r > 0 && r < rows.length - 1 ? (noise2(n * 0.7 + seed, r * 3.1) - 0.5) * 0.2 : 0
      const [x, z] = [spot[0] + ix * (back + rough), spot[1] + iz * (back + rough)]
      // Where the brook goes over the edge the snow stands back from the water
      const dip = thin ? 0 : 0.16 * smoothstep(1.9, 1.2, fromBrook(spot[0], spot[1]))
      at.push(x, (back > 0.3 ? cragAt(x, z) : cragAt(spot[0], spot[1])) - (down - rough * 0.3) * (thin ? capped(spot[1]) : 1) - dip, z)
    })
  })
  const index: number[] = []
  for (let n = 0; n + 1 < line.length; n++) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const a = n * rows.length + r
      index.push(a, a + rows.length, a + 1, a + 1, a + rows.length, a + rows.length + 1)
    }
  }
  return meshed(at, index)
}

/** The roof of the overhang: from the cap's edge back to the wall, seen from below between the hanging columns */
function roofShape(): THREE.BufferGeometry {
  const [rim, face] = [rimLine(ROUND), faceLine(ROUND)]
  const at: number[] = []
  rim.forEach(([x, z], n) => at.push(x, roofAt(x, z), z, face[n][0], roofAt(x, z) + 0.1, face[n][1]))
  const index: number[] = []
  for (let n = 0; n + 1 < rim.length; n++) index.push(n * 2, n * 2 + 2, n * 2 + 1, n * 2 + 2, n * 2 + 3, n * 2 + 1)
  return meshed(at, index)
}

/** One bank of the brook: a low roll of drifted snow along its `side`, as far down as the lava's own bed takes over */
function bankShape(side: number): THREE.BufferGeometry {
  const rows: [number, number][] = [[1.25, -0.12], [0.75, 0.2], [0.4, 0.24], [0.12, 0.16], [0, -0.06]]
  const knots: Spot[] = []
  for (let n = 0; n + 1 < BROOK.length; n++) {
    for (let k = 0; k < 4; k++) knots.push([BROOK[n][0] + ((BROOK[n + 1][0] - BROOK[n][0]) * k) / 4, BROOK[n][1] + ((BROOK[n + 1][1] - BROOK[n][1]) * k) / 4])
  }
  const course = knots.filter(([, z]) => z > LIP.z + 6)
  const at: number[] = []
  course.forEach(([x, z], n) => {
    const [ix, iz] = inward(course, n)
    const half = 0.25 + 0.5 * Math.min(1, n / course.length)
    rows.forEach(([out, up]) => {
      const off = side * (half + out * (0.8 + 0.4 * noise2(n * 0.9, side * 5 + out)))
      const [px, pz] = [x + ix * off, z + iz * off]
      at.push(px, topAt(px, pz) + up * Math.min(1, n / 3), pz)
    })
  })
  const index: number[] = []
  for (let n = 0; n + 1 < course.length; n++) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const a = n * rows.length + r
      index.push(...(side < 0 ? [a, a + 1, a + rows.length, a + 1, a + rows.length + 1, a + rows.length] : [a, a + rows.length, a + 1, a + 1, a + rows.length, a + rows.length + 1]))
    }
  }
  return meshed(at, index)
}

/** All of it as parts. The top is rock: where snow lies on it is said afterwards, corner by corner (fossRock's `weather`). */
export function cragParts(): Part[] {
  return made('plain', [
    { shape: topShape(), color: CAPROCK },
    // The snow comes to the edge and hangs over it in a roll
    { shape: band([[1.4, -0.03], [0.5, -0.06], [0, -0.05], [-0.17, 0.02], [-0.2, 0.2], [-0.08, 0.3]], 3), color: SNOW },
    { shape: band([[-0.08, 0.3], [-0.14, 0.55], [-0.02, 0.85], [0.06, CAP]], 9, true), color: CAPROCK },
    { shape: roofShape(), color: DARK },
    ...[-1, 1].map((side) => ({ shape: bankShape(side), color: SNOW })),
  ])
}
