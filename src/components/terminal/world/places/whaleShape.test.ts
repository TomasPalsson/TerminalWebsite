import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { SHOULDER, dressWhale } from './whaleShape'

/** A stand-in for the model: a long body with two flat wings held straight out where the flippers grow */
function standIn(): THREE.BufferGeometry {
  const body = new THREE.BoxGeometry(2.2, 2.6, 14, 4, 4, 28)
  const wings = new THREE.BoxGeometry(7.6, 0.2, 1.2, 38, 1, 2).translate(0, -0.75, 1.6)
  const g = new THREE.BufferGeometry()
  for (const name of ['position', 'normal'] as const) {
    const both = [...body.attributes[name].array, ...wings.attributes[name].array]
    g.setAttribute(name, new THREE.Float32BufferAttribute(both, 3))
  }
  return g.translate(0, 0, -0.4)
}

describe('whale shape', () => {
  const source = standIn()
  const whale = dressWhale(source)
  const [from, to] = [source.attributes.position, whale.attributes.position]
  const flip = whale.attributes.aFlip

  it('leaves the model it was given alone and keeps its length', () => {
    expect(from.getX(0)).toBeCloseTo(1.1, 5)
    expect(whale.boundingBox!.max.z - whale.boundingBox!.min.z).toBeCloseTo(14, 5)
  })

  it('is stouter than it came, with no bad numbers', () => {
    const widest = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
      let w = 0
      for (let i = 0; i < a.count; i++) if (flip.getX(i) === 0) w = Math.max(w, Math.abs(a.getX(i)))
      return w
    }
    expect(widest(to)).toBeGreaterThan(widest(from) * 1.1)
    for (const name of ['position', 'normal', 'aFlip']) expect(Array.from(whale.attributes[name].array).every(Number.isFinite)).toBe(true)
  })

  it('marks the flippers, one to each side, and nothing else', () => {
    for (let i = 0; i < to.count; i++) {
      const [x, z, f] = [from.getX(i), from.getZ(i), flip.getX(i)]
      expect(Math.abs(f)).toBeLessThanOrEqual(1)
      if (f !== 0) expect(Math.sign(f)).toBe(Math.sign(x))
      if (Math.abs(x) < 1 || z < 0 || z > 3.2) expect(f).toBe(0)
      if (Math.abs(x) > 2 && Math.abs(z - 1.2) < 0.7) expect(Math.abs(f)).toBe(1)
    }
  })

  it('draws the flippers out long and hangs them below the shoulder', () => {
    let [reach, tipY] = [0, 0]
    for (let i = 0; i < to.count; i++) {
      const far = Math.hypot(to.getX(i) - Math.sign(to.getX(i)) * SHOULDER.x, to.getY(i) - SHOULDER.y)
      if (flip.getX(i) !== 0 && far > reach) [reach, tipY] = [far, to.getY(i)]
    }
    expect(reach).toBeGreaterThan(3.6)
    expect(tipY).toBeLessThan(SHOULDER.y - 1)
  })

  it('keeps normals at length one', () => {
    const n = whale.attributes.normal
    for (let i = 0; i < n.count; i += 7) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4)
  })
})
