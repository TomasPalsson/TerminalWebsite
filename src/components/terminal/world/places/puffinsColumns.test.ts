import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { WING as GROUSE_WING, wingEdges as grouseEdges } from './ptarmigansLook'
import { ROOT, bareFrom, column, drum, jointsOf, leanAt, neighbours } from './puffinsColumns'
import { TIPPED } from './puffinsFlock'
import { COLUMN, INNER, cellAt, columns } from './puffinsLayout'
import { UPRIGHT, WING, wingEdges, wingGeometry } from './puffinsLook'

describe('a basalt column', () => {
  const all = columns()
  const outer = all.find((c) => bareFrom(c) <= -ROOT && c.top > 2.5) as (typeof all)[number]

  it('has six neighbours on the honeycomb, each one column away', () => {
    for (const cell of [{ i: 0, j: 0 }, { i: 3, j: -2 }, { i: -5, j: 4 }]) {
      const here = cellAt(cell)
      const round = neighbours(cell).map(cellAt)
      expect(round).toHaveLength(6)
      for (const n of round) expect(Math.hypot(n.x - here.x, n.z - here.z)).toBeCloseTo(2 * INNER, 5)
    }
  })

  it('is cracked across every half metre or so, as far down as it shows and no further', () => {
    let seed = 7
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const open = jointsOf(5, -ROOT, random)
    expect(open.length).toBeGreaterThanOrEqual(5)
    open.forEach((y, n) => {
      expect(y).toBeLessThan(5)
      expect(y).toBeGreaterThan(-ROOT)
      if (n) expect(open[n - 1] - y).toBeGreaterThan(0.39)
      if (n) expect(open[n - 1] - y).toBeLessThan(1.16)
    })
    // One that stands among taller ones shows only its top: no joints are built where nobody sees them
    expect(jointsOf(5, 5.2, random)).toHaveLength(0)
    expect(jointsOf(5, 4, random).every((y) => y > 3.7)).toBe(true)
  })

  it('is cut in at each joint and worn round at the top, and costs more only where it stands open', () => {
    const open = column(outer)
    const hidden = column(outer, outer.top)
    expect(open.attributes.position.count).toBeGreaterThan(hidden.attributes.position.count * 2)
    expect(hidden.attributes.position.count / 3).toBeLessThan(60)
    open.computeBoundingBox()
    const box = open.boundingBox as THREE.Box3
    expect(box.min.y).toBeCloseTo(-ROOT, 1)
    expect(box.max.y).toBeGreaterThan(outer.top - 0.1)
    expect(box.max.y).toBeLessThan(outer.top + 0.1)
    // The top is narrower than the shaft under it
    const p = open.attributes.position
    let [shaft, rim] = [0, 0]
    const lean = leanAt(outer.x, outer.z)
    for (let i = 0; i < p.count; i++) {
      const down = outer.top - p.getY(i)
      const out = Math.hypot(p.getX(i) - lean[0] * down, p.getZ(i) - lean[1] * down)
      if (down < 0.03) rim = Math.max(rim, out)
      else shaft = Math.max(shaft, out)
    }
    expect(rim).toBeLessThan(shaft - 0.02)
    expect(shaft).toBeLessThan(COLUMN * 1.12)
  })

  it('leans a little, much as the one beside it does', () => {
    for (const c of all) {
      const [lx, lz] = leanAt(c.x, c.z)
      expect(Math.hypot(lx, lz)).toBeLessThan(0.1)
      const beside = leanAt(c.x + 1.5 * COLUMN, c.z + INNER)
      expect(Math.hypot(beside[0] - lx, beside[1] - lz)).toBeLessThan(0.05)
    }
    expect(Math.max(...all.map((c) => Math.hypot(...leanAt(c.x, c.z))))).toBeGreaterThan(0.02)
  })

  it('leaves broken lengths at the foot: six sides, both ends closed', () => {
    const g = drum(0.6, 0.3, 4)
    expect(g.attributes.position.count / 3).toBe(12 + 8)
    g.computeBoundingBox()
    expect((g.boundingBox as THREE.Box3).max.x).toBeCloseTo(0.3, 5)
  })
})

describe('a puffin\'s wings', () => {
  it('are shorter and much narrower than a ptarmigan\'s, and come to a point', () => {
    expect(WING).toBeLessThan(GROUSE_WING * 0.8)
    for (const u of [0, 0.3, 0.6]) {
      const [front, back] = wingEdges(u)
      const [gFront, gBack] = grouseEdges(u)
      expect(front - back).toBeGreaterThan(0.03)
      expect(front - back).toBeLessThan((gFront - gBack) * 0.65)
    }
    const [front, back] = wingEdges(1)
    expect(front - back).toBeLessThan(0.004)
    // Swept back: the tip lies behind the shoulder
    expect(front).toBeLessThan(wingEdges(0)[1] + 0.03)
  })

  it('carry what the wing material reads: a side, how far out, how far back', () => {
    const g = wingGeometry()
    const { position, aWing } = g.attributes
    expect(aWing.count).toBe(position.count)
    let reach = 0
    for (let i = 0; i < position.count; i++) {
      expect(Math.sign(position.getX(i))).toBe(aWing.getX(i))
      reach = Math.max(reach, Math.abs(position.getX(i)))
    }
    expect(reach).toBeGreaterThan(WING)
    expect(reach).toBeLessThan(WING + 0.06)
  })

  it('are beaten across the body when it stands: nearly as upright as the bird itself', () => {
    expect(Math.abs(TIPPED - UPRIGHT)).toBeLessThan(0.4)
    expect(TIPPED).toBeGreaterThan(1)
  })
})
