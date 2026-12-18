import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { birdMaterial } from './birdsLook'

const SHADER = { uniforms: {}, vertexShader: 'void main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}', fragmentShader: 'void main() {\n#include <emissivemap_fragment>\n}' }
const compiled = (material: THREE.Material) => {
  const shader = { ...SHADER, uniforms: {} as Record<string, unknown> }
  material.onBeforeCompile(shader as never, null as never)
  return shader
}

describe('a bird material', () => {
  const from = new THREE.MeshStandardMaterial({ color: '#445566' })

  it('is a copy: the fetched model keeps its own', () => {
    const { material } = birdMaterial(from, {})
    expect(material).not.toBe(from)
    expect(material.color.getHexString()).toBe('445566')
    expect(from.customProgramCacheKey()).not.toBe(material.customProgramCacheKey())
  })

  it('catches the sky on its outline, and leaves the vertices alone without a neck', () => {
    const shader = compiled(birdMaterial(from, { rim: 0.4 }).material)
    expect(shader.fragmentShader).toContain('birdEdge')
    expect(shader.vertexShader).toBe(SHADER.vertexShader)
    expect(Object.keys(shader.uniforms)).toEqual([])
  })

  it('with a neck, turns what is above it by the angles handed back', () => {
    const { material, head } = birdMaterial(from, { neck: { x: 0.1, y: 0.3, z: 0.2, soft: 0.05 } })
    const shader = compiled(material)
    expect(shader.vertexShader).toContain('uniform float uYaw')
    expect(shader.vertexShader).toContain('fromNeck')
    expect(shader.uniforms.uYaw).toBe(head.uYaw)
    expect(shader.uniforms.uNod).toBe(head.uNod)
    expect((shader.uniforms.uNeck as { value: THREE.Vector4 }).value.toArray()).toEqual([0.1, 0.3, 0.2, 0.05])
  })

  it('does not share a compiled program between birds that differ', () => {
    const keys = [birdMaterial(from, {}), birdMaterial(from, { rim: 0.9 }), birdMaterial(from, { neck: { x: 0, y: 0, z: 0, soft: 1 } })].map((b) => b.material.customProgramCacheKey())
    expect(new Set(keys).size).toBe(3)
  })
})
