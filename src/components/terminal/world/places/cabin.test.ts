import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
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
  const timber = mergeParts([...wallParts(), ...doorParts(), ...roofParts(), ...chimneyParts(), ...kit.timber, ...cordParts()])
  const snow = mergeParts([{ shape: roofSnow() }, ...chimneySnow(), ...kit.snow, ...icicleParts()])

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
})
