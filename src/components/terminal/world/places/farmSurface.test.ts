import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { lathe, rod } from '../../room/geometry'
import { reach } from './farmHouses'
import { HOUSE } from './farmLayout'
import { COLORS, cut, part } from './farmParts'
import { snowBlanket } from './farmProps'
import { LOOK, dressed, lookOf, made, mergeDressed } from './farmSurface'

const looks = (g: THREE.BufferGeometry) => g.attributes.aLook as THREE.BufferAttribute

/** How far the picture runs between the lowest and the highest corner of a geometry, along x or y of the picture */
function span(g: THREE.BufferGeometry, axis: 0 | 1): number {
  const values = Array.from({ length: looks(g).count }, (_, i) => looks(g).getComponent(i, axis))
  return Math.max(...values) - Math.min(...values)
}

describe('what the farm is made of', () => {
  it('tells snow, stone and timber apart by their colour', () => {
    expect(lookOf(part(cut(1, 1, 1), COLORS.snow, [0, 0, 0]))).toBe('plain')
    expect(lookOf(part(cut(1, 1, 1), '#3a3b40', [0, 0, 0]))).toBe('plain')
    expect(lookOf(part(cut(1, 1, 1), COLORS.driftwood, [0, 0, 0]))).toBe('wood')
    expect(lookOf(part(cut(1, 1, 1), COLORS.door, [0, 0, 0]))).toBe('wood')
  })

  it('takes what it is told over what the colour says', () => {
    expect(lookOf(made('paint', part(cut(1, 1, 1), COLORS.white, [0, 0, 0])))).toBe('paint')
    expect(lookOf(made('smooth', part(cut(1, 1, 1), COLORS.ice, [0, 0, 0])))).toBe('smooth')
  })

  it('writes the number of the look on every corner', () => {
    const g = dressed(made('hay', part(lathe([[0.001, -0.5], [0.5, -0.5], [0.5, 0.5], [0.001, 0.5]], 12), '#b39a62', [0, 0, 0])))
    for (let i = 0; i < looks(g).count; i++) expect(looks(g).getZ(i)).toBe(LOOK.hay)
  })
})

describe('where the photographs lie', () => {
  it('runs the grain along a board, whichever way the board was sawn', () => {
    for (const size of [[2, 0.1, 0.2], [0.1, 2, 0.2], [0.2, 0.1, 2]] as const) {
      const g = dressed(part(cut(...size), COLORS.driftwood, [0, 0, 0]))
      expect(span(g, 1)).toBeGreaterThan(3)
      expect(span(g, 0)).toBeLessThan(0.6)
    }
  })

  it('runs the grain up a post and never smears it round the back', () => {
    const g = dressed(part(rod(0.06, 1.2, 6), COLORS.driftwood, [0, 0, 0]))
    const at = looks(g)
    expect(span(g, 1)).toBeGreaterThan(1.9)
    // No triangle spans more of the picture across than one face of the post is wide
    for (let i = 0; i < at.count; i += 3) {
      const xs = [at.getX(i), at.getX(i + 1), at.getX(i + 2)]
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.15)
    }
  })

  it('winds the hay twice round a bale', () => {
    const g = dressed(made('hay', part(lathe([[0.001, -0.5], [0.5, -0.5], [0.5, 0.5], [0.001, 0.5]], 12), '#b39a62', [0, 0, 0])))
    const at = looks(g)
    expect(span(g, 1)).toBeGreaterThan(1.9)
    expect(span(g, 1)).toBeLessThan(2.2)
    for (let i = 0; i < at.count; i += 3) {
      const ys = [at.getY(i), at.getY(i + 1), at.getY(i + 2)]
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.2)
    }
    for (let i = 0; i < at.count * 3; i++) expect(Number.isFinite(at.array[i])).toBe(true)
  })

  it('merges parts with their looks, colours and places', () => {
    const g = mergeDressed([part(cut(1, 0.1, 0.1), COLORS.driftwood, [5, 0, 0]), part(cut(1, 1, 1), COLORS.snow, [0, 3, 0])])
    expect(Object.keys(g.attributes).sort()).toEqual(['aLook', 'color', 'normal', 'position'])
    expect(looks(g).count).toBe(g.attributes.position.count)
    g.computeBoundingBox()
    expect(g.boundingBox!.max.x).toBeCloseTo(5.5)
    expect(g.boundingBox!.max.y).toBeCloseTo(3.5)
    expect(looks(g).getZ(0)).toBe(LOOK.wood)
    expect(looks(g).getZ(looks(g).count - 1)).toBe(LOOK.plain)
  })
})

describe('snow on the farm', () => {
  it('lies over the top of a bale and never under its skin by more than a finger', () => {
    const g = snowBlanket(0.5, -1.2, 1.2, 3)
    const pos = g.attributes.position
    let top = 0
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i))
      expect(r).toBeGreaterThan(0.48)
      expect(r).toBeLessThan(0.66)
      expect(pos.getY(i)).toBeGreaterThan(0)
      top = Math.max(top, pos.getY(i))
    }
    expect(top).toBeGreaterThan(0.55)
  })

  it('stops a gable at the valley it shares with the house next door', () => {
    expect(reach(0, -1)).toBeCloseTo(HOUSE.width / 2)
    expect(reach(0, 1)).toBeCloseTo(1.95)
    expect(reach(1, -1)).toBeCloseTo(1.95)
    expect(reach(2, 1)).toBeCloseTo(HOUSE.width / 2)
  })
})
