import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { handOver, show, thinnable } from './fade'

describe('one body giving way to another', () => {
  it('starts with all of the one and ends with all of the other, and never leaves a hole between', () => {
    expect(handOver(0)).toEqual([1, 0])
    expect(handOver(1)).toEqual([0, 1])
    let [was, came] = [1, 0]
    for (let k = 0; k <= 1.0001; k += 0.05) {
      const [going, coming] = handOver(k)
      expect(going + coming).toBeGreaterThanOrEqual(0.99)
      expect(going).toBeLessThanOrEqual(was)
      expect(coming).toBeGreaterThanOrEqual(came)
      ;[was, came] = [going, coming]
    }
  })

  it('thins a body out through its materials and hides it once nothing is left', () => {
    const material = thinnable(new THREE.MeshStandardMaterial())
    const body = new THREE.Group()
    expect(material.alphaHash).toBe(true)
    show(body, [material], 0.4)
    expect(body.visible).toBe(true)
    expect(material.opacity).toBeCloseTo(0.4, 6)
    show(body, [material], 0)
    expect(body.visible).toBe(false)
    show(body, [material], 1.3)
    expect(material.opacity).toBe(1)
  })
})
