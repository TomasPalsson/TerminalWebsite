import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { SEAT_ANGLES, crackleGain, fireState, flareEnvelope, flicker, HEARD, nextCrackleDelay, panOf, seatAt, steamLevel } from './campfireMath'
import { staticParts, solidsAround } from './campfireSet'
import { coalsGeometry, sparkGeometry, AMBIENT_SPARKS, BURST_SPARKS } from './campfireEmbers'
import { flameGeometry } from './campfireFlame'
import { smokeGeometry, SMOKE_PUFFS, STEAM_PUFFS } from './campfireSmoke'

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3

describe('crackle', () => {
  it('is loudest close and silent from 14 m on', () => {
    expect(crackleGain(0)).toBe(1)
    expect(crackleGain(3)).toBeGreaterThan(crackleGain(8))
    expect(crackleGain(HEARD - 0.01)).toBeLessThan(0.001)
    expect(crackleGain(HEARD)).toBe(0)
    expect(crackleGain(40)).toBe(0)
    expect(crackleGain(Number.NaN)).toBe(0)
  })

  it('comes at uneven but bounded intervals', () => {
    expect(nextCrackleDelay(0)).toBeGreaterThan(0.4)
    expect(nextCrackleDelay(1)).toBeLessThan(6.5)
    expect(nextCrackleDelay(0.9)).toBeGreaterThan(nextCrackleDelay(0.3))
  })

  it('comes from the side it is on', () => {
    // Facing north (yaw 0), a fire to the east is on the right
    expect(panOf(5, 0, 0)).toBeGreaterThan(0.5)
    expect(panOf(-5, 0, 0)).toBeLessThan(-0.5)
    expect(Math.abs(panOf(0, -5, 0))).toBeLessThan(0.01)
    // Turned to face east (yaw -90 degrees), the same fire is straight ahead
    expect(Math.abs(panOf(5, 0, -Math.PI / 2))).toBeLessThan(0.01)
    expect(panOf(0.1, 0.1, 0)).toBe(0)
  })
})

describe('the flames', () => {
  it('flicker without going out or blowing out', () => {
    for (let t = 0; t < 60; t += 0.037) {
      expect(flicker(t)).toBeGreaterThan(0.7)
      expect(flicker(t)).toBeLessThan(1.15)
    }
  })

  it('jump when fed and settle in a few seconds', () => {
    expect(flareEnvelope(-1)).toBe(0)
    expect(flareEnvelope(0.4)).toBeCloseTo(1, 5)
    expect(flareEnvelope(0.2)).toBeCloseTo(0.5, 5)
    expect(flareEnvelope(3)).toBeLessThan(0.6)
    expect(flareEnvelope(20)).toBeLessThan(0.02)
    expect(fireState.flareAt).toBeLessThan(0)
  })

  it('has a kettle that steams a little, then whistles, then calms', () => {
    expect(steamLevel(-5)).toBeGreaterThan(0.2)
    expect(steamLevel(1)).toBeGreaterThan(steamLevel(-5))
    expect(steamLevel(30)).toBeCloseTo(steamLevel(-5), 1)
  })
})

describe('the camp', () => {
  it('seats three logs on a ring that opens to the fjord, each facing the fire', () => {
    expect(SEAT_ANGLES).toHaveLength(3)
    for (let i = 0; i < 3; i++) {
      const { x, z } = seatAt(i)
      // South of the fire: the cabin side, with the fjord beyond the flames
      expect(z).toBeGreaterThan(0.3)
      expect(Math.hypot(x, z)).toBeGreaterThan(1.8)
      expect(Math.hypot(x, z)).toBeLessThan(2.4)
    }
  })

  it('blocks the way into the fire and onto the logs', () => {
    const solids = solidsAround(0, 0)
    expect(solids.length).toBeGreaterThanOrEqual(5)
    expect(solids.some((s) => 'r' in s && s.r > 0.9 && s.x === 0 && s.z === 0)).toBe(true)
  })

  it('stays inside the budget with its shadows', () => {
    const statics = tris(mergeParts(staticParts()))
    expect(statics).toBeLessThan(29000)
    expect(statics + tris(coalsGeometry()) + tris(flameGeometry())).toBeLessThan(33000)
  })
})

describe('the effects', () => {
  it('moves sparks by seed alone, on the GPU', () => {
    const g = sparkGeometry()
    expect(g.attributes.position.count).toBe(AMBIENT_SPARKS + BURST_SPARKS)
    expect(g.attributes.aSeed.count).toBe(AMBIENT_SPARKS + BURST_SPARKS)
    expect(g.attributes.aBurst.getX(AMBIENT_SPARKS - 1)).toBe(0)
    expect(g.attributes.aBurst.getX(AMBIENT_SPARKS)).toBe(1)
  })

  it('holds one fresh log back until it is fed', () => {
    const fresh = coalsGeometry().attributes.aNew
    let count = 0
    for (let i = 0; i < fresh.count; i++) count += fresh.getX(i)
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(fresh.count / 3)
  })

  it('draws smoke and steam as instances of one quad', () => {
    const g = smokeGeometry() as THREE.InstancedBufferGeometry
    expect(g.instanceCount).toBe(SMOKE_PUFFS + STEAM_PUFFS)
    expect(g.attributes.aKind.count).toBe(SMOKE_PUFFS + STEAM_PUFFS)
  })
})
