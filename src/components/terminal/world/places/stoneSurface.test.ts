import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { box, rod, type Part } from '../../room/geometry'
import { LOOK, made } from './farmSurface'
import { KIND, glowing, kind, mergeKinds, rock, rounded } from './stoneSurface'

const welded = (g: THREE.BufferGeometry) => g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
const kindsOf = (g: THREE.BufferGeometry) => Array.from({ length: g.attributes.aLook.count }, (_, i) => g.attributes.aLook.getZ(i))

describe('what a part is taken for', () => {
  it('takes brown for timber, sawn if it is a box, and grey and white for stone and snow', () => {
    const parts: Part[] = [{ shape: box(1, 0.1, 0.1, 0.001), color: '#5a4630' }, { shape: rod(0.05, 1, 6), color: '#6e5a3a' }, { shape: box(1, 1, 1, 0.001), color: '#858995' }, { shape: box(1, 1, 1, 0.001), color: '#dfe9f5' }]
    const kinds = new Set(kindsOf(mergeKinds(parts)))
    expect([...kinds].sort()).toEqual([LOOK.plain, LOOK.wood])
    expect(parts[0].shape.userData.sawn).toBe(true)
    expect(parts[1].shape.userData.sawn).toBeUndefined()
    expect(parts[2].shape.userData.look).toBe('plain')
  })

  it('leaves alone what it was told, and numbers its own surfaces clear of the farm\'s', () => {
    const parts: Part[] = [made('smooth', { shape: box(1, 1, 1, 0.001), color: '#5a4630' }), kind('iron', { shape: box(1, 1, 1, 0.001), color: '#5a4630', at: [3, 0, 0] })]
    expect(new Set(kindsOf(mergeKinds(parts)))).toEqual(new Set([LOOK.smooth, KIND.iron]))
    expect(Math.min(...Object.values(KIND))).toBeGreaterThan(Math.max(...Object.values(LOOK)))
  })

  it('carries a thing\'s own unwrapping and its glow to every corner', () => {
    const pane = glowing(4, kind('room', { shape: new THREE.BoxGeometry(1, 1, 0.1), color: '#ffffff' }))
    const g = mergeKinds([pane, { shape: box(1, 1, 1, 0.001), color: '#858995', at: [3, 0, 0] }])
    const { aLook, aCoat } = g.attributes
    const mine = Array.from({ length: aLook.count }, (_, i) => i).filter((i) => aLook.getZ(i) === KIND.room)
    expect(mine).toHaveLength(36)
    expect(new Set(mine.map((i) => aLook.getX(i)))).toEqual(new Set([0, 1]))
    mine.forEach((i) => expect(aCoat.getX(i)).toBe(4))
    expect(aCoat.getX(aLook.count - 1)).toBe(0)
  })
})

describe('a scanned rock', () => {
  const shapes = [welded(new THREE.IcosahedronGeometry(1.7, 2).translate(3, 1.7, -2))]

  it('fills the box it is given, about the origin, and does not change the scan', () => {
    const g = rock(shapes, 0, [0.5, 0.2, 0.3])
    g.computeBoundingBox()
    const { min, max } = g.boundingBox as THREE.Box3
    expect(max.toArray().map((v) => +v.toFixed(4))).toEqual([0.5, 0.2, 0.3])
    expect(min.toArray().map((v) => +v.toFixed(4))).toEqual([-0.5, -0.2, -0.3])
    expect(g.userData.kind).toBe('rock')
    expect(shapes[0].userData.kind).toBeUndefined()
  })

  it('is made four times as fine without opening its seams, and rounder, not just cut up', () => {
    const coarse = shapes[0]
    const fine = rounded(coarse)
    expect(fine.index?.count).toBe((coarse.index?.count ?? 0) * 4)
    expect(fine.attributes.uv.count).toBe(fine.attributes.position.count)
    const middle = new THREE.Vector3(3, 1.7, -2)
    const p = new THREE.Vector3()
    const far = (g: THREE.BufferGeometry, from: number) => {
      let sum = 0
      for (let i = from; i < g.attributes.position.count; i++) sum += p.fromBufferAttribute(g.attributes.position, i).distanceTo(middle)
      return sum / (g.attributes.position.count - from)
    }
    // A corner put halfway along an edge of a ball lies inside it; pushed out, it comes most of the way back to the skin
    const flat = new THREE.Vector3().fromBufferAttribute(coarse.attributes.position, 0).add(p.fromBufferAttribute(coarse.attributes.position, 1)).multiplyScalar(0.5).distanceTo(middle)
    expect(flat).toBeLessThan(1.69)
    expect(far(fine, coarse.attributes.position.count)).toBeGreaterThan(1.697)
    expect(far(fine, coarse.attributes.position.count)).toBeLessThan(1.703)
  })
})
