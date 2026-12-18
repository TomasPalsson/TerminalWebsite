import { describe, expect, it } from 'vitest'
import { PLACES, SEA_LEVEL, groundAt, shoreAt } from '../terrain'
import { BEACH, ROCK_PARTS, distToPath, layoutWood } from './woodLayout'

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

describe('rocks and stumps', () => {
  const things = [...layout.rocks.map((r) => ({ ...r, reach: r.r * 0.72 })), ...layout.stumps.map((s) => ({ ...s, reach: s.radius }))]
  const places = Object.entries(PLACES).filter(([id]) => id !== 'forest')
  const onBeach = layout.rocks.filter((r) => r.z < shoreAt(r.x) + BEACH)

  it('lie in the wood, over the land and along the shore', () => {
    expect(layout.rocks.filter((r) => !r.lone).length).toBeGreaterThanOrEqual(20)
    expect(layout.rocks.filter((r) => r.lone).length).toBeGreaterThanOrEqual(30)
    expect(layout.rocks.length).toBeLessThan(90)
    expect(onBeach.length).toBeGreaterThanOrEqual(12)
    expect(layout.stumps.filter((s) => !s.lone).length).toBeGreaterThanOrEqual(12)
    expect(layout.stumps.filter((s) => s.lone).length).toBeGreaterThanOrEqual(4)
  })

  it('keep off the path through the wood and out of every place', () => {
    things.forEach((t) => {
      expect(distToPath(t.x, t.z) - t.reach).toBeGreaterThanOrEqual(2)
      places.forEach(([, p]) => expect(Math.hypot(t.x - p.x, t.z - p.z) - t.reach).toBeGreaterThan(p.r))
    })
  })

  it('leave the ways from the cabin to each place open', () => {
    const between = (x: number, z: number, p: { x: number; z: number }) => {
      const [dx, dz] = [p.x - PLACES.cabin.x, p.z - PLACES.cabin.z]
      const t = Math.min(1, Math.max(0, ((x - PLACES.cabin.x) * dx + (z - PLACES.cabin.z) * dz) / (dx * dx + dz * dz)))
      return Math.hypot(x - PLACES.cabin.x - dx * t, z - PLACES.cabin.z - dz * t)
    }
    things.filter((t) => t.lone).forEach((t) => {
      expect(Math.hypot(t.x - PLACES.cabin.x, t.z - PLACES.cabin.z)).toBeGreaterThanOrEqual(14)
      places.forEach(([id, p]) => {
        if (id !== 'cabin') expect(between(t.x, t.z, p) - t.reach).toBeGreaterThanOrEqual(3.5)
      })
    })
  })

  it('on the beach lie dry, a step or more from the water', () => {
    onBeach.forEach((r) => {
      expect(r.z - shoreAt(r.x)).toBeGreaterThan(1.5)
      expect(groundAt(r.x, r.z)).toBeGreaterThan(SEA_LEVEL + 0.25)
    })
  })

  it('stand clear of every trunk', () => {
    const trunks = layout.trees.filter((t) => t.kind !== 'bush')
    things.forEach((t) => trunks.forEach((tree) => expect(Math.hypot(t.x - tree.x, t.z - tree.z)).toBeGreaterThan(t.reach + tree.r)))
  })

  it('are part sunk in the snow, and of every shape in the set', () => {
    layout.rocks.forEach((r) => {
      expect(r.sink).toBeGreaterThan(0.2)
      expect(r.sink).toBeLessThan(0.5)
      expect(r.r).toBeGreaterThan(0.2)
      expect(r.r).toBeLessThanOrEqual(1.5)
    })
    expect(new Set(layout.rocks.map((r) => r.part)).size).toBe(ROCK_PARTS)
    layout.stumps.forEach((s) => expect(s.radius).toBeLessThanOrEqual(0.42))
  })
})
