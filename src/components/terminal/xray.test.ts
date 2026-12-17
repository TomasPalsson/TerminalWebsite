import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { applyXray } from './xray'

describe('applyXray', () => {
  it('gives a material shared by several meshes its own colours back', () => {
    const shared = new THREE.MeshStandardMaterial({ emissive: '#102030', emissiveIntensity: 0.3 })
    const root = new THREE.Group()
    root.add(new THREE.Mesh(undefined, shared), new THREE.Mesh(undefined, shared))

    const restore = applyXray(root)
    expect(shared.wireframe).toBe(true)
    restore()
    expect(shared.wireframe).toBe(false)
    expect(shared.emissive.getHexString()).toBe('102030')
    expect(shared.emissiveIntensity).toBe(0.3)
  })
})
