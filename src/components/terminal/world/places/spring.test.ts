import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { candleParts, candlesOn, duckParts, flameGeometry, screenParts, sundryParts } from './springProps'
import { groundHeight, meltEdge, stillGeometry } from './springGeo'
import { PUFFS, steamGeometry } from './springSteam'
import { apart, outerStones, poolRadius, ringStones, CENTER, GROUND, SEAT, STEPS, stepDecks, stoneSolids, WATER } from './springShape'
import { createWater, waterSheet } from './springWater'
import { KIND } from './stoneSurface'

/** Stand-ins for the scanned rocks, which the tests do not download: as many triangles each, welded and unwrapped as those are */
const ROCKS = [0.9, 1.3].map((tall) => {
  const g = new THREE.IcosahedronGeometry(1, 3).scale(1, tall, 1)
  g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
  return g
})
const still = () => stillGeometry(ROCKS, [...screenParts(), ...sundryParts(), ...candleParts(candlesOn())])

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3

describe('pool shape', () => {
  it('is about 4.5 m across and never pinches', () => {
    const radii = Array.from({ length: 90 }, (_, i) => poolRadius((i / 90) * Math.PI * 2))
    expect(Math.min(...radii)).toBeGreaterThan(1.9)
    expect(Math.max(...radii)).toBeLessThan(2.8)
    const across = poolRadius(0) + poolRadius(Math.PI)
    expect(across).toBeGreaterThan(3.8)
    expect(across).toBeLessThan(5.2)
  })

  it('seats the eyes 0.45 above the water, inside the pool', () => {
    expect(SEAT[1] - GROUND - WATER).toBeCloseTo(0.45)
    expect(SEAT[2] - CENTER.z).toBeLessThan(poolRadius(Math.PI / 2))
  })
})

describe('stones', () => {
  const ring = ringStones()
  it('leave the steps open and sit outside the water', () => {
    ring.forEach((s) => {
      expect(apart(s.a, STEPS)).toBeGreaterThan(0.4)
      expect(Math.hypot(s.x, s.z)).toBeGreaterThan(poolRadius(s.a))
    })
  })
  it('make only the large ones solid, and not every one', () => {
    const solids = stoneSolids(ring)
    expect(solids.length).toBeGreaterThan(3)
    expect(solids.length).toBeLessThan(ring.length / 2)
  })
  it('keeps outer stones clear of the steps', () => {
    outerStones().forEach((s) => expect(apart(s.a, STEPS)).toBeGreaterThan(0.5))
  })
  it('gives two steps above the water to stand on', () => {
    expect(stepDecks()).toHaveLength(2)
  })
})

describe('cost', () => {
  it('stays inside the triangle budget', () => {
    const rest = tris(mergeParts(duckParts())) + tris(flameGeometry(candlesOn())) + tris(waterSheet(0)) + PUFFS * 2
    expect(tris(still()) + rest).toBeLessThan(50000)
  })
  it('has one steam instance a puff', () => {
    expect(steamGeometry().instanceCount).toBe(PUFFS)
  })
})

describe('water', () => {
  it('sends rings out of four slots in turn', () => {
    const water = createWater(WATER)
    const slots = water.material.uniforms.uRip.value as THREE.Vector4[]
    for (let i = 0; i < 5; i++) water.ripple(i, -i)
    // The fifth touch has taken the first slot back
    expect(slots[0].x).toBe(4)
    expect(slots[1].x).toBe(1)
  })
})

describe('steam', () => {
  it('starts every puff over the water, never past the stones', () => {
    const at = steamGeometry().getAttribute('aA')
    for (let i = 0; i < at.count; i++) {
      const [x, z] = [at.getX(i), at.getY(i)]
      expect(Math.hypot(x, z)).toBeLessThan(poolRadius(Math.atan2(z, x)))
    }
  })
})

describe('what the ground and the stones are covered with', () => {
  it('keeps the ground bare as far as the warmth reaches, and further where the steps come in', () => {
    for (let a = -3; a < 3; a += 0.3) {
      expect(meltEdge(a)).toBeGreaterThan(0.55)
      expect(meltEdge(a)).toBeLessThan(2.3)
    }
    expect(meltEdge(STEPS)).toBeGreaterThan(meltEdge(STEPS + 1.5))
  })

  it('holds the water in with a rim higher than it stands, and sinks under the land at its edge', () => {
    for (let a = -3; a < 3; a += 0.5) {
      expect(groundHeight(0.12, a)).toBeGreaterThan(WATER)
      expect(groundHeight(0.9, a)).toBeLessThan(WATER)
      expect(groundHeight(3.6, a)).toBeLessThan(0)
    }
  })

  it('lays snow only beyond the melt, and wets the stone by the water', () => {
    const g = still()
    const { position, aCoat, aLook } = g.attributes
    let [snowed, wet] = [0, 0]
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)]
      const a = Math.atan2(z, x)
      const d = Math.hypot(x, z) - poolRadius(a)
      if (aCoat.getY(i) > 0.5) {
        snowed++
        expect(d).toBeGreaterThan(meltEdge(a) - 0.31)
      }
      if (aLook.getZ(i) === KIND.rock && d < 0.25) {
        wet++
        expect(aCoat.getZ(i)).toBeGreaterThan(0.9)
      }
    }
    expect(snowed).toBeGreaterThan(200)
    expect(wet).toBeGreaterThan(200)
  })

  it('gives every corner what the shader reads', () => {
    const g = still()
    for (const name of ['position', 'normal', 'color', 'aLook', 'aCoat']) expect(g.attributes[name].count).toBe(g.attributes.position.count)
    const kinds = new Set(Array.from({ length: g.attributes.aLook.count }, (_, i) => g.attributes.aLook.getZ(i)))
    expect(kinds.has(KIND.rock)).toBe(true)
    expect(kinds.has(KIND.cloth)).toBe(true)
  })
})
