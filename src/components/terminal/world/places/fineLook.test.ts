import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { box, rod, type Part } from '../../room/geometry'
import { LOOK } from './farmSurface'
import { FINE, branch, cord, fine, mergeFine, metred, rail, snowOnFlats } from './fineLook'
import { KIND, kind } from './stoneSurface'

const kindsOf = (g: THREE.BufferGeometry) => Array.from({ length: g.attributes.aLook.count }, (_, i) => g.attributes.aLook.getZ(i))

describe('the small surfaces', () => {
  it('are numbered between the farm\'s and the lighthouse\'s, where stoneLook lays nothing on', () => {
    expect(Math.min(...Object.values(FINE))).toBeGreaterThan(Math.max(...Object.values(LOOK)))
    expect(Math.max(...Object.values(FINE))).toBeLessThan(Math.min(...Object.values(KIND)) - 1)
    expect(new Set(Object.values(FINE)).size).toBe(Object.keys(FINE).length)
  })

  it('are written on their own parts and nobody else\'s, with each part\'s own unwrapping', () => {
    const parts: Part[] = [
      fine('knit', { shape: metred(new THREE.BoxGeometry(1, 1, 1), 3, 2), color: '#a5261f' }),
      kind('iron', { shape: rod(0.1, 1, 6), color: '#15161a', at: [3, 0, 0] }),
      { shape: box(1, 0.1, 0.1, 0.001), color: '#5a4630', at: [6, 0, 0] },
    ]
    const g = mergeFine(parts)
    expect(new Set(kindsOf(g))).toEqual(new Set([FINE.knit, KIND.iron, LOOK.wood]))
    const mine = kindsOf(g).flatMap((k, i) => (k === FINE.knit ? [i] : []))
    expect(mine).toHaveLength(36)
    expect(Math.max(...mine.map((i) => g.attributes.aLook.getX(i)))).toBeCloseTo(3)
    expect(Math.max(...mine.map((i) => g.attributes.aLook.getY(i)))).toBeCloseTo(2)
    expect(g.attributes.aCoat.count).toBe(g.attributes.position.count)
  })

  it('lets a rail keep being timber and bring only its grain, which follows it', () => {
    const shape = rail([[0, 0, 0], [0, 0, 1], [0, 1, 2]], 0.02)
    const g = mergeFine([{ shape, color: '#8a5a34' }])
    expect(new Set(kindsOf(g))).toEqual(new Set([LOOK.wood]))
    const along = Array.from({ length: g.attributes.aLook.count }, (_, i) => g.attributes.aLook.getY(i))
    // About 2.4 m of rail, 0.6 m of grain to a copy
    expect(Math.max(...along)).toBeGreaterThan(3.8)
    expect(Math.max(...along)).toBeLessThan(4.4)
  })
})

describe('snow on flats', () => {
  it('lies on what faces up and not on what stands, and leaves the feet clear if told to', () => {
    const g = snowOnFlats(mergeFine([{ shape: new THREE.BoxGeometry(1, 1, 1), color: '#858995' }]), 0.8, -0.2)
    const { position, normal, aCoat } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const top = normal.getY(i) > 0.9
      expect(aCoat.getY(i)).toBeCloseTo(top ? 0.8 : 0)
    }
    expect(Math.max(...Array.from({ length: position.count }, (_, i) => aCoat.getY(i)))).toBeCloseTo(0.8)
  })
})

describe('cords and branches', () => {
  it('unwraps wool in metres both ways, and rope in turns round it', () => {
    const points: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [2, 0, 0]]
    const wool = cord(points, 0.05)
    const uv = wool.attributes.uv
    const [longest, widest] = [0, 1].map((k) => Math.max(...Array.from({ length: uv.count }, (_, i) => uv.getComponent(i, k))))
    expect(longest).toBeCloseTo(2, 1)
    expect(widest).toBeCloseTo(Math.PI * 0.1, 3)
    const rope = cord(points, 0.05, { turns: true })
    expect(Math.max(...Array.from({ length: rope.attributes.uv.count }, (_, i) => rope.attributes.uv.getY(i)))).toBeCloseTo(1)
  })

  it('tapers a branch from its thick end to its tip, bark once round it', () => {
    const g = branch([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], 0.04, 0.01)
    const { position, uv } = g.attributes
    const girth = (y: number) => Math.max(...Array.from({ length: position.count }, (_, i) => (Math.abs(position.getY(i) - y) < 0.01 ? Math.hypot(position.getX(i), position.getZ(i)) : 0)))
    expect(girth(0)).toBeCloseTo(0.04, 3)
    expect(girth(1)).toBeCloseTo(0.01, 3)
    expect(Math.max(...Array.from({ length: uv.count }, (_, i) => uv.getX(i)))).toBeCloseTo(1)
  })
})
