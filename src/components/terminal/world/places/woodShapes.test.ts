import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BIRCH_SHAPES, birchGeometry } from './woodBirch'
import { logGeometry, snagGeometry } from './woodDeadwood'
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
      ['log', logGeometry(1, 3, 0.2)],
      ['snag', snagGeometry(1)],
    ]
    named.forEach(([name, g]) => expect([name, finite(g)]).toEqual([name, true]))
  })

  it('stay inside the triangle budget', () => {
    spruces.forEach((g) => expect(tris(g)).toBeLessThan(2100))
    birches.forEach((g) => expect(tris(g)).toBeLessThan(1800))
    expect(tris(bushGeometry(1))).toBeLessThan(700)
  })

  it('come lighter for the middle distance and lightest for far off, as tall and as wide as in full', () => {
    const size = (g: THREE.BufferGeometry) => {
      g.computeBoundingBox()
      return g.boundingBox?.getSize(new THREE.Vector3()) ?? new THREE.Vector3()
    }
    const kinds: [string, (detail: 0 | 1 | 2 | 3) => THREE.BufferGeometry, number[]][] = [
      ...SPRUCE_SHAPES.map((s, i): [string, (detail: 0 | 1 | 2 | 3) => THREE.BufferGeometry, number[]] => [`spruce ${i}`, (d) => spruceGeometry(s, 100 + i, d), [0.38, 0.15]]),
      ...BIRCH_SHAPES.map((s, i): [string, (detail: 0 | 1 | 2 | 3) => THREE.BufferGeometry, number[]] => [`birch ${i}`, (d) => birchGeometry(s, 200 + i, d), [0.45, 0.14]]),
      ['bush', (d) => bushGeometry(300, d), [0.35, 0.22]],
    ]
    kinds.forEach(([name, make, shares]) => {
      const [full, mid, far, sparse] = [make(0), make(1), make(2), make(3)]
      expect([name, finite(mid) && finite(far) && finite(sparse)]).toEqual([name, true])
      expect([name, tris(sparse) < tris(far)]).toEqual([name, true])
      expect([name, tris(mid) < tris(full) * shares[0], tris(far) < tris(full) * shares[1]]).toEqual([name, true, true])
      const wide = size(full).x
      ;[mid, far, sparse].forEach((g) => {
        const ratio = size(g).x / wide
        // The broader boughs of a lighter tree may hang a little way into the snow; its top is where it was
        expect([name, Math.abs((g.boundingBox?.max.y ?? 0) - (full.boundingBox?.max.y ?? 0)) < 0.3]).toEqual([name, true])
        expect(ratio).toBeGreaterThan(0.7)
        expect(ratio).toBeLessThan(1.3)
      })
    })
  })

  it('stand as tall as they claim', () => {
    spruces.forEach((g) => {
      g.computeBoundingBox()
      expect(g.boundingBox?.max.y).toBeGreaterThan(7.5)
      expect(g.boundingBox?.max.y).toBeLessThan(8.6)
    })
  })

  it('report sizes', () => {
    console.log('spruce', spruces.map(tris), 'birch', birches.map(tris), 'bush', tris(bushGeometry(1)), 'snag', tris(snagGeometry(1)))
  })
})
