import { describe, expect, it } from 'vitest'
import { BITE_MAX, BITE_MIN, BITE_WINDOW, CAST_SECONDS, CATCHES, Fishing, LAND_SECONDS, pickCatch } from './pierFishing'

/** A dice that rolls the given numbers over and over */
const rolls = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

describe('pickCatch', () => {
  it('walks the weighted table from the first entry to the last', () => {
    expect(pickCatch(0).id).toBe('herring')
    expect(pickCatch(0.5).id).toBe('cod')
    expect(pickCatch(0.999).id).toBe('can')
  })

  it('never falls off the table, whatever the roll', () => {
    expect(CATCHES).toContain(pickCatch(1))
    expect(CATCHES).toContain(pickCatch(-3))
  })

  it('makes the silly things rarer than the fish', () => {
    const silly = CATCHES.filter((c) => !['herring', 'cod'].includes(c.id)).reduce((s, c) => s + c.weight, 0)
    const fish = CATCHES.filter((c) => ['herring', 'cod'].includes(c.id)).reduce((s, c) => s + c.weight, 0)
    expect(silly).toBeLessThan(fish / 2)
  })
})

describe('Fishing', () => {
  it('starts idle and offers a cast', () => {
    const rod = new Fishing(rolls(0.5))
    expect(rod.phase).toBe('idle')
    expect(rod.label()).toContain('cast')
  })

  it('casts, lands the float, and waits between 3 and 7 seconds for a bite', () => {
    for (const [roll, seconds] of [[0, BITE_MIN], [0.5, 5], [0.999, BITE_MAX]]) {
      const rod = new Fishing(rolls(roll))
      expect(rod.touch()).toBe('cast')
      expect(rod.tick(CAST_SECONDS - 0.01)).toBeNull()
      expect(rod.tick(0.02)).toBe('splash')
      expect(rod.phase).toBe('waiting')
      expect(rod.tick(seconds - 0.05)).toBeNull()
      expect(rod.tick(0.1)).toBe('bite')
      expect(rod.phase).toBe('bite')
    }
  })

  it('lands what the dice say when touched in time, and names it in the label', () => {
    const rod = new Fishing(rolls(0, 0.5))
    rod.touch()
    rod.tick(CAST_SECONDS)
    rod.tick(BITE_MIN + 0.01)
    rod.tick(BITE_WINDOW / 2)
    expect(rod.touch()).toBe('land')
    expect(rod.caught?.id).toBe('cod')
    expect(rod.label()).toContain('a cod')
    expect(rod.tick(LAND_SECONDS - 0.01)).toBeNull()
    expect(rod.tick(0.02)).toBe('thud')
    expect(rod.phase).toBe('landed')
    expect(rod.label()).toContain('you caught a cod')
  })

  it('lets the fish go if the touch comes too late, and waits for another bite', () => {
    const rod = new Fishing(rolls(0))
    rod.touch()
    rod.tick(CAST_SECONDS)
    rod.tick(BITE_MIN + 0.01)
    expect(rod.tick(BITE_WINDOW + 0.01)).toBe('escape')
    expect(rod.phase).toBe('waiting')
    expect(rod.caught).toBeNull()
    expect(rod.tick(BITE_MIN + 0.01)).toBe('bite')
  })

  it('reels in empty when touched before any bite', () => {
    const rod = new Fishing(rolls(0.5))
    rod.touch()
    rod.tick(CAST_SECONDS)
    expect(rod.touch()).toBe('reel')
    expect(rod.phase).toBe('idle')
  })

  it('ignores touches while the line is in the air or the fish is', () => {
    const rod = new Fishing(rolls(0))
    rod.touch()
    expect(rod.touch()).toBeNull()
    expect(rod.phase).toBe('casting')
    rod.tick(CAST_SECONDS)
    rod.tick(BITE_MIN + 0.01)
    rod.touch()
    expect(rod.touch()).toBeNull()
    expect(rod.phase).toBe('landing')
  })

  it('casts again from the planks, clearing the last catch', () => {
    const rod = new Fishing(rolls(0))
    rod.touch()
    rod.tick(CAST_SECONDS)
    rod.tick(BITE_MIN + 0.01)
    rod.touch()
    rod.tick(LAND_SECONDS)
    expect(rod.touch()).toBe('cast')
    expect(rod.caught).toBeNull()
    expect(rod.phase).toBe('casting')
  })

  it('reports how far through the cast, the bite and the landing it is', () => {
    const rod = new Fishing(rolls(0))
    expect(rod.progress).toBe(0)
    rod.touch()
    rod.tick(CAST_SECONDS / 2)
    expect(rod.progress).toBeCloseTo(0.5)
    rod.tick(CAST_SECONDS)
    rod.tick(BITE_MIN + 0.01)
    rod.tick(BITE_WINDOW / 4)
    expect(rod.progress).toBeCloseTo(0.25, 1)
  })
})
