import { describe, expect, it } from 'vitest'
import type * as THREE from 'three'
import { BIRCH_SHAPES, birchGeometry } from './woodBirch'
import { owlBody, owlEyes, owlHead, owlWing } from './woodOwlShape'
import { boulderGeometry, logGeometry, snagGeometry, stumpGeometry } from './woodRocks'
import { SPRUCE_SHAPES, bushGeometry, spruceGeometry } from './woodSpruce'

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3
const finite = (g: THREE.BufferGeometry) => Array.from(g.attributes.position.array).every(Number.isFinite) && Array.from(g.attributes.normal.array).every(Number.isFinite)

describe('shapes', () => {
  const spruces = SPRUCE_SHAPES.map((s, i) => spruceGeometry(s, 100 + i))
  const birches = BIRCH_SHAPES.map((s, i) => birchGeometry(s, 200 + i))

  it('are all finite', () => {
    const named: [string, THREE.BufferGeometry][] = [
      ...spruces.map((g, i): [string, THREE.BufferGeometry] => [`spruce ${i}`, g]),
      ...birches.map((g, i): [string, THREE.BufferGeometry] => [`birch ${i}`, g]),
      ['bush', bushGeometry(1)],
      ['boulder', boulderGeometry(1, 1, 1, 1)],
      ['log', logGeometry(1, 3, 0.2)],
      ['stump', stumpGeometry(1, 0.3, 0.5)],
      ['snag', snagGeometry(1)],
      ['body', owlBody()],
      ['head', owlHead()],
      ['eyes', owlEyes()],
      ['wing', owlWing()],
    ]
    named.forEach(([name, g]) => expect([name, finite(g)]).toEqual([name, true]))
  })

  it('stay inside the triangle budget', () => {
    spruces.forEach((g) => expect(tris(g)).toBeLessThan(2300))
    birches.forEach((g) => expect(tris(g)).toBeLessThan(1800))
    expect(tris(bushGeometry(1))).toBeLessThan(700)
  })

  it('stand as tall as they claim', () => {
    spruces.forEach((g) => {
      g.computeBoundingBox()
      expect(g.boundingBox?.max.y).toBeGreaterThan(7.5)
      expect(g.boundingBox?.max.y).toBeLessThan(8.6)
    })
  })

  it('report sizes', () => {
    console.log('spruce', spruces.map(tris), 'birch', birches.map(tris), 'bush', tris(bushGeometry(1)), 'snag', tris(snagGeometry(1)), 'boulder', tris(boulderGeometry(1, 1, 1, 1)))
  })
})
