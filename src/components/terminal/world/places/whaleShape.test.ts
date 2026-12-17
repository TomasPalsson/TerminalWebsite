import { describe, expect, it } from 'vitest'
import { buildWhale, whaleField } from './whaleShape'

describe('whale shape', () => {
  const geometry = buildWhale()
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!

  it('is about 13 m long and a flipper-span wide, within the triangle budget', () => {
    expect(box.max.z - box.min.z).toBeGreaterThan(12.2)
    expect(box.max.z - box.min.z).toBeLessThan(14.2)
    expect(box.max.x - box.min.x).toBeGreaterThan(8)
    expect(geometry.index!.count / 3).toBeLessThan(40000)
  })

  it('is solid inside, open outside, and has a smooth skin with no bad numbers', () => {
    expect(whaleField(0, 0, 1)).toBeLessThan(0)
    expect(whaleField(0, 4, 1)).toBeGreaterThan(0)
    expect(whaleField(0, 0, 9)).toBeGreaterThan(0)
    for (const name of ['position', 'normal', 'color']) {
      expect(Array.from(geometry.attributes[name].array).every(Number.isFinite)).toBe(true)
    }
  })

  it('has a pale belly under a dark back', () => {
    const p = geometry.attributes.position
    const c = geometry.attributes.color
    const at = (low: boolean) => {
      let best = -1
      for (let i = 0; i < p.count; i++) {
        if (Math.abs(p.getZ(i) - 1.5) > 0.3 || Math.abs(p.getX(i)) > 0.4) continue
        if (best < 0 || (low ? p.getY(i) < p.getY(best) : p.getY(i) > p.getY(best))) best = i
      }
      return c.getX(best) + c.getY(best) + c.getZ(best)
    }
    expect(at(true)).toBeGreaterThan(at(false) * 3)
  })
})
