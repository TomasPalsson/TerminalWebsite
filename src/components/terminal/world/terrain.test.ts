import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { clampToWorld } from './colliders'
import { PLACES, SEA_LEVEL, WORLD_RADIUS, YARD, groundAt, levelOf, placeAt, shoreAt, slopeAt, type PlaceId } from './terrain'

const ids = Object.keys(PLACES) as PlaceId[]

describe('the land', () => {
  it('is level and dry at every place', () => {
    ids.forEach((id) => {
      const { x, z, r } = PLACES[id]
      const level = levelOf(id)
      if (id !== 'pier') expect(level, id).toBeGreaterThan(SEA_LEVEL + 0.5)
      for (let a = 0; a < 6.3; a += 0.7) expect(Math.abs(groundAt(x + Math.cos(a) * r * 0.7, z + Math.sin(a) * r * 0.7) - level), id).toBeLessThan(0.45)
    })
  })

  it('has no cliffs a walker could not take', () => {
    for (let x = -110; x <= 110; x += 3) for (let z = -35; z <= 110; z += 3) {
      if (Math.hypot(x, z) > WORLD_RADIUS - 20) continue
      const [dx, dz] = slopeAt(x, z)
      expect(Math.hypot(dx, dz), `${x},${z}`).toBeLessThan(1.9)
    }
  })

  it('stands at the cabin door and sinks under the fjord', () => {
    expect(groundAt(0, 6)).toBeCloseTo(YARD, 1)
    expect(groundAt(10, shoreAt(10) - 20)).toBeLessThan(SEA_LEVEL - 2)
  })

  it('knows where you are', () => {
    expect(placeAt(PLACES.farm.x + 2, PLACES.farm.z)).toBe('farm')
    expect(placeAt(-40, 40)).toBeNull()
  })

  it('lets you walk everywhere but into the sea or off the edge', () => {
    const walk = (dx: number, dz: number) => {
      const p = new THREE.Vector3(0, 0, 14)
      for (let i = 0; i < 4000; i++) {
        const before = p.clone()
        p.x += dx * 0.06
        p.z += dz * 0.06
        clampToWorld(p, before)
      }
      return p
    }
    for (let a = 0; a < 6.3; a += 0.4) {
      const p = walk(Math.cos(a), Math.sin(a))
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(WORLD_RADIUS)
      expect(groundAt(p.x, p.z)).toBeGreaterThan(SEA_LEVEL - 1)
    }
  })
})
