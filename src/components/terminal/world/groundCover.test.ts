import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Quality } from '../quality'
import { COVER, Ring, STEP, reachFor, type Cover, type Dealt } from './groundCoverRing'
import { STALKS, TUFT, stalksGeometry, trianglesOf, tuftGeometry } from './groundCoverShapes'
import { PATCH, coverSpots, patchesOf, type Spot } from './groundCoverSpots'
import { THIN, heath } from './heath'
import { PLACES, SEA_LEVEL, groundAt, shoreAt } from './terrain'

const TIERS: Quality[] = ['high', 'medium', 'low', 'minimal']
const spots = coverSpots()

describe('where frozen grass stands', () => {
  it('is the same every time, on dry land, and mostly tufts', () => {
    expect(coverSpots()).toBe(spots)
    expect(spots.length).toBeGreaterThan(2000)
    expect(spots.length).toBeLessThan(20000)
    spots.forEach((s) => expect(groundAt(s.x, s.z)).toBeGreaterThan(SEA_LEVEL + 0.4))
    const stalks = spots.filter((s) => s.kind === 'stalks').length
    expect(stalks / spots.length).toBeGreaterThan(0.04)
    expect(stalks / spots.length).toBeLessThan(0.2)
  })

  it('is in the heath, along the shore, by the rocks and by the fold: nowhere else', () => {
    const inHeath = spots.filter((s) => heath().at(s.x, s.z) > THIN - 0.1)
    const onShore = spots.filter((s) => s.z - shoreAt(s.x) < 12)
    expect(inHeath.length).toBeGreaterThan(spots.length * 0.5)
    expect(onShore.length).toBeGreaterThan(100)
    // The yard in front of the cabin door is kept clear
    expect(spots.filter((s) => Math.hypot(s.x - PLACES.cabin.x, s.z - PLACES.cabin.z) < 9)).toHaveLength(0)
  })

  it('sorts a kind by the square of land it stands in, losing none', () => {
    const tufts = patchesOf(spots, 'tuft')
    expect(tufts.count).toBe(spots.filter((s) => s.kind === 'tuft').length)
    expect(tufts.starts[tufts.starts.length - 1]).toBe(tufts.count)
    for (let q = 0; q + 1 < tufts.starts.length; q++) {
      for (let k = tufts.starts[q]; k < tufts.starts[q + 1]; k++) {
        expect(Math.floor((tufts.at[k * 2] + 144) / PATCH)).toBe(q % tufts.across)
        expect(Math.floor((tufts.at[k * 2 + 1] + 144) / PATCH)).toBe(Math.floor(q / tufts.across))
      }
    }
    // Each stands on the ground where it is said to be
    const k = Math.floor(tufts.count / 2)
    expect(tufts.matrices[k * 16 + 12]).toBeCloseTo(tufts.at[k * 2], 5)
    expect(tufts.matrices[k * 16 + 13]).toBeCloseTo(groundAt(tufts.at[k * 2], tufts.at[k * 2 + 1]) - 0.02, 4)
  })
})

describe('the shapes', () => {
  it('cost what they are said to, and root at the ground', () => {
    const [tuft, stalks] = [tuftGeometry(), stalksGeometry()]
    expect(trianglesOf(tuft)).toBe(TUFT.bent * 3 + TUFT.stiff)
    expect(trianglesOf(stalks)).toBe(STALKS * 6 + 18)
    for (const g of [tuft, stalks]) {
      const { position, aBend } = g.attributes
      for (let i = 0; i < position.count; i++) {
        expect(position.getY(i)).toBeGreaterThanOrEqual(0)
        // What is in the ground does not move in the wind
        if (position.getY(i) === 0) expect(aBend.getX(i)).toBe(0)
        expect(aBend.getX(i)).toBeLessThanOrEqual(1)
      }
    }
    expect(Math.max(...(tuft.attributes.position.array as Float32Array).filter((_, i) => i % 3 === 1))).toBeLessThan(0.5)
  })

  it('keeps every tier inside its budget: 25k triangles on high, and less on each tier below', () => {
    const cost = (c: Cover) => c.tufts * trianglesOf(tuftGeometry()) + c.stalks * trianglesOf(stalksGeometry())
    expect(cost(COVER.high)).toBeLessThanOrEqual(25000)
    TIERS.slice(1).forEach((tier, i) => {
      expect(cost(COVER[tier])).toBeLessThan(cost(COVER[TIERS[i]]))
      expect(COVER[tier].reach).toBeLessThan(COVER[TIERS[i]].reach)
    })
    expect(cost(COVER.minimal)).toBeLessThan(2500)
    expect(COVER.minimal.stalks).toBe(0)
  })
})

/** A square field of tufts a metre apart round the origin, and a ring to draw them */
function field(half: number, room: number) {
  const made: Spot[] = []
  for (let x = -half; x <= half; x++) for (let z = -half; z <= half; z++) made.push({ x, z, kind: 'tuft', size: 1 })
  const patches = patchesOf(made, 'tuft')
  const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), room)
  const dealt: Dealt = { patches, mesh, most: (cover) => Math.min(room, cover.tufts) }
  return { patches, mesh, ring: new Ring([dealt], { value: new THREE.Vector2() }) }
}
const drawnAt = (mesh: THREE.InstancedMesh) => Array.from({ length: mesh.count }, (_, i) => [mesh.instanceMatrix.array[i * 16 + 12], mesh.instanceMatrix.array[i * 16 + 14]])

describe('the ring', () => {
  const sparse: Cover = { reach: 6, band: 2, tufts: 1000, stalks: 0, share: 1 }

  it('draws everything within reach and nothing beyond', () => {
    const { mesh, ring } = field(20, 1000)
    ring.deal(3, -2, sparse)
    const drawn = drawnAt(mesh)
    expect(drawn.length).toBeGreaterThan(90)
    drawn.forEach(([x, z]) => expect(Math.hypot(x - 3, z + 2)).toBeLessThan(sparse.reach))
    expect(drawn.length).toBe([...Array(41 * 41).keys()].filter((k) => Math.hypot((k % 41) - 20 - 3, Math.floor(k / 41) - 20 + 2) < sparse.reach).length)
  })

  it('has every tuft that is seen already dealt, however far the walker goes before the next deal', () => {
    const { mesh, ring } = field(20, 1000)
    ring.deal(0, 0, sparse)
    const drawn = new Set(drawnAt(mesh).map(([x, z]) => `${x},${z}`))
    const shown = ring.reach.value.y
    expect(shown).toBeLessThanOrEqual(sparse.reach - STEP)
    // From anywhere within the step that is not dealt for, whatever stands within sight was dealt
    for (let a = 0; a < 6.28; a += 0.3) {
      const [wx, wz] = [Math.cos(a) * STEP * 0.6, Math.sin(a) * STEP * 0.6]
      for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) if (Math.hypot(x - wx, z - wz) < shown) expect(drawn.has(`${x},${z}`)).toBe(true)
    }
    expect(ring.reach.value.x).toBeLessThan(shown)
  })

  it('draws in rather than leave gaps where the grass is thicker than it may draw', () => {
    const { patches, mesh, ring } = field(20, 60)
    const wide: Cover = { ...sparse, reach: 15, band: 4, tufts: 60 }
    const reach = reachFor(patches, 0, 0, wide.reach, 1, 60)
    expect(reach).toBeLessThan(6)
    ring.deal(0, 0, wide)
    expect(mesh.count).toBeLessThanOrEqual(60)
    expect(mesh.count).toBeGreaterThan(40)
    // The nearest are all there: nothing is missing inside the ring that is shown
    const drawn = new Set(drawnAt(mesh).map(([x, z]) => `${x},${z}`))
    for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) if (Math.hypot(x, z) < ring.reach.value.y) expect(drawn.has(`${x},${z}`)).toBe(true)
  })

  it('deals again only when the walker has gone a step or the device has changed its mind', () => {
    const { mesh, ring } = field(20, 1000)
    ring.step(0, 0, 'high')
    const before = mesh.instanceMatrix.version
    ring.step(0.3, 0.2, 'high')
    expect(mesh.instanceMatrix.version).toBe(before)
    ring.step(2, 0, 'high')
    expect(mesh.instanceMatrix.version).toBeGreaterThan(before)
    const many = mesh.count
    ring.step(2, 0, 'minimal')
    expect(mesh.count).toBeLessThan(many)
    expect(mesh.count).toBeLessThanOrEqual(COVER.minimal.tufts)
  })

  it('uses a smaller share of the spots on a slower device, and always the same ones', () => {
    const { mesh, ring } = field(8, 1000)
    ring.deal(0, 0, { ...sparse, share: 1 })
    const all = mesh.count
    ring.deal(0, 0, { ...sparse, share: 0.5 })
    const half = drawnAt(mesh).map(([x, z]) => `${x},${z}`)
    expect(half.length).toBeGreaterThan(all * 0.3)
    expect(half.length).toBeLessThan(all * 0.7)
    ring.deal(0.4, 0, { ...sparse, share: 0.5 })
    const again = new Set(drawnAt(mesh).map(([x, z]) => `${x},${z}`))
    expect(half.filter((key) => again.has(key)).length).toBeGreaterThan(half.length * 0.9)
  })
})
