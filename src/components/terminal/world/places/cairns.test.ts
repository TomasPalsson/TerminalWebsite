import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { groundAt } from '../terrain'
import { FLAME_UP, cairnStones, cairnsGeometry } from './cairnsBuild'
import { cairnLook } from './cairnsLook'
import { KIND } from './stoneSurface'

const welded = (g: THREE.BufferGeometry) => g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
/** Stand-ins for the scanned rocks: lumps of different sizes, none with its middle at the origin */
const shapes = [1, 1.6].map((r) => {
  const g = welded(new THREE.IcosahedronGeometry(r, 1).translate(r, r, 0))
  g.computeBoundingBox()
  return g
})

describe('a cairn', () => {
  const [x, z] = [-6, 12]
  const stones = cairnStones(shapes, x, z, 5)
  const tops = stones.map((s) => {
    s.shape.computeBoundingBox()
    return (s.at?.[1] ?? 0) + (s.shape.boundingBox as THREE.Box3).max.y - groundAt(x, z)
  })

  it('is piled of scanned rocks, each resting in the one below, up to the lantern\'s foot', () => {
    stones.forEach((s) => expect(s.shape.userData.kind).toBe('rock'))
    for (let i = 2; i < stones.length; i++) {
      const foot = (stones[i].at?.[1] ?? 0) + (stones[i].shape.boundingBox as THREE.Box3).min.y - groundAt(x, z)
      expect(foot).toBeLessThan(tops[i - 1])
      expect(tops[i]).toBeGreaterThan(tops[i - 1])
    }
    expect(tops[tops.length - 1]).toBeCloseTo(0.67, 2)
  })

  it('stays about as wide as what stops a walker', () => {
    stones.forEach((s) => {
      const size = (s.shape.boundingBox as THREE.Box3).getSize(new THREE.Vector3())
      expect(Math.hypot((s.at?.[0] ?? 0) - x, (s.at?.[2] ?? 0) - z) + Math.max(size.x, size.z) / 2).toBeLessThan(0.55)
    })
  })

  it('says where snow may lie (its ledges: none round the lantern, none on the iron) and how far the flame is', () => {
    const g = cairnsGeometry(shapes)
    const { position, aLook, aCairn } = g.attributes
    let snowed = 0
    for (let i = 0; i < position.count; i++) {
      expect(aCairn.getY(i)).toBeGreaterThan(0)
      if (aCairn.getX(i) <= 0) continue
      snowed++
      expect(aLook.getZ(i)).not.toBe(KIND.iron)
      // Nothing is whiter for being nearer the flame: the stones just under the lantern are bare
      expect(aCairn.getY(i)).toBeGreaterThan(0.2)
    }
    expect(snowed).toBeGreaterThan(100)
    expect(aLook.count).toBe(position.count)
    expect(aCairn.count).toBe(position.count)
  })

  it('measures to the flame from every corner: the capstone is a hand from it, the foot most of a metre', () => {
    const g = cairnsGeometry(shapes)
    const { position, aCairn } = g.attributes
    for (let i = 0; i < position.count; i += 7) {
      const at = new THREE.Vector3().fromBufferAttribute(position, i)
      const nearest = Math.min(...[[-6, 12], [-16, 18], [8, 13]].map(([cx, cz]) => at.distanceTo(new THREE.Vector3(cx, groundAt(cx, cz) + FLAME_UP, cz))))
      if (nearest < 2) expect(aCairn.getY(i)).toBeCloseTo(nearest, 4)
    }
  })

  it('lays its own look over the material it is given, and keeps what that material did', () => {
    const base = new THREE.MeshStandardMaterial()
    base.onBeforeCompile = (shader) => {
      shader.fragmentShader += '// before'
    }
    base.customProgramCacheKey = () => 'given'
    const look = cairnLook(base)
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: 'void main() {\n#include <lights_physical_fragment>\n}' }
    look.onBeforeCompile(shader as never, null as never)
    expect(shader.vertexShader).toContain('vCairn = aCairn')
    expect(shader.fragmentShader).toContain('// before')
    expect(shader.fragmentShader).toContain('vCairn.y')
    expect(shader.fragmentShader).toContain('#include <lights_physical_fragment>')
    expect(shader.uniforms).toHaveProperty('uCairnSky')
    expect(look.customProgramCacheKey()).toBe('given-cairn')
  })
})
