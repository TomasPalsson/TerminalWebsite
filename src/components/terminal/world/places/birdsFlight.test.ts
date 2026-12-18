import { describe, expect, it } from 'vitest'
import { Route, bankFor, eased, easedSpeed, newPose, onLane, perchToPerch, rowing, type Lane, type Perch } from './birdsFlight'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const hill = (x: number, z: number) => 2 * Math.sin(x * 0.1) + Math.cos(z * 0.13)
const A: Perch = { x: 0, y: hill(0, 0), z: 0, face: 0.4 }
const B: Perch = { x: 14, y: hill(14, -9) + 3, z: -9, face: -2 }

describe('a flight from perch to perch', () => {
  const route = new Route(perchToPerch(A, B, hill, 1, 6))

  it('starts on the one and ends on the other', () => {
    const [start, end] = [route.at(0, 8, newPose()), route.at(route.length, 8, newPose())]
    expect([start.x, start.y, start.z]).toEqual([A.x, A.y, A.z])
    expect(end.x).toBeCloseTo(B.x, 5)
    expect(end.y).toBeCloseTo(B.y, 5)
    expect(end.z).toBeCloseTo(B.z, 5)
  })

  it('leaves the way the bird faced and lands the way the perch faces', () => {
    expect(Math.abs(wrap(route.at(0.3, 8, newPose()).heading - A.face))).toBeLessThan(0.35)
    expect(Math.abs(wrap(route.at(route.length - 0.3, 8, newPose()).heading - B.face))).toBeLessThan(0.35)
  })

  it('never goes under the ground, and clears it well in the middle', () => {
    for (let s = 0; s <= route.length; s += 0.5) {
      const p = route.at(s, 8, newPose())
      expect(p.y).toBeGreaterThan(hill(p.x, p.z) - 0.01)
      if (s > 6 && s < route.length - 6) expect(p.y).toBeGreaterThan(hill(p.x, p.z) + 1.5)
    }
  })

  it('faces the way it moves', () => {
    for (let s = 1; s < route.length - 1; s += 1.3) {
      const [a, b, here] = [route.at(s - 0.2, 8, newPose()), route.at(s + 0.2, 8, newPose()), route.at(s, 8, newPose())]
      expect(Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - here.heading))).toBeLessThan(0.3)
    }
  })

  it('banks into its turns: the wing on the inside of the turn is the low one', () => {
    let turning = 0
    for (let s = 3; s < route.length - 4; s += 0.7) {
      const [a, b, here] = [route.at(s - 0.6, 8, newPose()), route.at(s + 0.6, 8, newPose()), route.at(s, 8, newPose())]
      const turn = wrap(b.heading - a.heading)
      if (Math.abs(turn) < 0.12) continue
      turning++
      // Heading grows when it turns towards +x, which is its left; rolling negative drops the left wing
      expect(Math.sign(here.bank)).toBe(-Math.sign(turn))
    }
    expect(turning).toBeGreaterThan(5)
  })

  it('never turns tighter than a bird at speed can, whichever way round and wherever the other perch is', () => {
    const behind: Perch = { x: -2, y: A.y, z: -6, face: A.face }
    for (const [to, side] of [[B, 1], [B, -1], [behind, 1], [behind, -1]] as const) {
      const way = new Route(perchToPerch(A, to, hill, side, 6))
      let was = way.at(0, 8, newPose()).heading
      for (let s = 0.5; s <= way.length; s += 0.5) {
        const heading = way.at(s, 8, newPose()).heading
        expect(Math.abs(wrap(heading - was)) / 0.5).toBeLessThan(0.3)
        was = heading
      }
    }
  })

  it('goes round the other way when told to', () => {
    const other = new Route(perchToPerch(A, B, hill, -1, 6))
    const [one, two] = [route.at(route.length / 2, 8, newPose()), other.at(other.length / 2, 8, newPose())]
    expect(Math.hypot(one.x - two.x, one.z - two.z)).toBeGreaterThan(4)
  })
})

describe('pace', () => {
  it('begins and ends at rest and covers the whole way', () => {
    expect(eased(0)).toBe(0)
    expect(eased(1)).toBeCloseTo(1, 9)
    expect(easedSpeed(0)).toBe(0)
    expect(easedSpeed(1)).toBeCloseTo(0, 9)
    for (let u = 0; u < 1; u += 0.05) expect(eased(u + 0.05)).toBeGreaterThan(eased(u))
  })

  it('has a speed that is the slope of the distance', () => {
    for (const u of [0.05, 0.2, 0.5, 0.8, 0.95]) expect((eased(u + 1e-4) - eased(u - 1e-4)) / 2e-4).toBeCloseTo(easedSpeed(u), 2)
  })

  it('leans more the faster and tighter the turn, and never onto its back', () => {
    expect(bankFor(8, 0.1)).toBeGreaterThan(bankFor(5, 0.1))
    expect(bankFor(8, -0.1)).toBeCloseTo(-bankFor(8, 0.1), 9)
    expect(bankFor(30, 5)).toBeLessThan(1)
  })
})

describe('a gull on its lane', () => {
  const ring: Lane = { x: 5, z: -70, rx: 24, rz: 18, y: 12, swell: 2, period: 30, eight: false, phase: 1 }
  const eight: Lane = { ...ring, eight: true }

  it('comes back to where it was after one period', () => {
    const [now, later] = [onLane(ring, 3, newPose()), onLane(ring, 33, newPose())]
    expect(later.x).toBeCloseTo(now.x, 5)
    expect(later.z).toBeCloseTo(now.z, 5)
  })

  it('stays in its box and above the water', () => {
    for (const lane of [ring, eight]) {
      for (let t = 0; t < 120; t += 0.7) {
        const p = onLane(lane, t, newPose())
        expect(Math.abs(p.x - lane.x)).toBeLessThanOrEqual(lane.rx + 1e-6)
        expect(Math.abs(p.z - lane.z)).toBeLessThanOrEqual(lane.rz + 1e-6)
        expect(Math.abs(p.y - lane.y)).toBeLessThanOrEqual(lane.swell + 1e-6)
      }
    }
  })

  it('leans one way round a ring and both ways round an eight', () => {
    const leans = (lane: Lane) => new Set(Array.from({ length: 60 }, (_, i) => Math.sign(Math.round(onLane(lane, i * 0.5, newPose()).bank * 50))))
    expect(leans(ring).size).toBe(1)
    expect(leans(eight).has(1) && leans(eight).has(-1)).toBe(true)
  })

  it('rows some of the time, glides most of it, and rows when it climbs', () => {
    const rowed = Array.from({ length: 600 }, (_, i) => rowing(i * 0.1, 2)).filter(Boolean).length
    expect(rowed).toBeGreaterThan(60)
    expect(rowed).toBeLessThan(300)
    expect(rowing(5.1, 2, 0.2)).toBe(true)
  })
})
