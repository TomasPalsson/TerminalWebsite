import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../random'
import { GREET_STOP, HOME_RADIUS, Herd, NOTICE, TOLT_RADIUS, Wanderer, neckFor } from './horsesWander'

const HOME = { x: 15, z: 34 }
const herd = (seed = 3) => new Herd([[13, 33, 0.4], [17, 35, 2], [15, 30.5, 4]], seededRandom(seed), HOME)
const run = (h: Herd, seconds: number, visitor: { x: number; z: number } | null, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    h.step(1 / 30, visitor)
    each?.()
  }
}

describe('wandering', () => {
  it('stays on its home ground and does move about', () => {
    const h = herd()
    const seen = new Set<string>()
    run(h, 600, null, () => {
      for (const w of h.horses) {
        expect(Math.hypot(w.x - HOME.x, w.z - HOME.z)).toBeLessThan(HOME_RADIUS + 2.5)
        seen.add(`${Math.round(w.x / 2)},${Math.round(w.z / 2)}`)
      }
    })
    expect(seen.size).toBeGreaterThan(8)
  })

  it('never jumps or goes to nothing', () => {
    const h = herd(8)
    let last = h.horses.map((w) => [w.x, w.z])
    run(h, 120, { x: 15, z: 40 }, () => {
      h.horses.forEach((w, i) => {
        expect(Number.isFinite(w.x + w.z + w.heading + w.head + w.speed)).toBe(true)
        expect(Math.hypot(w.x - last[i][0], w.z - last[i][1])).toBeLessThan(0.2)
      })
      last = h.horses.map((w) => [w.x, w.z])
    })
  })

  it('notices a visitor at 8 m and not at 9 m', () => {
    const near = herd()
    const far = herd()
    near.horses.forEach((w) => Object.assign(w, { x: HOME.x, z: HOME.z }))
    far.horses.forEach((w) => Object.assign(w, { x: HOME.x, z: HOME.z }))
    run(near, 3, { x: HOME.x, z: HOME.z + NOTICE - 0.3 })
    run(far, 3, { x: HOME.x, z: HOME.z + NOTICE + 1 })
    expect(near.horses.some((w) => w.head > 0.5)).toBe(true)
    expect(far.horses.every((w) => w.head < 0.3)).toBe(true)
  })

  it('sends one horse to meet a visitor, and it stops short', () => {
    const h = herd()
    const visitor = { x: 15, z: 40.5 }
    let closest = Infinity
    run(h, 40, visitor, () => h.horses.forEach((w) => (closest = Math.min(closest, w.distanceTo(visitor)))))
    expect(closest).toBeGreaterThan(GREET_STOP - 0.3)
    const meeting = h.horses.filter((w) => w.distanceTo(visitor) < GREET_STOP + 1)
    expect(meeting.length).toBeGreaterThanOrEqual(1)
  })

  it('turns to face its way before it tolts off: no faster than a horse pivots, and hardly moving until it has', () => {
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    // Facing the visitor, so the ring runs off at a right angle to it
    const w = new Wanderer(15, 34, 0, seededRandom(1), HOME)
    const visitor = { x: 15, z: 34 + 4 }
    w.tolt(visitor)
    const start = { x: w.x, z: w.z, heading: w.heading }
    let [fastest, was, crabbed] = [0, w.heading, 0]
    for (let t = 0; t < 3; t += 1 / 60) {
      const [px, pz] = [w.x, w.z]
      w.step(1 / 60, visitor, [w])
      fastest = Math.max(fastest, Math.abs(wrap(w.heading - was)) * 60)
      was = w.heading
      // Ground covered sideways to the way it faces
      crabbed += Math.abs((w.x - px) * Math.cos(w.heading) - (w.z - pz) * Math.sin(w.heading))
    }
    expect(fastest).toBeLessThan(1.15)
    expect(Math.abs(wrap(w.heading - start.heading))).toBeGreaterThan(1)
    expect(crabbed).toBeLessThan(0.5)
    expect(Math.hypot(w.x - start.x, w.z - start.z)).toBeGreaterThan(1.5)
  })

  it('goes round a visitor in a circle of nine metres, fast, then settles', () => {
    const w = new Wanderer(15, 34, 0, seededRandom(1), HOME)
    const visitor = { x: 15, z: 34 + 4 }
    w.tolt(visitor)
    const radii: number[] = []
    let top = 0
    for (let t = 0; t < 45; t += 1 / 30) {
      w.step(1 / 30, visitor, [w])
      if (t > 8 && t < 16) radii.push(w.distanceTo(visitor))
      top = Math.max(top, w.speed)
    }
    expect(Math.min(...radii)).toBeGreaterThan(TOLT_RADIUS - 0.8)
    expect(Math.max(...radii)).toBeLessThan(TOLT_RADIUS + 0.8)
    expect(top).toBeGreaterThan(2.8)
    expect(w.mode).not.toBe('tolt')
    expect(w.speed).toBeLessThan(0.3)
  })

  it('lets a tolt win when stroke, apple and tolt arrive in the same moment, in any order', () => {
    for (const order of [['stroke', 'feed', 'tolt'], ['tolt', 'feed', 'stroke'], ['feed', 'tolt', 'stroke']] as const) {
      const w = new Wanderer(15, 34, 0, seededRandom(2), HOME)
      for (const act of order) {
        if (act === 'tolt') w.tolt({ x: 15, z: 37 })
        else w[act]()
      }
      w.step(0.05, { x: 15, z: 37 }, [w])
      expect(w.mode).toBe('tolt')
      expect(Number.isFinite(w.x)).toBe(true)
    }
  })

  it('lowers its head and snorts when stroked, and crunches three times over an apple', () => {
    const w = new Wanderer(15, 34, 0, seededRandom(4), HOME)
    const visitor = { x: 15, z: 36 }
    w.stroke()
    expect(w.sounds).toContain('snort')
    w.sounds = []
    for (let t = 0; t < 2; t += 1 / 30) w.step(1 / 30, visitor, [w])
    expect(w.head).toBeLessThan(0.55)
    w.feed()
    for (let t = 0; t < 4; t += 1 / 30) w.step(1 / 30, visitor, [w])
    expect(w.sounds.filter((s) => s === 'crunch')).toHaveLength(3)
    expect(w.apple).toBe(0)
  })
})

describe('the neck', () => {
  it('bends down to graze, is left alone at ease and lifts to look', () => {
    expect(neckFor(0, 0).bend).toBeGreaterThan(1.2)
    expect(neckFor(0.55, 0).bend).toBeCloseTo(0, 5)
    expect(neckFor(1, 0).bend).toBeLessThan(-0.2)
    expect(neckFor(1, 0.6).yaw).toBe(0.6)
  })
})
