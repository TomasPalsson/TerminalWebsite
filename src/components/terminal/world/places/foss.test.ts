import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { clampToWorld } from '../colliders'
import { SIGHTS } from '../sights'
import { PLACES, SEA_LEVEL, WORLD_RADIUS, groundAt, shoreAt, slopeAt } from '../terrain'
import { iceGeometry } from './fossIce'
import { BROKEN, BROOK, FALL, LIP, OUTFLOW, POOL, SILL, SOLIDS, TOP, benchAt, cliffAt, edgeLine, faceLine, fallAt, inRock, underBench } from './fossLayout'
import { PUFFS, mistGeometry, thin } from './fossMist'
import { fossGeometry } from './fossRock'
import { CURTAIN, RUN, STILL, STRUCK, waterGeometry } from './fossWater'

const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3

describe('where the waterfall stands', () => {
  it('is on the map as a sight, inside the world and clear of every place', () => {
    expect(SIGHTS.some((s) => s.name === 'Waterfall' && s.x === LIP.x && s.z === LIP.z)).toBe(true)
    expect(Math.hypot(LIP.x, LIP.z)).toBeLessThan(WORLD_RADIUS - 24)
    for (const place of Object.values(PLACES)) expect(Math.hypot(place.x - LIP.x, place.z - LIP.z)).toBeGreaterThan(place.r + 15)
  })

  it('has a cliff that is highest at the fall and runs out into the hill at both ends', () => {
    const face = faceLine(0.8)
    const tall = face.map(cliffAt)
    expect(Math.max(...tall)).toBeGreaterThan(5)
    expect(Math.max(...tall)).toBeLessThan(7.5)
    expect(tall[0]).toBeLessThan(0.6)
    expect(tall[tall.length - 1]).toBeLessThan(0.6)
    // The cap's edge is always out beyond the foot of the columns, and right out over the hollow at the fall
    const edge = edgeLine(0.8)
    expect(Math.min(...edge.map(([, z]) => z))).toBeCloseTo(LIP.z, 1)
    expect(benchAt(LIP.x)).toBe(TOP)
    expect(benchAt(BROKEN + 4)).toBeLessThan(TOP - 3)
  })

  it('drops eight metres clear of the columns into a hollow that holds its pool above the sea', () => {
    expect(TOP - POOL.y).toBeGreaterThan(7.5)
    expect(FALL).toBeGreaterThan(1.2)
    expect(Math.hypot(STRUCK.x - POOL.x, STRUCK.z - POOL.z)).toBeLessThan(POOL.r - 1)
    expect(groundAt(STRUCK.x, STRUCK.z)).toBeLessThan(POOL.y - 0.15)
    expect(groundAt(POOL.x, POOL.z)).toBeGreaterThan(SEA_LEVEL + 0.1)
    expect(POOL.y).toBeGreaterThan(SEA_LEVEL + 0.5)
    // Behind the fall the ground is dry and the wall stands well back from the water: room to walk through
    const behind = LIP.z + 1.3
    expect(groundAt(LIP.x, behind)).toBeGreaterThan(POOL.y + 0.5)
    expect(inRock(LIP.x, behind)).toBe(false)
    expect(underBench(LIP.x, behind)).toBe(true)
    expect(Math.min(...faceLine(0.3).filter(([x]) => Math.abs(x - LIP.x) < 1.5).map(([, z]) => z)) - fallAt(0.5, 0)[2]).toBeGreaterThan(2.5)
    // The hollow is no cliff
    for (let a = 0; a < 6.3; a += 0.3) expect(Math.hypot(...slopeAt(POOL.x + Math.cos(a) * 2, POOL.z + Math.sin(a) * 2))).toBeLessThan(1.9)
  })

  it('has a brook that comes down the hill to the lip, and runs out of the pool downhill to the sea', () => {
    const heights = BROOK.map(([x, z]) => Math.max(groundAt(x, z), TOP))
    heights.forEach((h, n) => n && expect(h).toBeLessThanOrEqual(heights[n - 1] + 0.01))
    expect(heights[0]).toBeGreaterThan(TOP + 5)
    expect(BROOK[BROOK.length - 1][1]).toBeCloseTo(LIP.z, 0)
    const out = OUTFLOW.map(([x, z]) => groundAt(x, z))
    out.forEach((h, n) => n && expect(h).toBeLessThan(out[n - 1] + 0.05))
    const [x, z] = OUTFLOW[OUTFLOW.length - 1]
    expect(z).toBeLessThan(shoreAt(x) + 1.5)
    // The sill closes the hollow where the land does not: every stone of it lies on ground lower than the water
    for (const [sx, sz] of SILL) expect(groundAt(sx, sz)).toBeLessThan(POOL.y + 0.6)
  })

  it('cannot be walked into: not from the beach, not from the hill behind', () => {
    const walk = (from: [number, number], to: [number, number]) => {
      const p = new THREE.Vector3(from[0], 0, from[1])
      const before = new THREE.Vector3()
      const long = Math.hypot(to[0] - from[0], to[1] - from[1])
      for (let i = 0; i < long / 0.05; i++) {
        before.copy(p)
        p.x += ((to[0] - from[0]) / long) * 0.05
        p.z += ((to[1] - from[1]) / long) * 0.05
        for (const solid of SOLIDS) {
          if (!('r' in solid)) continue
          const d = Math.hypot(p.x - solid.x, p.z - solid.z)
          if (d < solid.r + 0.35) p.set(solid.x + ((p.x - solid.x) / d) * (solid.r + 0.35), 0, solid.z + ((p.z - solid.z) / d) * (solid.r + 0.35))
        }
        clampToWorld(p, before)
        expect(inRock(p.x, p.z) && groundAt(p.x, p.z) < benchAt(p.x) - 1.3, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(false)
      }
      return p
    }
    for (let x = -99; x <= -75; x += 1.5) {
      walk([x, -42], [x + 2, -14])
      walk([x, -13], [x - 2, -40])
      walk([-70, -40 + (x + 99) * 0.8], [-100, -36 + (x + 99) * 0.5])
    }
    // But through behind the fall, yes
    const through = walk([-90.5, -33.2], [-79.5, -33])
    expect(through.x).toBeGreaterThan(-81)
  })
})

describe('what the waterfall is built of', () => {
  const stone = [new THREE.IcosahedronGeometry(1, 1)]

  it('is a cliff in full for somebody near and in plain lengths from far off, each with real bounds', () => {
    const [fine, plain] = [fossGeometry(stone, true), fossGeometry(stone, false)]
    expect(triangles(fine)).toBeLessThan(42000)
    expect(triangles(plain)).toBeLessThan(triangles(fine) * 0.5)
    for (const g of [fine, plain]) {
      const ball = g.boundingSphere as THREE.Sphere
      expect(ball.radius > 10 && ball.radius < 22).toBe(true)
      expect(Math.hypot(ball.center.x - LIP.x, ball.center.z - LIP.z)).toBeLessThan(10)
    }
  })

  it('has snow on the bench and wet, bare stone round the fall', () => {
    const g = fossGeometry(stone, true)
    const { position: p, normal: n, aCoat: coat } = g.attributes
    let [snowy, wet] = [0, 0]
    for (let i = 0; i < p.count; i++) {
      const near = Math.hypot(p.getX(i) - LIP.x, p.getZ(i) - LIP.z + 1) < 1.5 && p.getY(i) < TOP - 0.5
      if (near) expect(coat.getY(i)).toBeLessThan(0.3)
      if (near && coat.getZ(i) > 0.7) wet++
      if (p.getY(i) >= TOP && n.getY(i) > 0.9 && coat.getY(i) > 0.8) snowy++
    }
    expect(wet).toBeGreaterThan(50)
    expect(snowy).toBeGreaterThan(200)
  })

  it('hangs its icicles from the cap either side of the water, none in it and none into the ground', () => {
    const g = iceGeometry()
    expect(triangles(g)).toBeLessThan(6000)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      expect(y).toBeLessThan(TOP)
      if (y > POOL.y + 1.2) expect(Math.abs(x - LIP.x)).toBeGreaterThan(1)
      expect(y).toBeGreaterThan(Math.max(groundAt(x, z), POOL.y) - 0.3)
    }
    expect((g.boundingSphere as THREE.Sphere).radius).toBeLessThan(9)
  })

  it('draws its water as one sheet: brook, fall and pool, the fall along the way water falls', () => {
    const g = waterGeometry()
    expect(triangles(g)).toBeLessThan(2000)
    const { position: p, aFlow: flow } = g.attributes
    const kinds = new Set<number>()
    for (let i = 0; i < p.count; i++) {
      kinds.add(flow.getZ(i))
      if (flow.getZ(i) !== CURTAIN) continue
      expect(p.getY(i)).toBeGreaterThan(POOL.y - 0.6)
      expect(p.getY(i)).toBeLessThanOrEqual(TOP + 0.03)
      expect(p.getZ(i)).toBeLessThan(LIP.z)
    }
    expect([...kinds].sort()).toEqual([RUN, CURTAIN, STILL])
    expect(fallAt(FALL, 0)[1]).toBeCloseTo(POOL.y, 5)
  })

  it('throws up less mist on a graphics card that has to be spared, and its first puffs are all mist', () => {
    const cloud = mistGeometry()
    thin(cloud, 'minimal')
    expect(cloud.instanceCount).toBe(PUFFS.minimal)
    expect(Array.from(cloud.attributes.aKind.array as Float32Array).slice(0, PUFFS.minimal).every((k) => k === 0)).toBe(true)
    thin(cloud, 'high')
    expect(cloud.instanceCount).toBe(PUFFS.high)
    expect(PUFFS.low).toBeLessThan(PUFFS.high / 2)
  })
})
