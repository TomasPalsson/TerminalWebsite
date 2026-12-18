import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { boardMaterial } from './pierLook'

describe('boardMaterial', () => {
  it('falls back on the unbumped normal where the bump gives something that is not a number', () => {
    const material = boardMaterial(new THREE.Texture(), new THREE.Texture(), 0.9)
    const shader = { fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <map_fragment>\n#include <lights_physical_fragment>', vertexShader: '', uniforms: {} }
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer)
    const after = shader.fragmentShader.split('#include <normal_fragment_maps>')[1]
    expect(after).toMatch(/^\s*if \(any\(isnan\(normal\)\) \|\| any\(isinf\(normal\)\)\) normal = nonPerturbedNormal;/)
  })
})
