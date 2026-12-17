import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { candleParts, candlesOn, duckParts, flameGeometry, screenParts, sundryParts } from './springProps'
import { snowParts, stoneGeometry } from './springGeo'
import { PUFFS, steamGeometry } from './springSteam'
import { apart, outerStones, poolRadius, ringStones, CENTER, GROUND, SEAT, STEPS, stepDecks, stoneSolids, WATER } from './springShape'
import { createWater, waterSheet } from './springWater'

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
    const candles = candlesOn()
    const stone = tris(stoneGeometry())
    const rough = tris(mergeParts([...snowParts(), ...screenParts(), ...sundryParts(), ...candleParts(candles)]))
    const rest = tris(mergeParts(duckParts())) + tris(flameGeometry(candles)) + tris(waterSheet(0)) + PUFFS * 2
    expect(stone + rough + rest).toBeLessThan(50000)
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
