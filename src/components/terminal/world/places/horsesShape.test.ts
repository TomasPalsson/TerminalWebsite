import { describe, expect, it } from 'vitest'
import { EYE, NOSTRIL } from './horsesCoat'
import { buildHair } from './horsesHair'
import { neckPose, toWorld } from './horsesPose'
import { HEAD, TORSO } from './horsesSdf'
import { MUZZLE, buildHorse, crestAt, legOf, neckT } from './horsesShape'

describe('the body', () => {
  const geometry = buildHorse()

  it('stands about 1.35 m at the withers and about 2.3 m long, on the ground', () => {
    geometry.computeBoundingBox()
    const box = geometry.boundingBox
    expect(box?.min.y).toBeGreaterThan(-0.02)
    expect(box?.min.y).toBeLessThan(0.02)
    expect(crestAt(0.3)).toBeGreaterThan(1.3)
    expect(crestAt(0.3)).toBeLessThan(1.5)
    expect((box?.max.z ?? 0) - (box?.min.z ?? 0)).toBeGreaterThan(1.9)
    expect((box?.max.z ?? 0) - (box?.min.z ?? 0)).toBeLessThan(2.5)
  })

  it('stays within the triangle budget for three horses and a few coats of hair', () => {
    const tris = (geometry.index?.count ?? 0) / 3
    expect(tris).toBeLessThan(7000)
    expect((buildHair().index?.count ?? 0) / 3).toBeLessThan(12000)
  })

  it('carries what the shader needs on every vertex', () => {
    const n = geometry.attributes.position.count
    expect(geometry.attributes.aRig.count).toBe(n)
    expect(geometry.attributes.aTone.count).toBe(n)
    expect(geometry.attributes.normal.count).toBe(n)
    for (const v of geometry.attributes.aRig.array) expect(Number.isFinite(v)).toBe(true)
    const normals = geometry.attributes.normal
    for (let i = 0; i < n; i++) expect(Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i))).toBeGreaterThan(0.9)
  })

  it('has the eye and the nostril on the skin of the head', () => {
    expect(Math.abs(HEAD(...EYE))).toBeLessThan(0.003)
    expect(Math.abs(HEAD(...NOSTRIL))).toBeLessThan(0.003)
  })

  it('puts the mane on the crest', () => {
    for (const z of [0.3, 0.6, 0.9]) expect(Math.abs(TORSO(0, crestAt(z), z))).toBeLessThan(0.002)
  })
})

describe('the rig', () => {
  it('follows the neck by how far along it a point is, and the legs only low down', () => {
    expect(neckT(1.0, 0.1)).toBe(0)
    expect(neckT(1.58, 0.95)).toBeGreaterThan(0.95)
    expect(legOf(0.15, 0.3, 0.4)[1]).toBe(1)
    expect(legOf(0, 1.2, 0)[1]).toBe(0)
    expect(legOf(-0.15, 0.3, -0.5)[0]).toBe(3)
  })

  it('brings the muzzle round to the visitor when the neck turns, and puts it back', () => {
    const rest = neckPose(MUZZLE, 1, true, { bend: 0, flex: 0, yaw: 0 })
    expect(rest[0]).toBeCloseTo(0, 5)
    const turned = neckPose(MUZZLE, 1, true, { bend: 0, flex: 0, yaw: 0.8 })
    expect(turned[0]).toBeGreaterThan(0.5)
    const [wx, , wz] = toWorld([0, 0, 1], 10, 0, 20, Math.PI / 2)
    expect(wx).toBeCloseTo(11, 5)
    expect(wz).toBeCloseTo(20, 5)
  })
})
