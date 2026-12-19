import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { rgbColours } from './swarmModels'

describe('rgbColours', () => {
  it('turns quantised RGBA colours into float RGB the creature shader can read', () => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array([65535, 0, 32768, 65535, 0, 65535, 0, 65535]), 4, true))
    const c = rgbColours(g).getAttribute('color')
    expect(c.itemSize).toBe(3)
    expect(c.getX(0)).toBeCloseTo(1)
    expect(c.getZ(0)).toBeCloseTo(0.5, 2)
    expect(c.getY(1)).toBeCloseTo(1)
  })
})
