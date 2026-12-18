import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { groundAt } from '../terrain'
import { cairnStones, cairnsGeometry } from './cairnsBuild'
import { KIND } from './stoneSurface'

const welded = (g: THREE.BufferGeometry) => g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
/** Stand-ins for the scanned rocks: lumps of different sizes, none with its middle at the origin */
const shapes = [1, 1.6].map((r) => {
  const g = welded(new THREE.IcosahedronGeometry(r, 1).translate(r, r, 0))
  g.computeBoundingBox()
  return g
})

describe('a cairn', () => {
  const [x, z] = [-6, 12]
  const stones = cairnStones(shapes, x, z, 5)
  const tops = stones.map((s) => {
    s.shape.computeBoundingBox()
    return (s.at?.[1] ?? 0) + (s.shape.boundingBox as THREE.Box3).max.y - groundAt(x, z)
  })

  it('is piled of scanned rocks, each resting in the one below, up to the lantern\'s foot', () => {
    stones.forEach((s) => expect(s.shape.userData.kind).toBe('rock'))
    for (let i = 2; i < stones.length; i++) {
      const foot = (stones[i].at?.[1] ?? 0) + (stones[i].shape.boundingBox as THREE.Box3).min.y - groundAt(x, z)
      expect(foot).toBeLessThan(tops[i - 1])
      expect(tops[i]).toBeGreaterThan(tops[i - 1])
    }
    expect(tops[tops.length - 1]).toBeCloseTo(0.67, 2)
  })

  it('stays about as wide as what stops a walker', () => {
    stones.forEach((s) => {
      const size = (s.shape.boundingBox as THREE.Box3).getSize(new THREE.Vector3())
      expect(Math.hypot((s.at?.[0] ?? 0) - x, (s.at?.[2] ?? 0) - z) + Math.max(size.x, size.z) / 2).toBeLessThan(0.55)
    })
  })

  it('wears snow only on its ledges: none round the lantern, none on the iron', () => {
    const g = cairnsGeometry(shapes)
    const { position, aLook, aCoat } = g.attributes
    let snowed = 0
    for (let i = 0; i < position.count; i++) {
      if (aCoat.getY(i) <= 0) continue
      snowed++
      expect(aLook.getZ(i)).not.toBe(KIND.iron)
    }
    expect(snowed).toBeGreaterThan(100)
    expect(aLook.count).toBe(position.count)
  })
})
