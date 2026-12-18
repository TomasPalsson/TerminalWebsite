import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { drift } from './cabinGeo'
import { LOOK, lookOf, mergeDressed } from './farmSurface'
import { billet } from './firewood'
import { hatchetAt } from './cabinWoodpile'
import { cordParts } from './cabinBulbs'
import { doorParts } from './cabinDoor'
import { glowGeometry } from './cabinGlowGeometry'
import { shadowCaster } from './cabinShadow'
import { propKit } from './cabinProps'
import { chimneyParts, chimneySnow, icicleParts, roofParts, roofSnow } from './cabinRoof'
import { wallParts } from './cabinWalls'

const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3

describe('cabin geometry', () => {
  const kit = propKit()
  const timber = mergeDressed([...wallParts(), ...doorParts(), ...roofParts(), ...chimneyParts(), ...kit.timber, ...cordParts(), ...icicleParts()])
  const snow = mergeParts([{ shape: roofSnow() }, ...chimneySnow(), ...kit.snow])

  it('stays inside the triangle budget', () => {
    expect(triangles(glowGeometry())).toBeLessThan(2000)
    expect(triangles(timber) + triangles(snow)).toBeLessThan(60000)
  })

  it('casts the moon shadow from a stand-in far lighter than the timber', () => {
    expect(triangles(shadowCaster())).toBeLessThan(triangles(timber) / 10)
  })

  it('lays the roof snow with its outside facing out', () => {
    const g = roofSnow()
    const [pos, index] = [g.attributes.position, g.index!]
    let volume = 0
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(pos, index.getX(i))
      b.fromBufferAttribute(pos, index.getX(i + 1))
      c.fromBufferAttribute(pos, index.getX(i + 2))
      volume += a.dot(b.cross(c)) / 6
    }
    expect(volume).toBeGreaterThan(0)
  })

  it('says what every board, stone and log is made of', () => {
    const looks = timber.attributes.aLook
    const seen = new Set<number>()
    for (let i = 0; i < looks.count; i++) seen.add(looks.getZ(i))
    for (const look of ['plain', 'wood', 'paint', 'smooth', 'bark', 'end'] as const) expect(seen.has(LOOK[look])).toBe(true)
    expect(wallParts().filter((p) => lookOf(p) === 'wood').length).toBeGreaterThan(150)
    expect(chimneyParts().filter((p) => lookOf(p) === 'plain').length).toBeGreaterThan(60)
  })

  it('splits firewood into rounds, halves and wedges that show their rings at both ends', () => {
    for (const share of [1, 0.5, 0.36]) {
      const parts = billet(0.07, 0.5, share, '#3a2c20', '#e8c892')
      expect(parts.filter((p) => lookOf(p) === 'end')).toHaveLength(2)
      expect(parts.filter((p) => lookOf(p) === 'wood')).toHaveLength(share < 1 ? 2 : 0)
      const ends = parts.filter((p) => lookOf(p) === 'end').map((p) => p.shape.attributes.normal.getY(0))
      expect(ends).toEqual([1, -1])
    }
  })

  it('packs the drifts highest against the wall and thins them to nothing away from it', () => {
    const g = drift(6, 1.2, 0.5, 3)
    const pos = g.attributes.position
    g.computeBoundingBox()
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(0)
    expect(g.boundingBox!.max.y).toBeLessThan(0.75)
    // Ten corners to a row, from the wall out: the first is the crest, the last lies on the ground
    let [crest, toe] = [0, 0]
    for (let i = 0; i < pos.count; i += 10) {
      expect(pos.getZ(i)).toBe(0)
      crest = Math.max(crest, pos.getY(i))
      toe = Math.max(toe, pos.getY(i + 9))
    }
    expect(crest).toBeGreaterThan(0.3)
    expect(toe).toBe(0)
    for (let i = 0; i < g.attributes.normal.count; i++) expect(g.attributes.normal.getY(i)).toBeGreaterThan(0)
  })

  it('strikes the hatchet into the top of the chopping block', () => {
    const { at, scale = 1 } = hatchetAt()
    expect(Math.hypot(at[0] - 3.05, at[2] - 6.68)).toBeLessThan(0.3 * scale)
    expect(at[1]).toBeGreaterThan(-0.98)
  })
})
