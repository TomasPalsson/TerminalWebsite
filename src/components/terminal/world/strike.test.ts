import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { keep, strike, texturesOf } from './strike'

const picture = () => new THREE.DataTexture(new Uint8Array(4), 1, 1)

/** A mesh with a picture on its material, and spies on what freeing it calls */
function prop(material: THREE.Material = new THREE.MeshStandardMaterial({ map: picture() })) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
  const map = texturesOf(material)[0]
  return { mesh, shape: vi.spyOn(mesh.geometry, 'dispose'), map: vi.spyOn(map, 'dispose'), material: vi.spyOn(material, 'dispose') }
}

describe('striking the set', () => {
  it('frees shapes and pictures all the way down, and leaves the materials their shaders', () => {
    const stage = new THREE.Group()
    const [near, deep] = [prop(), prop()]
    stage.add(near.mesh, new THREE.Group().add(deep.mesh))
    expect(strike(stage)).toBe(4)
    for (const one of [near, deep]) {
      expect(one.shape).toHaveBeenCalledTimes(1)
      expect(one.map).toHaveBeenCalledTimes(1)
      expect(one.material).not.toHaveBeenCalled()
    }
  })

  it('finds the pictures among a shader\'s uniforms, alone or in a row', () => {
    const [one, two, three] = [picture(), picture(), picture()]
    const material = new THREE.ShaderMaterial({ uniforms: { uOne: { value: one }, uRow: { value: [two, three] }, uTime: { value: 0 } } })
    expect(texturesOf(material)).toEqual([one, two, three])
  })

  it('frees what two meshes share only once', () => {
    const first = prop()
    const second = new THREE.Mesh(first.mesh.geometry, first.mesh.material)
    strike(new THREE.Group().add(first.mesh, second))
    expect(first.shape).toHaveBeenCalledTimes(1)
    expect(first.map).toHaveBeenCalledTimes(1)
  })

  it('leaves a downloaded model on the card, and frees a copy made of it', () => {
    const model = prop()
    keep(model.mesh)
    const copy = new THREE.Mesh(model.mesh.geometry.clone(), model.mesh.material)
    const copied = vi.spyOn(copy.geometry, 'dispose')
    strike(new THREE.Group().add(model.mesh, copy))
    expect(model.shape).not.toHaveBeenCalled()
    expect(model.map).not.toHaveBeenCalled()
    expect(copied).toHaveBeenCalledTimes(1)
  })

  it('leaves kept pictures, wherever they are shown', () => {
    const scan = keep(picture())
    const shown = prop(new THREE.MeshStandardMaterial({ map: scan }))
    strike(shown.mesh)
    expect(shown.map).not.toHaveBeenCalled()
    expect(shown.shape).toHaveBeenCalledTimes(1)
  })

  it('frees the bones of a skinned copy and the places of an instanced mesh', () => {
    const skinned = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())
    skinned.bind(new THREE.Skeleton([new THREE.Bone()]))
    const bones = vi.spyOn(skinned.skeleton, 'dispose')
    const many = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), 3)
    const places = vi.spyOn(many, 'dispose')
    strike(new THREE.Group().add(skinned, many))
    expect(bones).toHaveBeenCalledTimes(1)
    expect(places).toHaveBeenCalledTimes(1)
  })
})
