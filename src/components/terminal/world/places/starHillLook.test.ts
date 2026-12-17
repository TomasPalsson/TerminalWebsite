import { describe, expect, it } from 'vitest'
import { pickConstellation, skyDir, targetLevel, type Dir } from './starHillLook'

const N = skyDir(0, 0.8)
const E = skyDir(Math.PI / 2, 0.8)
const S = skyDir(Math.PI, 0.8)
const CENTRES: Dir[] = [N, E, S]

describe('skyDir', () => {
  it('points north along -z and east along +x', () => {
    expect(skyDir(0, 0)[2]).toBeCloseTo(-1)
    expect(skyDir(Math.PI / 2, 0)[0]).toBeCloseTo(1)
    expect(skyDir(0, Math.PI / 2)[1]).toBeCloseTo(1)
  })
})

describe('pickConstellation', () => {
  it('chooses the centre nearest to where one looks', () => {
    expect(pickConstellation(skyDir(0.2, 0.7), CENTRES)).toBe(0)
    expect(pickConstellation(skyDir(1.5, 0.9), CENTRES)).toBe(1)
    expect(pickConstellation(skyDir(3.3, 0.8), CENTRES)).toBe(2)
  })

  it('chooses nothing when looking at the ground', () => {
    expect(pickConstellation(skyDir(0, -1.2), CENTRES)).toBe(-1)
    expect(pickConstellation([0, 1, 0], [])).toBe(-1)
  })

  it('holds on to the current choice near the border, and lets go when another is clearly nearer', () => {
    const between = skyDir(Math.PI / 4 + 0.03, 0.8)
    expect(pickConstellation(between, CENTRES, 0)).toBe(0)
    expect(pickConstellation(between, CENTRES, 1)).toBe(1)
    expect(pickConstellation(skyDir(Math.PI / 2, 0.8), CENTRES, 0)).toBe(1)
  })

  it('ignores a stale current index', () => {
    expect(pickConstellation(N, CENTRES, 9)).toBe(0)
  })
})

describe('targetLevel', () => {
  it('brightens the chosen one, dims the others, and silences everything when hidden', () => {
    expect(targetLevel(1, 1, true)).toBe(1)
    expect(targetLevel(0, 1, true)).toBeLessThan(0.5)
    expect(targetLevel(1, 1, false)).toBe(0)
  })
})
