import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { box, rod } from '../../room/geometry'
import { dressedWith, painted, scannedProp, sleek, stony, timber } from './dressLook'
import { LOOK, lookOf } from './farmSurface'

/** A stand-in for camp.glb: one square named as a prop is, unwrapped over a corner of its picture */
function model(): THREE.Object3D {
  const square = new THREE.PlaneGeometry(1, 1)
  const uv = square.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + uv.getX(i) * 0.25, uv.getY(i) * 0.5)
  const mesh = new THREE.Mesh(square, new THREE.MeshStandardMaterial())
  mesh.name = 'hatchet'
  return new THREE.Group().add(mesh)
}

describe('what things are dressed as', () => {
  it('lays the grain along sawn timber and round a turned piece', () => {
    const [plank, pole] = timber([{ shape: box(1, 0.1, 0.1) }, { shape: rod(0.05, 1) }])
    expect(lookOf(plank)).toBe('wood')
    expect(plank.shape.userData.sawn).toBe(true)
    expect(pole.shape.userData.sawn).toBeUndefined()
  })

  it('tells paint, iron and stone whatever their colour', () => {
    expect(lookOf(painted({ shape: box(1, 1, 1), color: '#ffffff' }))).toBe('paint')
    expect(lookOf(sleek({ shape: box(1, 1, 1), color: '#6d4b2e' }))).toBe('smooth')
    expect(lookOf(stony({ shape: box(1, 1, 1), color: '#3b3e45' }))).toBe('plain')
  })

  it('stands a photographed thing where it belongs and keeps its place on the picture', () => {
    const g = scannedProp(model(), 'hatchet', { at: [3, 1, -2], turn: [0, Math.PI / 2, 0], scale: 2 })
    g.computeBoundingBox()
    const size = g.boundingBox!.getSize(new THREE.Vector3())
    // The square faced +z and was one metre: swung a quarter turn it faces +x, twice the size
    expect(size.x).toBeCloseTo(0, 5)
    expect(size.y).toBeCloseTo(2, 5)
    expect(size.z).toBeCloseTo(2, 5)
    expect(g.boundingBox!.getCenter(new THREE.Vector3()).toArray()).toEqual([3, 1, -2])
    const look = g.attributes.aLook
    for (let i = 0; i < look.count; i++) {
      expect(look.getZ(i)).toBe(LOOK.scan)
      expect(look.getX(i)).toBeGreaterThanOrEqual(0.5)
      expect(look.getX(i)).toBeLessThanOrEqual(0.75)
      expect(look.getY(i)).toBeLessThanOrEqual(0.5)
    }
  })

  it('joins made and photographed things into one geometry', () => {
    const made = [{ shape: box(1, 1, 1), color: '#3a2e25' }]
    const alone = dressedWith(made, [])
    const joined = dressedWith(made, [scannedProp(model(), 'hatchet', { at: [0, 0, 0] })])
    expect(joined.attributes.position.count).toBe(alone.attributes.position.count + 6)
    expect(Object.keys(joined.attributes).sort()).toEqual(['aLook', 'color', 'normal', 'position'])
  })
})
