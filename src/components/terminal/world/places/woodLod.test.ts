import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Quality } from '../../quality'
import { LEVELS, Loads, REACH, STEP, Stand, Thinning, drawn, span, type Level, type Reach } from './woodLod'

const TIERS: Quality[] = ['high', 'medium', 'low', 'minimal']
const REACHES = TIERS.map((q) => REACH[q])

/** A row of trees a metre apart going east from the walker, each a triangle, in levels of one mesh each */
function row(count: number, ends: ((reach: Reach) => number) | null = null, loads: Loads | null = null, depth = LEVELS) {
  const spots = Array.from({ length: count }, (_, i) => ({ x: i, z: 0 }))
  const matrices = new Float32Array(count * 16)
  spots.forEach((s, i) => new THREE.Matrix4().makeTranslation(s.x, 0, s.z).toArray(matrices, i * 16))
  const levels = Array.from({ length: depth }, (): Level[] => {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3))
    const load = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2)
    return [{ mesh: new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial(), count), span: { value: new THREE.Vector3() }, load }]
  })
  return { spots, levels, stand: new Stand(spots, matrices, levels, () => 0, loads, ends) }
}

const xsOf = (level: Level) => Array.from({ length: level.mesh.count }, (_, i) => level.mesh.instanceMatrix.array[i * 16 + 12])

describe('what is drawn at which distance', () => {
  it('gives every tier less to draw in full than the tier above', () => {
    REACHES.slice(1).forEach((reach, i) => {
      expect(reach.near).toBeLessThan(REACHES[i].near)
      expect(reach.far).toBeLessThan(REACHES[i].far)
    })
    REACHES.forEach((reach) => expect(reach.far).toBeGreaterThan(reach.near + reach.band + STEP * 2))
    REACHES.forEach((reach) => expect(reach.small).toBeGreaterThan(reach.near + reach.band))
    // The sparsest tree is for the slowest devices alone, and from well past where the lightest has come in
    expect(TIERS.filter((q) => REACH[q].sparse < 1000)).toEqual(['minimal'])
    expect(REACH.minimal.sparse).toBeGreaterThan(REACH.minimal.far + REACH.minimal.band + STEP * 2)
  })

  it('leaves no distance without a tree, and only the bands with two', () => {
    REACHES.forEach((reach) => {
      for (let away = 0; away < 200; away += 0.25) {
        const shown = Array.from({ length: LEVELS }, (_, level) => level).filter((level) => {
          const [from, to] = span(reach, level)
          return away >= from && away < to + reach.band
        })
        const inBand = [reach.near, reach.far, reach.sparse].some((cut) => away >= cut && away < cut + reach.band)
        expect([away, shown.length]).toEqual([away, inBand ? 2 : 1])
      }
    })
  })

  it('keeps in each level whatever could be seen in it before the trees are dealt out again', () => {
    const reach = REACH.high
    expect(drawn(reach.near + reach.band + STEP * 0.9, span(reach, 0), reach.band)).toBe(true)
    expect(drawn(reach.near + reach.band + STEP * 1.1, span(reach, 0), reach.band)).toBe(false)
    expect(drawn(reach.near - STEP * 0.9, span(reach, 1), reach.band)).toBe(true)
    expect(drawn(reach.near - STEP * 1.1, span(reach, 1), reach.band)).toBe(false)
  })
})

describe('a stand of trees', () => {
  it('deals each tree to the levels its distance asks for, at its own spot', () => {
    const { stand, levels } = row(120)
    const reach = REACH.high
    stand.deal(0, 0, reach)
    levels.forEach(([level], k) => {
      const want = Array.from({ length: 120 }, (_, i) => i).filter((x) => drawn(x, span(reach, k), reach.band))
      expect(xsOf(level)).toEqual(want)
      expect(level.mesh.visible).toBe(want.length > 0)
      expect(level.span.value.toArray()).toEqual([...span(reach, k), reach.band])
    })
  })

  it('draws far fewer in full on the weakest tier, and hides a level nobody is in', () => {
    const { stand, levels } = row(30)
    stand.deal(0, 0, REACH.high)
    expect(levels[0][0].mesh.count).toBe(30)
    expect(levels[2][0].mesh.visible).toBe(false)
    stand.deal(0, 0, REACH.minimal)
    expect(levels[0][0].mesh.count).toBeLessThan(26)
  })

  it('lets small things go altogether past where they end', () => {
    const { stand, levels } = row(120, (reach) => reach.small, null, 2)
    stand.deal(0, 0, REACH.minimal)
    const last = Math.max(...levels.flatMap(([level]) => xsOf(level)))
    expect(last).toBeLessThan(REACH.minimal.small + REACH.minimal.band + STEP)
    expect(last).toBeGreaterThan(REACH.minimal.small)
  })

  it('carries a tree\'s load of snow to whatever slot it is drawn from', () => {
    const loads = new Loads(120)
    const { stand, levels } = row(120, null, loads)
    loads.setXY(42, 0.5, 0.8).needsUpdate = true
    stand.deal(60, 0, REACH.high)
    const [near] = levels[0]
    const slot = xsOf(near).indexOf(42)
    expect(slot).toBeGreaterThan(0)
    expect([near.load?.getX(slot), near.load?.getY(slot)]).toEqual([0.5, expect.closeTo(0.8)])
    expect(near.load?.getY(slot + 1)).toBe(0)
    expect(loads.needsUpdate).toBe(false)
  })
})

describe('dealing out again', () => {
  it('waits until the walker has gone a step, or the tier has changed', () => {
    const { stand, levels } = row(120)
    const thinning = new Thinning([stand])
    thinning.step(0, 0, 'high')
    const before = levels[0][0].mesh.count
    thinning.step(0.5, 0, 'high')
    expect(levels[0][0].mesh.count).toBe(before)
    thinning.step(0.5, 0, 'minimal')
    expect(levels[0][0].mesh.count).toBeLessThan(before)
    thinning.step(40, 0, 'minimal')
    expect(xsOf(levels[0][0])).toContain(40)
  })

  it('hides a thing that is let go when all of it is past its distance', () => {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([43, 0, 0, 45, 0, 0, 44, 1, 0], 3))
    geometry.computeBoundingSphere()
    const passing = { mesh: new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()), span: { value: new THREE.Vector3() }, to: (reach: Reach) => reach.near }
    const thinning = new Thinning([], [passing])
    thinning.step(0, 0, 'minimal')
    expect(passing.mesh.visible).toBe(false)
    thinning.step(0, 0, 'high')
    expect(passing.mesh.visible).toBe(true)
    expect(passing.span.value.y).toBe(REACH.high.near)
  })
})

describe('a stand in parts', () => {
  it('may put a tree in one part when it is drawn in full and in another when it is lighter', () => {
    const spots = Array.from({ length: 80 }, (_, i) => ({ x: i, z: 0 }))
    const matrices = new Float32Array(80 * 16)
    spots.forEach((s, i) => new THREE.Matrix4().makeTranslation(s.x, 0, s.z).toArray(matrices, i * 16))
    const level = (): Level => ({ mesh: new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), 80), span: { value: new THREE.Vector3() } })
    const levels = [[level(), level()], [level()], [level()]]
    // In full, odd and even trees are kept apart; lighter, they are one
    const stand = new Stand(spots, matrices, levels, (tree, k) => (k === 0 ? tree % 2 : 0))
    stand.deal(0, 0, REACH.high)
    expect(xsOf(levels[0][0]).every((x) => x % 2 === 0)).toBe(true)
    expect(xsOf(levels[0][1]).every((x) => x % 2 === 1)).toBe(true)
    expect(levels[0][0].mesh.count + levels[0][1].mesh.count).toBe(xsOf(levels[0][0]).length + xsOf(levels[0][1]).length)
    const lighter = xsOf(levels[1][0])
    expect(lighter.some((x) => x % 2 === 0) && lighter.some((x) => x % 2 === 1)).toBe(true)
    expect(Math.min(...lighter)).toBeGreaterThan(REACH.high.near - STEP - 1)
  })
})
