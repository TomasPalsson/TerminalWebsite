import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { PLACES, SEA_LEVEL, groundAt } from '../terrain'
import { TRUNKS } from './elfRockTrees'
import { LADS } from './yuleCalendar'
import { CIRCLE, TOO_NEAR, UNSEEN_NEAR, BACK, gathered, gatheredPose, gathering, ring, stillThere } from './yuleGathering'
import { CHANNELS } from './yulePose'
import { yuleTier } from './yuleTier'

const day = (month: number, date: number) => new Date(2026, month, date, 20)
/** The birches by the elf rock, where they stand in the world (as ElfRock.tsx turns its village) */
const YAW = -Math.PI * 0.75
const trees = TRUNKS.map(([x, z]) => ({ x: PLACES.elfrock.x + x * Math.cos(YAW) + z * Math.sin(YAW), z: PLACES.elfrock.z - x * Math.sin(YAW) + z * Math.cos(YAW) }))

describe('the lads by the elf rock', () => {
  it('are everyone in the valley but the one at his mischief', () => {
    expect(gathered(day(11, 12))).toEqual([])
    expect(gathered(day(11, 18))).toEqual(LADS.slice(0, 6))
    expect(gathered(day(11, 24))).toEqual(LADS.slice(0, 12))
    // Christmas Day: Stekkjarstaur is about, on his way home; the twelve others are still here
    expect(gathered(day(11, 25))).toEqual(LADS.slice(1))
    expect(gathered(day(0, 5))).toEqual(['Kertasníkir'])
    expect(gathered(day(0, 6))).toEqual([])
    expect(gathered(day(6, 1))).toEqual([])
  })

  it('stand on dry ground round their embers, clear of the rock and its birches, not on a steep bank', () => {
    const places = ring([...LADS])
    expect(places).toHaveLength(13)
    for (const place of places) {
      expect(Math.hypot(place.x - PLACES.elfrock.x, place.z - PLACES.elfrock.z), place.lad).toBeGreaterThan(3)
      for (const tree of trees) expect(Math.hypot(place.x - tree.x, place.z - tree.z), place.lad).toBeGreaterThan(0.6)
      expect(groundAt(place.x, place.z)).toBeGreaterThan(SEA_LEVEL + 1)
      expect(Math.abs(groundAt(place.x, place.z) - groundAt(CIRCLE.x, CIRCLE.z))).toBeLessThan(0.7)
      // Each faces the middle, give or take a look aside
      const toMiddle = Math.atan2(CIRCLE.x - place.x, CIRCLE.z - place.z)
      expect(Math.abs(Math.atan2(Math.sin(place.facing - toMiddle), Math.cos(place.facing - toMiddle)))).toBeLessThan(0.3)
    }
    for (let i = 0; i < places.length; i++) for (let k = i + 1; k < places.length; k++) expect(Math.hypot(places[i].x - places[k].x, places[i].z - places[k].z)).toBeGreaterThan(0.5)
  })

  it('give every one of them a pose that is all numbers', () => {
    LADS.forEach((lad, i) => {
      const pose = gatheredPose(lad, i)
      for (const name of CHANNELS) expect(Number.isFinite(pose[name]), `${lad} ${name}`).toBe(true)
    })
  })

  it('are baked into one plain mesh with their feet in the snow, few triangles each', () => {
    const lads = gathered(day(11, 24))
    const shape = gathering(lads, 12, new THREE.MeshStandardMaterial())!
    expect(shape.attributes.skinIndex).toBeUndefined()
    const position = shape.attributes.position
    const tris = position.count / 3
    expect(tris / 12).toBeLessThan(3100)
    let [low, high] = [Infinity, -Infinity]
    for (let i = 0; i < position.count; i++) {
      expect(Number.isFinite(position.getY(i))).toBe(true)
      low = Math.min(low, position.getY(i))
      high = Math.max(high, position.getY(i))
    }
    // Nobody sinks to the knees or floats: the lowest sole is near the snow, the tallest cap a lad's height up
    const under = Math.min(...ring(lads).map((p) => groundAt(p.x, p.z) - groundAt(CIRCLE.x, CIRCLE.z)))
    expect(low).toBeGreaterThan(under - 0.12)
    expect(low).toBeLessThan(under + 0.05)
    expect(high).toBeLessThan(1.7)
    expect(shape.boundingSphere!.radius).toBeLessThan(4)
    expect(gathering([], 12, new THREE.MeshStandardMaterial())).toBeNull()
    expect(gathering(lads, 3, new THREE.MeshStandardMaterial())!.attributes.position.count).toBeLessThan(position.count / 3)
  })

  it('are gone when somebody comes on them unseen or walks in among them, and back only when unseen and well away', () => {
    expect(stillThere(true, 40, true)).toBe(true)
    expect(stillThere(true, 10, true)).toBe(true)
    expect(stillThere(true, UNSEEN_NEAR - 1, false)).toBe(false)
    expect(stillThere(true, TOO_NEAR - 1, true)).toBe(false)
    expect(stillThere(false, 20, false)).toBe(false)
    expect(stillThere(false, BACK + 1, true)).toBe(false)
    expect(stillThere(false, BACK + 1, false)).toBe(true)
  })

  it('are fewer on devices to be spared', () => {
    expect(yuleTier('high').gathered).toBe(12)
    expect(yuleTier('low').gathered).toBeLessThan(yuleTier('medium').gathered)
    expect(yuleTier('minimal').gathered).toBeLessThan(yuleTier('low').gathered)
    expect(yuleTier('minimal').gathered).toBeGreaterThan(0)
    expect(yuleTier('high').coarse).toBe(false)
    expect(yuleTier('minimal').coarse).toBe(true)
  })
})
