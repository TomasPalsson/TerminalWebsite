import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { renderHook } from '@testing-library/react'
import { assistAim, brushPast, landedWide, lob, newBrush, useTarget, type Target } from './targets'

/** Flies a ball the way the snowballs do, and answers how near it comes to `to` */
function closest(from: THREE.Vector3, velocity: THREE.Vector3, to: THREE.Vector3): number {
  const at = from.clone()
  const v = velocity.clone()
  let best = Infinity
  for (let i = 0; i < 2000 && at.y > -50; i++) {
    v.y -= 9.8 * 0.0125
    at.addScaledVector(v, 0.0125)
    best = Math.min(best, at.distanceTo(to))
  }
  return best
}

describe('aim', () => {
  it('finds the low arc that lands a throw on a point up in a tree', () => {
    const from = new THREE.Vector3(0, 1.4, 0)
    const to = new THREE.Vector3(3, 4.8, -6)
    const v = new THREE.Vector3()
    expect(lob(from, to, 15, 9.8, v)).toBe(true)
    expect(v.length()).toBeCloseTo(15)
    expect(closest(from, v, to)).toBeLessThan(0.3)
    expect(lob(from, new THREE.Vector3(0, 1.4, -100), 15, 9.8, v)).toBe(false)
  })

  it('helps a throw that is nearly at an assisted target onto it, and leaves others alone', () => {
    const tree: Target = { at: new THREE.Vector3(0, 5, -8), r: 1.3, hit: () => {}, assist: true }
    const snowman: Target = { at: new THREE.Vector3(8, 1, 0), r: 1, hit: () => {} }
    renderHook(() => {
      useTarget(tree)
      useTarget(snowman)
    })
    const from = new THREE.Vector3(0, 1.4, 0)
    const out = new THREE.Vector3()
    // A thumb's throw, ten degrees under it
    const nearly = new THREE.Vector3().subVectors(tree.at, from).normalize().applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.17)
    expect(assistAim(from, nearly, 15, 9.8, 0.2, out)).toBe(true)
    expect(closest(from, out, tree.at)).toBeLessThan(tree.r)
    expect(assistAim(from, nearly, 15, 9.8, 0.07, out)).toBe(false)
    // Not helped onto what does not ask for it
    expect(assistAim(from, new THREE.Vector3(1, 0, 0), 15, 9.8, 0.2, out)).toBe(false)
  })

  it('tells a target that wants to know of a ball that came near and fell wide, once, and no other', () => {
    let told = 0
    const ice: Target = { at: new THREE.Vector3(0, 0.3, -10), r: 1.7, hit: () => {}, near: 6, missed: () => told++ }
    const deaf: Target = { at: new THREE.Vector3(0, 0.3, -12), r: 1, hit: () => {} }
    renderHook(() => {
      useTarget(ice)
      useTarget(deaf)
    })
    const brush = newBrush()
    brushPast(new THREE.Vector3(9, 1, -10), brush)
    expect(brush.target).toBeNull()
    brushPast(new THREE.Vector3(4, 0.5, -10), brush)
    brushPast(new THREE.Vector3(3, 0.2, -10), brush)
    expect(brush.target).toBe(ice)
    expect(brush.d).toBeCloseTo(3, 1)
    landedWide(brush)
    landedWide(brush)
    expect(told).toBe(1)
  })
})
