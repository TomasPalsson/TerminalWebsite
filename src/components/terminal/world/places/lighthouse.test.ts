import { describe, expect, it } from 'vitest'
import { PLACES, YARD } from '../terrain'
import { PERIOD, angleAt, lensFacing, lightState, pulseAt, settle, throughPoint } from './lighthouseBehaviour'
import { GROUND, LAMP_Y, RAIL_R, SITE, YAW, FLOOR, gallerySeat, toWorld } from './lighthouseLayout'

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

describe('the budget', () => {
  it('keeps what stands up, and so casts a shadow, small', async () => {
    const { mergeParts } = await import('../../room/geometry')
    const { towerParts } = await import('./lighthouseTower')
    const { hutParts } = await import('./lighthouseHut')
    const { doorParts, hornParts, poleParts } = await import('./lighthouseYard')
    const g = mergeParts([...towerParts(), ...hutParts(), ...doorParts(), ...hornParts(), ...poleParts()])
    expect(g.attributes.position.count / 3).toBeLessThan(18000)
  })

  it('keeps what only lies on the ground small', async () => {
    const { mergeParts } = await import('../../room/geometry')
    const { wallParts, strewnParts, rimParts, mooringParts, driftParts } = await import('./lighthouseShore')
    const g = mergeParts([...wallParts().parts, ...strewnParts(), ...rimParts(), ...mooringParts(), ...driftParts()])
    expect(g.attributes.position.count / 3).toBeLessThan(28000)
  })
})

describe('the volume mesh', () => {
  it('holds beams, glass and glare in one geometry, so they cost one transparent mesh', async () => {
    const { volumeGeometry } = await import('./lighthouseBeam')
    const kinds = new Set(Array.from(volumeGeometry().attributes.aKind.array))
    expect([...kinds].sort()).toEqual([0, 1, 2])
  })
})
