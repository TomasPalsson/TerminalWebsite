import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { coverSpots } from '../groundCoverSpots'
import { SIGHTS } from '../sights'
import { PLACES, SEA_LEVEL, WORLD_RADIUS, groundAt, shoreAt } from '../terrain'
import { columnParts, roofAt } from './fossColumns'
import { iceGeometry } from './fossIce'
import { BROOK, DECKS, FALL, LEDGE, LIP, OUTFLOW, POOL, SIGN, SILL, SOLIDS, TOP, atFoss, bedAt, cliffAt, cragAt, faceLine, fallAt, inRock, rimLine } from './fossLayout'
import { CLUMP, DROP, MIST, PUFFS, mistGeometry, thin } from './fossMist'
import { fossGeometry } from './fossRock'
import { nameParts } from './fossSign'
import { BOIL, CURTAIN, RUN, STILL, STRUCK, waterGeometry } from './fossWater'
import { dry } from './foxBrain'
import { clearAir } from './ptarmigansGround'
import { LAND } from './reindeerGround'

const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3

/** Walks a straight line the way the walker is pushed out of solids, and says where it ended */
function walk(from: [number, number], to: [number, number]): { x: number; z: number } {
  const p = { x: from[0], z: from[1] }
  const long = Math.hypot(to[0] - from[0], to[1] - from[1])
  for (let i = 0; i < long / 0.05; i++) {
    p.x += ((to[0] - from[0]) / long) * 0.05
    p.z += ((to[1] - from[1]) / long) * 0.05
    for (const solid of SOLIDS) {
      if (!('r' in solid)) continue
      const d = Math.hypot(p.x - solid.x, p.z - solid.z)
      if (d < solid.r + 0.35) [p.x, p.z] = [solid.x + ((p.x - solid.x) / d) * (solid.r + 0.35), solid.z + ((p.z - solid.z) / d) * (solid.r + 0.35)]
    }
  }
  return p
}

describe('where the waterfall stands', () => {
  it('is on the map as a sight, inside the world and clear of every place', () => {
    expect(SIGHTS.some((s) => s.name === 'Waterfall' && s.x === LIP.x && s.z === LIP.z)).toBe(true)
    expect(Math.hypot(LIP.x, LIP.z)).toBeLessThan(WORLD_RADIUS - 24)
    for (const place of Object.values(PLACES)) expect(Math.hypot(place.x - LIP.x, place.z - LIP.z)).toBeGreaterThan(place.r + 15)
  })

  it('is a horseshoe of rock that is highest round the fall and runs out into the hill at both ends', () => {
    const tall = faceLine(40).map(cliffAt)
    expect(Math.max(...tall)).toBeGreaterThan(5)
    expect(Math.max(...tall)).toBeLessThan(9)
    // Far out to either side the lava is under the land: no wall end stands free
    for (const x of [LIP.x - 19, LIP.x + 19]) for (let z = LIP.z - 6; z < LIP.z + 12; z += 1.5) expect(cragAt(x, z)).toBeLessThan(groundAt(x, z) + 0.3)
    // The rim hangs out over the foot of the wall behind the fall
    const [rim, face] = [rimLine(40), faceLine(40)]
    expect(face[20][1] - rim[20][1]).toBeGreaterThan(2)
    expect(roofAt(LIP.x, LIP.z + 1.5) - LEDGE.y).toBeGreaterThan(2.2)
  })

  it('drops eight metres clear of the wall into a hollow that holds its pool above the sea', () => {
    expect(TOP - POOL.y).toBeGreaterThan(7.5)
    expect(FALL).toBeGreaterThan(1.2)
    expect(fallAt(FALL, 0)[1]).toBeCloseTo(POOL.y, 5)
    expect(Math.hypot(STRUCK.x - POOL.x, STRUCK.z - POOL.z)).toBeLessThan(POOL.r - 1)
    expect(groundAt(STRUCK.x, STRUCK.z)).toBeLessThan(POOL.y - 0.15)
    expect(POOL.y).toBeGreaterThan(SEA_LEVEL + 0.5)
  })

  it('has a brook that winds down to the lip without ever running uphill, and braids out of the pool to the sea', () => {
    const beds = BROOK.map(([, z]) => bedAt(z))
    beds.forEach((h, n) => n && expect(h).toBeLessThanOrEqual(beds[n - 1] + 1e-6))
    expect(BROOK[BROOK.length - 1][1]).toBeCloseTo(LIP.z, 0)
    // It winds: its points do not lie on one line
    const xs = BROOK.map(([x]) => x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2)
    expect(OUTFLOW.length).toBeGreaterThan(1)
    for (const strand of OUTFLOW) {
      const [x, z] = strand[strand.length - 1]
      expect(z).toBeLessThan(shoreAt(x) + 1.5)
      expect(groundAt(x, z)).toBeLessThan(groundAt(strand[0][0], strand[0][1]) + 0.05)
    }
    for (const [sx, sz] of SILL) expect(groundAt(sx, sz)).toBeLessThan(POOL.y + 0.9)
  })

  it('lets the walker along the ledge behind the water, and nowhere into the rock', () => {
    const z = (LEDGE.from + LEDGE.to) / 2
    const through = walk([LEDGE.x - LEDGE.half, z], [LEDGE.x + LEDGE.half, z])
    expect(through.x).toBeGreaterThan(LEDGE.x + LEDGE.half - 0.4)
    expect(Math.abs(through.z - z)).toBeLessThan(0.6)
    // The ledge is a floor, a step up from the ground under it and with headroom under the cap
    const main = DECKS[0]
    expect(main.top).toBeCloseTo(LEDGE.y, 5)
    expect(LEDGE.y).toBeGreaterThan(groundAt(LIP.x, z) - 0.05)
    expect(LEDGE.to - LEDGE.from).toBeGreaterThan(1.8)
    // Behind the water, not in it
    expect(LEDGE.from - fallAt(FALL, 0)[2]).toBeGreaterThan(1)
    // From the hill behind and from the beach nobody gets deep into the stone
    for (let x = LIP.x - 12; x <= LIP.x + 12; x += 1.5) {
      for (const end of [walk([x, LIP.z + 16], [x, LIP.z + 2]), walk([x, LIP.z - 9], [x, LIP.z + 6])]) expect(inRock(end.x, end.z, 1.6), `${end.x.toFixed(1)}, ${end.z.toFixed(1)}`).toBe(false)
    }
  })

  it('is left alone by fox, reindeer, ptarmigan and grass, which all have the land round it', () => {
    const spots: [number, number][] = [[LIP.x, LIP.z + 2], [POOL.x, POOL.z], [LIP.x + 5, LIP.z + 3], [POOL.x, POOL.z - 3]]
    for (const [x, z] of spots) {
      expect(atFoss(x, z)).toBe(true)
      expect(dry(groundAt, x, z)).toBe(false)
      expect(LAND.open(x, z)).toBe(false)
      expect(clearAir(x, z)).toBe(false)
    }
    expect(atFoss(LIP.x + 30, LIP.z)).toBe(false)
    expect(atFoss(LIP.x, LIP.z + 40)).toBe(false)
    expect(dry(groundAt, LIP.x + 30, LIP.z + 14)).toBe(true)
    expect(coverSpots().some((s) => atFoss(s.x, s.z))).toBe(false)
    expect(atFoss(SIGN.x, SIGN.z, 0)).toBe(false)
  })
})

describe('what the waterfall is built of', () => {
  const stone = [new THREE.IcosahedronGeometry(1, 1)]

  it('is one shape within its share of triangles, whose far part comes first', () => {
    const g = fossGeometry(stone)
    expect(triangles(g)).toBeLessThan(19500)
    const far = g.userData.far as number
    expect(far % 3).toBe(0)
    expect(far).toBeGreaterThan(1500)
    expect(far).toBeLessThan(g.attributes.position.count * 0.6)
    const fine = g.attributes.aFine
    for (let i = 0; i < far; i += 97) expect(fine.getX(i)).toBe(0)
    for (let i = far; i < fine.count; i += 97) expect(fine.getX(i)).toBe(1)
    const ball = g.boundingSphere as THREE.Sphere
    expect(ball.radius > 10 && ball.radius < 34).toBe(true)
    expect(Math.hypot(ball.center.x - LIP.x, ball.center.z - LIP.z)).toBeLessThan(12)
  })

  it('has columns of uneven length hanging under the cap, and stumps on the ledge', () => {
    const { wall, stumps } = columnParts()
    expect(wall.length).toBeGreaterThan(150)
    expect(stumps.length).toBeGreaterThan(10)
  })

  it('has snow on top and wet, bare stone round the fall', () => {
    const g = fossGeometry(stone)
    const { position: p, normal: n, aCoat: coat } = g.attributes
    let [snowy, wet] = [0, 0]
    for (let i = 0; i < p.count; i++) {
      const near = Math.hypot(p.getX(i) - LIP.x, p.getZ(i) - LIP.z - 1.5) < 2 && p.getY(i) < TOP - 1.5
      if (near && coat.getZ(i) > 0.7) wet++
      if (p.getY(i) >= TOP - 0.3 && n.getY(i) > 0.9 && coat.getY(i) > 0.8) snowy++
    }
    expect(wet).toBeGreaterThan(50)
    expect(snowy).toBeGreaterThan(200)
  })

  it('hangs its ice either side of the water, none above the rock and none far into the ground', () => {
    const g = iceGeometry()
    expect(triangles(g)).toBeLessThan(6000)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      expect(y).toBeLessThan(TOP + 0.6)
      expect(y).toBeGreaterThan(Math.min(groundAt(x, z), POOL.y) - 0.8)
    }
    expect((g.boundingSphere as THREE.Sphere).radius).toBeLessThan(16)
  })

  it('draws its water as one sheet: brook, fall, pool and the boil where the fall strikes', () => {
    const g = waterGeometry()
    expect(triangles(g)).toBeLessThan(3200)
    const { position: p, aFlow: flow } = g.attributes
    const kinds = new Set<number>()
    for (let i = 0; i < p.count; i++) {
      kinds.add(flow.getZ(i))
      if (flow.getZ(i) !== CURTAIN) continue
      expect(p.getY(i)).toBeGreaterThan(POOL.y - 0.6)
      expect(p.getY(i)).toBeLessThanOrEqual(TOP + 0.2)
      expect(p.getZ(i)).toBeLessThan(LIP.z + 0.3)
    }
    expect([...kinds].sort()).toEqual([RUN, CURTAIN, STILL, BOIL])
  })

  it('throws up less mist on a graphics card that has to be spared, and what is left is all mist', () => {
    const cloud = mistGeometry()
    thin(cloud, 'minimal')
    expect(cloud.instanceCount).toBe(PUFFS.minimal)
    const kinds = Array.from(cloud.attributes.aKind.array as Float32Array)
    expect(kinds.slice(0, PUFFS.minimal).every((k) => k === MIST)).toBe(true)
    expect(kinds.includes(DROP) && kinds.includes(CLUMP)).toBe(true)
    thin(cloud, 'high')
    expect(cloud.instanceCount).toBe(PUFFS.high)
    expect(PUFFS.low).toBeLessThan(PUFFS.high / 2)
  })

  it('has a name board on a post, cheap enough to be one of the five things drawn', () => {
    const parts = nameParts(0.4)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.length).toBeLessThan(12)
  })
})
