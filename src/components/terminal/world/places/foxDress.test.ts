import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { dressFox, earWeight, EYE, faceAt, hairAt, headWeight, legWeights } from './foxDress'
import { LEGS, TAIL } from './foxRig'

/** A handful of loose points standing in for the model: enough for the dressing to be asked about each */
function points(list: [number, number, number][]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(list.flat()), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(list.flatMap(() => [0, 1, 0])), 3))
  return g
}

describe('the fox is dressed', () => {
  it('gives each paw to its own leg, wholly', () => {
    LEGS.forEach((leg, i) => {
      expect(legWeights(leg.paw)).toEqual([i + 1, 1, 1, 1])
      // The toes reach further forward than the leg is thick
      expect(legWeights([leg.paw[0], 0.01, leg.paw[2] + 0.04])).toEqual([i + 1, 1, 1, 1])
    })
  })

  it('leaves the back, the head and the belly between the legs alone', () => {
    expect(legWeights([0, 0.31, 0])[0]).toBe(0)
    expect(legWeights([0, 0.33, 0.28])[0]).toBe(0)
    expect(legWeights([0, 0.15, 0.05])).toEqual([0, 0, 0, 0])
  })

  it('lets a leg go by degrees towards the body, so nothing tears at the shoulder or the haunch', () => {
    for (const leg of LEGS) {
      let before = 1
      // Up the thigh from the knee to the hip, then straight on up into the body
      for (let k = 0; k <= 2; k += 0.05) {
        const at = k <= 1 ? leg.knee.map((v, i) => v + (leg.hip[i] - v) * k) : [leg.hip[0], leg.hip[1] + (k - 1) * 0.1, leg.hip[2]]
        const hip = legWeights(at as [number, number, number])[1]
        expect(hip).toBeLessThanOrEqual(before + 1e-6)
        expect(before - hip).toBeLessThan(0.3)
        before = hip
      }
      expect(before).toBe(0)
    }
  })

  it('turns the head from the cheeks forward and not the chest', () => {
    expect(headWeight([0, 0.3, 0.3])).toBe(1)
    expect(headWeight([0, 0.3, 0.1])).toBe(0)
    expect(headWeight([0, 0.17, 0.21])).toBe(0)
  })

  it('knows its ears by their side', () => {
    expect(earWeight([0.045, 0.39, 0.25])).toBe(1)
    expect(earWeight([-0.045, 0.39, 0.25])).toBe(-1)
    expect(earWeight([0, 0.39, 0.25])).toBe(0)
    expect(earWeight([0.045, 0.3, 0.25])).toBe(0)
  })

  it('wears its hair long on the brush, short on the paws, and none on the nose or over the eyes', () => {
    const back = hairAt([0, 0.31, 0], false, 0.29)
    expect(back).toBeCloseTo(1, 1)
    expect(hairAt([0, 0.15, -0.35], true, 0.29)).toBeGreaterThan(1.6)
    expect(hairAt([0.052, 0.02, 0.2], false, 0.29)).toBeLessThan(0.5)
    expect(hairAt([0, 0.275, 0.342], false, 0.29)).toBeLessThan(0.06)
    expect(hairAt([EYE.x, EYE.y, 0.29], false, 0.29)).toBeLessThan(0.1)
  })

  it('finds the face from in front', () => {
    const wall = new THREE.PlaneGeometry(1, 1).translate(0, 0.3, 0.29)
    expect(faceAt(wall, EYE.x, EYE.y)).toBeCloseTo(0.29, 5)
    expect(faceAt(wall, 2, EYE.y)).toBe(-Infinity)
  })

  it('lays the curled brush out straight behind it and leaves the rest where it was', () => {
    // The tip of the curl, a point on the rump, the nose
    const { fur } = dressFox(points([[0, 0.375, -0.305], [0, 0.25, -0.1], [0, 0.275, 0.34]]))
    const p = fur.attributes.position
    const tip = new THREE.Vector3(p.getX(0), p.getY(0), p.getZ(0)).sub(new THREE.Vector3(...TAIL.root))
    const along = tip.dot(TAIL.dir)
    expect(along).toBeGreaterThan(0.3)
    expect(along).toBeLessThanOrEqual(TAIL.length)
    // On the line, not beside it
    expect(tip.addScaledVector(TAIL.dir, -along).length()).toBeLessThan(0.01)
    expect([p.getY(1), p.getZ(1)]).toEqual([0.25, expect.closeTo(-0.1, 6)])
    expect(p.getZ(2)).toBeCloseTo(0.34, 6)
    expect(fur.attributes.aBody.getY(0)).toBe(1)
    expect(fur.attributes.aBody.getY(1)).toBe(0)
  })

  it('does not break the skin where the brush begins', () => {
    const [, y, z] = TAIL.root
    const { fur } = dressFox(points([[0.02, y + 0.03, z - 0.001], [0.02, y + 0.03, z + 0.001]]))
    const p = fur.attributes.position
    expect(Math.hypot(p.getY(0) - p.getY(1), p.getZ(0) - p.getZ(1))).toBeLessThan(0.004)
  })

  it('sets a pair of eyes that the lids can close', () => {
    const { details } = dressFox(new THREE.PlaneGeometry(1, 1).translate(0, 0.3, 0.29))
    details.computeBoundingBox()
    const box = details.boundingBox!
    expect(box.max.x).toBeCloseTo(-box.min.x, 5)
    expect((box.min.y + box.max.y) / 2).toBeCloseTo(EYE.y, 3)
    expect(box.max.z).toBeGreaterThan(0.29)
    expect(details.attributes.aBody.getW(0)).toBeGreaterThan(3)
    expect(details.attributes.aBody.getX(0)).toBe(1)
  })
})
