import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { groundAt } from '../terrain'
import { layoutWood } from './woodLayout'
import { berth, clearWay, crownsOf, plainRise, wayAt, type Crown } from './woodOwlWay'

const FROM = { x: 0, y: 3, z: 0, face: 0 }
const TO = { x: 0, y: 4, z: 16, face: 0 }
const spot = new THREE.Vector3()
const spruce = (x: number, z: number, top = 9): Crown => ({ x, z, foot: 0, top, reach: 2 })

describe('the owl\u2019s way between trees', () => {
  it('flies the plain arch when nothing stands in it', () => {
    expect(clearWay(FROM, TO, [spruce(9, 8)], spot)).toEqual({ rise: plainRise(FROM, TO), bow: 0 })
  })

  it('starts on the one perch and ends on the other whatever the way, and bows to its left', () => {
    const way = { rise: 4, bow: 3 }
    expect(wayAt(FROM, TO, way, 0, spot).toArray()).toEqual([0, 3, 0])
    wayAt(FROM, TO, way, 1, spot)
    expect(spot.distanceTo(new THREE.Vector3(0, 4, 16))).toBeLessThan(1e-9)
    // Flying towards +z its left is +x
    expect(wayAt(FROM, TO, way, 0.5, spot).x).toBeCloseTo(3, 6)
  })

  it('goes round or over a spruce that stands in the line, with air to spare', () => {
    const crowns = [spruce(0.3, 8)]
    expect(berth(FROM, TO, { rise: plainRise(FROM, TO), bow: 0 }, crowns, spot)).toBeLessThan(0)
    const way = clearWay(FROM, TO, crowns, spot)
    expect(berth(FROM, TO, way, crowns, spot)).toBeGreaterThan(1)
  })

  it('goes over a low one and round a tall one', () => {
    expect(clearWay(FROM, TO, [spruce(0, 8, 4.5)], spot).bow).toBe(0)
    expect(clearWay(FROM, TO, [spruce(0, 8, 14)], spot).bow).not.toBe(0)
  })

  it('clears every spruce of the real wood between any two of its perches', () => {
    const layout = layoutWood()
    const crowns = crownsOf(layout.trees, groundAt)
    expect(layout.perches.length).toBeGreaterThan(1)
    for (const from of layout.perches) {
      for (const to of layout.perches) {
        if (from === to) continue
        expect(berth(from, to, clearWay(from, to, crowns, spot), crowns, spot)).toBeGreaterThan(1)
        expect(Math.abs(clearWay(from, to, crowns, spot).bow)).toBeLessThan(5)
      }
    }
  })
})
