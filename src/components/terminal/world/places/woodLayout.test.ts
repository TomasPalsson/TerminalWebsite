import { describe, expect, it } from 'vitest'
import { PLACES } from '../terrain'
import { distToPath, layoutWood } from './woodLayout'

const layout = layoutWood()
const wood = layout.trees.filter((t) => t.group < 2 && t.kind !== 'bush')
const lone = layout.trees.filter((t) => t.group >= 2)
const count = (kind: string) => layout.trees.filter((t) => t.kind === kind).length

describe('the wood', () => {
  it('has about 150 spruces and 60 birches', () => {
    expect(count('spruce')).toBeGreaterThan(130)
    expect(count('spruce')).toBeLessThan(170)
    expect(count('birch')).toBeGreaterThan(50)
    expect(count('birch')).toBeLessThan(70)
  })

  it('is always the same', () => {
    expect(layoutWood()).toBe(layout)
  })

  it('keeps 4 m from the path, the farm and the elf rock', () => {
    wood.forEach((t) => {
      expect(distToPath(t.x, t.z)).toBeGreaterThanOrEqual(4)
      expect(Math.hypot(t.x - PLACES.farm.x, t.z - PLACES.farm.z)).toBeGreaterThanOrEqual(PLACES.farm.r + 4)
      expect(Math.hypot(t.x - PLACES.elfrock.x, t.z - PLACES.elfrock.z)).toBeGreaterThanOrEqual(PLACES.elfrock.r + 4)
    })
  })

  it('lets a few trees be shaken, where a walker can reach them', () => {
    const shake = layout.trees.filter((t) => t.shake)
    expect(shake.length).toBeGreaterThanOrEqual(4)
    shake.forEach((t) => expect(distToPath(t.x, t.z)).toBeLessThan(6))
  })

  it('has owls perches by the path', () => {
    expect(layout.perches.length).toBeGreaterThanOrEqual(3)
    layout.perches.forEach((p) => expect(distToPath(p.x, p.z)).toBeLessThan(9))
  })
})

describe('the lone trees', () => {
  it('keep away from the cabin, the far north and the sledging hill', () => {
    expect(lone.length).toBeGreaterThan(40)
    const hill = PLACES.sledhill
    lone.forEach((t) => {
      expect(t.z).toBeGreaterThanOrEqual(-25)
      expect(Math.hypot(t.x - PLACES.cabin.x, t.z - PLACES.cabin.z)).toBeGreaterThanOrEqual(14)
      if (Math.hypot(t.x - hill.x, t.z - hill.z) < 34) {
        expect(t.z).toBeGreaterThanOrEqual(hill.z)
        expect(t.x).toBeLessThanOrEqual(hill.x)
      }
    })
  })

  it('keep away from every place', () => {
    lone.forEach((t) => {
      Object.entries(PLACES)
        .filter(([id]) => id !== 'forest')
        .forEach(([, p]) => expect(Math.hypot(t.x - p.x, t.z - p.z)).toBeGreaterThan(p.r))
    })
  })
})
