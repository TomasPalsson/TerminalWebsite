import { describe, expect, it } from 'vitest'
import { SKY_RADIUS, SHOOT_GROUP, SHOOT_POINTS, basisOf, layoutSky } from './starHillSky'
import { constellationsOf } from './starHillSkills'

describe('basisOf', () => {
  it('gives orthonormal frames, with up towards the sky and right as seen from inside', () => {
    for (let i = 0; i < 8; i++) {
      const { centre, right, up } = basisOf(i)
      const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
      expect(dot(centre, right)).toBeCloseTo(0)
      expect(dot(centre, up)).toBeCloseTo(0)
      expect(dot(right, up)).toBeCloseTo(0)
      expect(Math.hypot(...right)).toBeCloseTo(1)
    }
    // Facing north (-z), east (+x) is on the right
    expect(basisOf(0).right[0]).toBeGreaterThan(0.9)
    expect(basisOf(0).up[1]).toBeGreaterThan(0.5)
  })
})

describe('layoutSky', () => {
  const list = constellationsOf(null)
  const L = layoutSky(list)

  it('puts every star on the sphere and every line end on a star', () => {
    for (let i = 0; i < L.starCount - SHOOT_POINTS; i++) {
      expect(Math.hypot(L.starPos[i * 3], L.starPos[i * 3 + 1], L.starPos[i * 3 + 2])).toBeCloseTo(SKY_RADIUS, 3)
    }
    const stars = new Set(Array.from({ length: L.starCount }, (_, i) => [...L.starPos.subarray(i * 3, i * 3 + 3)].join()))
    for (let v = 0; v < L.lineCount * 2; v++) expect(stars.has([...L.linePos.subarray(v * 3, v * 3 + 3)].join())).toBe(true)
  })

  it('counts lines, groups and the trailing shooting-star points', () => {
    expect(L.lineCount).toBe(list.reduce((n, c) => n + c.shape.edges.length, 0))
    expect(L.starGroup.filter((g) => g === SHOOT_GROUP)).toHaveLength(SHOOT_POINTS)
    expect(Math.max(...L.lineGroup)).toBe(list.length - 1)
  })

  it('draws lines one after another, within a figure and from figure to figure', () => {
    let e = 0
    let previousFirst = -1
    list.forEach((c) => {
      const delays = c.shape.edges.map((_, k) => L.lineDelay[(e + k) * 2])
      expect(delays.every((d, k) => k === 0 || d > delays[k - 1])).toBe(true)
      expect(delays[0]).toBeGreaterThan(previousFirst)
      previousFirst = delays[0]
      e += c.shape.edges.length
    })
  })

  it('lights every figure star by some line', () => {
    for (let i = 0; i < L.starCount; i++) if (L.starKind[i] === 0) expect(L.starDelay[i]).toBeLessThan(90)
  })
})
