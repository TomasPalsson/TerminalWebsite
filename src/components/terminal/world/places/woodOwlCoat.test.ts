import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { birdMaterial } from './birdsLook'
import { SCAN, flyingCoat } from './woodOwlCoat'

const SHADER = { uniforms: {}, vertexShader: 'void main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <emissivemap_fragment>\n}' }
const compiled = (material: THREE.Material) => {
  const shader = { ...SHADER, uniforms: {} as Record<string, unknown> }
  material.onBeforeCompile(shader as never, null as never)
  return shader
}
const LOOK = { rim: 0.3, lift: 0.14 }
const bright = (c: number[]) => 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2]

describe('the flying owl\u2019s coat', () => {
  const drawn = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })

  it('is a copy of the drawn bird\u2019s material, matt as feathers are', () => {
    const coat = flyingCoat(drawn, LOOK)
    expect(coat).not.toBe(drawn)
    expect(drawn.roughness).toBe(0.4)
    expect(coat.roughness).toBeGreaterThan(0.85)
  })

  it('paints the scan\u2019s colours over the white, by which way a feather faced before the bones moved it', () => {
    const shader = compiled(flyingCoat(drawn, LOOK))
    expect(shader.vertexShader).toContain('vOwlUp = normal.z')
    expect(shader.fragmentShader).toContain('#include <map_fragment>')
    expect(shader.fragmentShader).toContain('owlSpeck')
    expect(compiled(flyingCoat(drawn, LOOK, 'y')).vertexShader).toContain('vOwlUp = normal.y')
  })

  it('keeps the light every bird here gets: the sky on its outline', () => {
    expect(compiled(flyingCoat(drawn, LOOK)).fragmentShader).toContain('birdEdge')
  })

  it('is darker on the back than in front, with bars darker still, and none of it white', () => {
    expect(bright(SCAN.bar)).toBeLessThan(bright(SCAN.back))
    expect(bright(SCAN.back)).toBeLessThan(bright(SCAN.front))
    expect(bright(SCAN.front)).toBeLessThan(0.7)
  })

  it('does not share a compiled program with a bird that is left as drawn', () => {
    expect(flyingCoat(drawn, LOOK).customProgramCacheKey()).not.toBe(birdMaterial(drawn, LOOK).material.customProgramCacheKey())
  })
})
