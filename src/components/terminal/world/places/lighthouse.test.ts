import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { PLACES, SEA_LEVEL, YARD } from '../terrain'
import { LOOK } from './farmSurface'
import { PERIOD, angleAt, lensFacing, lightState, pulseAt, settle, throughPoint } from './lighthouseBehaviour'
import { put, stones, weather } from './lighthouseGeometry'
import { GROUND, LAMP_Y, RAIL_R, SITE, YAW, FLOOR, gallerySeat, toWorld } from './lighthouseLayout'
import { KIND, mergeKinds } from './stoneSurface'

const cabin = { dx: PLACES.cabin.x - SITE.x, dy: YARD + 1.62 - (GROUND + LAMP_Y), dz: PLACES.cabin.z - SITE.z }

describe('the lamp', () => {
  it('sends a beam over the cabin once every nine seconds or so', () => {
    const seconds = Array.from({ length: PERIOD * 20 }, (_, i) => i / 20)
    const hits = seconds.map((t) => throughPoint(angleAt(t), cabin.dx, cabin.dy, cabin.dz))
    const peaks = hits.filter((h, i) => h > 0.9 && h >= (hits[i - 1] ?? 0) && h > (hits[i + 1] ?? 0)).length
    expect(peaks).toBe(2)
    expect(Math.max(...hits)).toBeGreaterThan(0.95)
  })

  it('is dark at the cabin between beams', () => {
    const beside = 0.4 + Math.atan2(-cabin.dz, cabin.dx)
    expect(throughPoint(beside, cabin.dx, cabin.dy, cabin.dz)).toBeLessThan(0.01)
  })

  it('shows a lens face brightest when it points at the viewer, from either side', () => {
    expect(lensFacing(0, 10, 0)).toBeCloseTo(1)
    expect(lensFacing(0, -10, 0)).toBeCloseTo(1)
    expect(lensFacing(0, 0, 10)).toBeLessThan(0.01)
  })

  it('pulses with the beams: twice a turn', () => {
    expect(pulseAt(0)).toBeCloseTo(1)
    expect(pulseAt(Math.PI / 2)).toBeCloseTo(0)
    expect(pulseAt(Math.PI)).toBeCloseTo(1)
  })

  it('fades out and in rather than snapping', () => {
    lightState.on = false
    const first = settle(0.05)
    expect(first).toBeLessThan(1)
    expect(first).toBeGreaterThan(0)
    for (let i = 0; i < 200; i++) settle(0.05)
    expect(lightState.power).toBe(0)
    lightState.on = true
    for (let i = 0; i < 200; i++) settle(0.05)
    expect(lightState.power).toBe(1)
  })
})

describe('the place', () => {
  it('turns its door to the cabin', () => {
    const [x, z] = toWorld(0, 1)
    const [wx, wz] = [x - SITE.x, z - SITE.z]
    const k = Math.hypot(cabin.dx, cabin.dz)
    expect((wx * cabin.dx + wz * cabin.dz) / k).toBeGreaterThan(0.999)
    expect(Math.abs(YAW)).toBeGreaterThan(0)
  })

  it('seats the eyes on the gallery, outside the railing line', () => {
    const [x, y, z] = gallerySeat()
    expect(Math.hypot(x - SITE.x, z - SITE.z)).toBeGreaterThan(RAIL_R + 0.3)
    expect(y - GROUND).toBeCloseTo(FLOOR + 1.62)
  })
})

/** Stand-ins for the scanned rocks, which the tests do not download: as many triangles each, welded and unwrapped as those are */
const ROCKS = [0.8, 1.2].map((tall) => {
  const g = new THREE.IcosahedronGeometry(1, 3).scale(1, tall, 1)
  g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
  return g
})

async function built() {
  const { towerParts } = await import('./lighthouseTower')
  const { hutParts } = await import('./lighthouseHut')
  const { doorParts, hornParts, poleParts } = await import('./lighthouseYard')
  const { wallLayout, strewnParts, rimParts, mooringParts, driftParts } = await import('./lighthouseShore')
  const wall = wallLayout()
  return {
    standing: mergeKinds([...towerParts(), ...hutParts(), ...doorParts(), ...hornParts(), ...poleParts(ROCKS)]),
    lying: mergeKinds([...stones(ROCKS, wall.laid), ...wall.snow, ...strewnParts(ROCKS), ...rimParts(ROCKS), ...mooringParts(), ...driftParts()]),
  }
}

describe('the budget', () => {
  it('keeps what stands up, and so casts a shadow, small', async () => {
    expect((await built()).standing.attributes.position.count / 3).toBeLessThan(21000)
  })

  it('keeps what only lies on the ground small', async () => {
    expect((await built()).lying.attributes.position.count / 3).toBeLessThan(40000)
  })
})

describe('what it is made of', () => {
  it('says of every corner what it is and what lies on it', async () => {
    const { standing } = await built()
    const { aLook, aCoat, position } = weather(standing).attributes
    expect(aLook.count).toBe(position.count)
    expect(aCoat.count).toBe(position.count)
    const kinds = new Set(Array.from({ length: aLook.count }, (_, i) => aLook.getZ(i)))
    for (const name of ['plaster', 'iron', 'room', 'rock'] as const) expect(kinds.has(KIND[name])).toBe(true)
    for (const name of ['plain', 'wood', 'paint', 'smooth'] as const) expect(kinds.has(LOOK[name])).toBe(true)
  })

  it('turns a part the way a builder says it: about the upright first', () => {
    const part = put(new THREE.BoxGeometry(1, 1, 1), '#ffffff', [0, 0, 0], [0.3, 1.1, 0])
    const said = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(0.3, 1.1, 0, 'YXZ'))
    const done = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...(part.turn as [number, number, number])))
    expect(done.distanceTo(said)).toBeLessThan(1e-6)
  })

  it('keeps the shore wet and bare of snow where the sea reaches, and lets the lamps glow', async () => {
    const { lying, standing } = await built()
    const { position, aCoat } = weather(lying).attributes
    const sea = SEA_LEVEL - GROUND
    let washed = 0
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > sea + 0.4) continue
      washed++
      expect(aCoat.getY(i)).toBe(0)
    }
    expect(washed).toBeGreaterThan(100)
    const glow = weather(standing).attributes.aCoat
    expect(Math.max(...Array.from({ length: glow.count }, (_, i) => glow.getX(i)))).toBeGreaterThan(5)
  })
})

describe('the volume mesh', () => {
  it('holds beams, glass and glare in one geometry, so they cost one transparent mesh', async () => {
    const { volumeGeometry } = await import('./lighthouseBeam')
    const kinds = new Set(Array.from(volumeGeometry().attributes.aKind.array))
    expect([...kinds].sort()).toEqual([0, 1, 2])
  })
})
