import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { COATS, dress, tileOffset, undress } from './horsesCoat'

/** The baked model in small: a coat part and a hair part sharing nothing but their names */
function model() {
  const root = new THREE.Group()
  for (const name of ['coat', 'hair']) {
    const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() })
    material.name = name
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), material))
  }
  return root
}

const maps = (root: THREE.Object3D) => root.children.map((c) => ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).map!)

describe('the horses\u2019 coats', () => {
  it('slides the atlas by whole squares', () => {
    expect(tileOffset([3, 1], [0, 0])).toEqual([0.75, 0.5])
    expect(tileOffset([1, 1], [2, 0])).toEqual([-0.25, 0.5])
    expect(tileOffset([2, 0], [2, 0])).toEqual([0, 0])
  })

  it('has three horses, no two in the same coat', () => {
    expect(COATS).toHaveLength(3)
    expect(new Set(COATS.map((c) => c.coat.join())).size).toBe(3)
  })

  it('gives each horse materials of its own and leaves the model\u2019s alone', () => {
    const shared = model()
    const [dun, black] = [shared.clone(), shared.clone()]
    const made = [dress(dun, COATS[0]), dress(black, COATS[1])]
    expect(made[0]).toHaveLength(2)
    expect(maps(shared).every((m) => m.offset.x === 0 && m.offset.y === 0)).toBe(true)
    expect(maps(dun)[0].offset.toArray()).toEqual([0.75, 0.5])
    expect(maps(black)[0].offset.toArray()).toEqual([0.25, 0.5])
    // The dark mane comes from the same square for both
    expect(maps(dun)[1].offset.toArray()).toEqual(maps(black)[1].offset.toArray())
    expect(dun.children.every((c) => c.castShadow)).toBe(true)
    made.forEach(undress)
  })
})
