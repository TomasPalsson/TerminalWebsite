import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { LINE_KINDS } from './pierLines'
import { movingPieces } from './pierMoving'
import { Strand } from './pierStrand'

describe('strand with rigid pieces', () => {
  const strand = new Strand(LINE_KINDS, 4, 3, movingPieces())
  const position = strand.geometry.attributes.position
  const tubes = LINE_KINDS.length * 5 * 3

  it('indexes every piece vertex and keeps the tubes in front', () => {
    expect(strand.geometry.index?.count).toBeGreaterThan(position.count - tubes)
    expect(position.count).toBeGreaterThan(tubes)
  })

  it('moves a piece by its matrix and leaves the others alone', () => {
    const [bellFirst, floatFirst] = [tubes, tubes + movingPieces()[0].attributes.position.count]
    const before = position.getY(floatFirst)
    strand.move(0, new THREE.Matrix4().makeTranslation(0, 10, 0))
    expect(position.getY(bellFirst)).toBeGreaterThan(5)
    expect(position.getY(floatFirst)).toBe(before)
  })

  it('turns the normals with the piece', () => {
    strand.move(1, new THREE.Matrix4().makeRotationZ(Math.PI))
    const first = tubes + movingPieces()[0].attributes.position.count
    const n = strand.geometry.attributes.normal
    expect(Math.hypot(n.getX(first), n.getY(first), n.getZ(first))).toBeCloseTo(1, 3)
  })
})
