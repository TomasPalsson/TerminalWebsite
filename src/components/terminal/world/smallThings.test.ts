import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { edgeAt } from './ice'
import { RIDGES, ridgeGeometry, ridgePlates } from './lakeRidge'
import { FINE, mergeFine } from './places/fineLook'
import { armGeometry, armsLayout, signParts } from './signParts'
import { markerParts, sledgeParts } from './sledgeParts'
import { ball, bodyParts, hatParts, headParts } from './snowmanParts'

const kindsOf = (g: THREE.BufferGeometry) => new Set(Array.from({ length: g.attributes.aLook.count }, (_, i) => g.attributes.aLook.getZ(i)))
const boxOf = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox()
  return g.boundingBox as THREE.Box3
}

describe('the signpost', () => {
  it('gives every board its own strip of the picture of names, counted from the top', () => {
    const rows = armsLayout().length
    for (const row of [0, 4, rows - 1]) {
      const uv = armGeometry(row, rows).attributes.uv
      const v = Array.from({ length: uv.count }, (_, i) => uv.getY(i))
      expect(Math.min(...v)).toBeGreaterThanOrEqual(1 - (row + 1) / rows)
      expect(Math.max(...v)).toBeLessThanOrEqual(1 - row / rows)
    }
  })

  it('is one shape: a post, boards that can be read, nails and snow', () => {
    const g = mergeFine(signParts())
    expect(kindsOf(g).has(FINE.sign)).toBe(true)
    const box = boxOf(g)
    expect(box.max.y).toBeGreaterThan(2.7)
    expect(box.max.y).toBeLessThan(2.8)
    expect(box.min.y).toBeLessThan(0)
  })
})

describe('a snowman', () => {
  it('is rolled of balls that are not round but sit flat', () => {
    const g = ball(0.4, 1)
    const p = g.attributes.position
    const radii = Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getY(i), p.getZ(i)))
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.02)
    expect(Math.max(...radii)).toBeLessThan(0.44)
    expect(boxOf(g).min.y).toBeCloseTo(-0.328, 3)
  })

  it('stays inside what a snowball is aimed at, arms apart', () => {
    const body = boxOf(mergeFine(bodyParts('#a5261f')))
    expect(body.max.y).toBeLessThan(1.4)
    expect(body.min.y).toBeGreaterThan(-0.05)
    expect(body.max.x).toBeLessThan(0.85)
    expect(kindsOf(mergeFine(bodyParts('#a5261f')))).toEqual(new Set([FINE.packed, FINE.knit, FINE.twig, 4]))
    expect(boxOf(mergeFine(headParts())).max.z).toBeGreaterThan(0.36)
    expect(boxOf(mergeFine(hatParts('#17181b'))).max.y).toBeCloseTo(0.218, 3)
  })
})

describe('the sledge', () => {
  it('keeps its footprint: runners on the snow, the seat where it was', () => {
    const box = boxOf(mergeFine(sledgeParts()))
    expect(box.min.y).toBeCloseTo(0, 2)
    expect(box.max.z).toBeCloseTo(0.62, 1)
    expect(box.min.z).toBeGreaterThan(-1.2)
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(0.26)
    expect(kindsOf(mergeFine(sledgeParts())).has(FINE.rope)).toBe(true)
  })

  it('starts between two poles a head high', () => {
    const box = boxOf(mergeFine(markerParts(1)))
    expect(box.max.y).toBeGreaterThan(1.4)
    expect(box.max.y).toBeLessThan(1.6)
  })
})

describe('the pressure ridges', () => {
  const plates = ridgePlates()

  it('lie on the ice, short of the shore, and away from the ways in', () => {
    expect(plates.length).toBeGreaterThan(30)
    for (const plate of plates) {
      const a = Math.atan2(plate.z, plate.x)
      expect(Math.hypot(plate.x, plate.z)).toBeLessThan(edgeAt(a) * 0.8)
      expect(RIDGES.some(({ from, to }) => a > from - 0.1 && a < to + 0.1)).toBe(true)
      // The cabin lies north (-z) and the sledge run comes in from the west (-x)
      expect(plate.z).toBeGreaterThan(0)
    }
  })

  it('stand no higher than a knee and say where their broken rims are', () => {
    const g = ridgeGeometry()
    const box = boxOf(g)
    expect(box.max.y).toBeLessThan(0.6)
    expect(box.max.y).toBeGreaterThan(0.15)
    const edge = g.attributes.aEdge
    expect(edge.count).toBe(g.attributes.position.count)
    expect(new Set(Array.from(edge.array as Float32Array))).toEqual(new Set([0, 1]))
  })
})
