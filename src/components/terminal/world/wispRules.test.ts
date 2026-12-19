import { describe, expect, it } from 'vitest'
import type { HiddenLight } from './lightHunt'
import { ALOFT, AWAY, BOARD, BOARD_WIDE, CATCH, GLIDE, CLIMB, CRACKS, DESCENT, REACH_UP, RIDE, RISE, STAMP, WITNESS, homeward, NEAR_MISS, newMemory, stepWisp, type Moment, type Point } from './wispRules'

const light = (challenge: HiddenLight['challenge']): HiddenLight => ({ id: challenge, x: 0, z: 0, up: 1, hint: '', challenge, reveal: 20 })
const REST: Point = { x: 0, y: 1, z: 0 }
const moment = (x: number, z: number, more: Partial<Moment> = {}): Moment => ({ eye: { x, y: 1.6, z }, ahead: { x: 0, z: -1 }, sledging: false, telescope: Infinity, erupted: false, landed: false, dt: 0.1, ...more })

describe('a light to walk up to', () => {
  it('is caught within reach and not before, and hangs on its spot', () => {
    const out = { x: 9, y: 9, z: 9 }
    expect(stepWisp(light('walk'), REST, moment(CATCH + 0.5, 0), newMemory(), out)).toBe(false)
    expect(out).toEqual(REST)
    expect(stepWisp(light('walk'), REST, moment(CATCH - 0.5, 0), newMemory(), out)).toBe(true)
  })

  it('is not caught from boards high over it', () => {
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('walk'), REST, { ...moment(0.5, 0), eye: { x: 0.5, y: REST.y + REACH_UP + 0.3, z: 0 } }, newMemory(), out)).toBe(false)
  })
})

describe('the light under the ice', () => {
  it('is cracked free by jumps landing near it, rises out and is caught', () => {
    const memory = newMemory()
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('ice'), REST, moment(0.5, 0), memory, out)).toBe(false)
    expect(stepWisp(light('ice'), REST, moment(STAMP + 1, 0, { landed: true }), memory, out)).toBe(false)
    expect(memory.cracks).toBe(0)
    // That one landed near enough to be told to come closer; one far off is not counted at all
    expect(memory.misses).toBe(1)
    stepWisp(light('ice'), REST, moment(NEAR_MISS + 1, 0, { landed: true }), memory, out)
    expect(memory.misses).toBe(1)
    for (let i = 0; i < CRACKS - 1; i++) stepWisp(light('ice'), REST, moment(1, 0, { landed: true }), memory, out)
    expect(memory.cracks).toBe(CRACKS - 1)
    expect(out.y).toBe(REST.y)
    let caught = stepWisp(light('ice'), REST, moment(1, 0, { landed: true }), memory, out)
    expect(caught).toBe(false)
    expect(out.y).toBeGreaterThan(REST.y)
    let frames = 0
    while (!caught && frames < 100) caught = stepWisp(light('ice'), REST, moment(1, 0), memory, out) || !!frames++
    expect(caught).toBe(true)
    expect(frames).toBeLessThanOrEqual(RISE / 0.1)
  })

  it('counts snowballs on the ice as cracks too', () => {
    const memory = { ...newMemory(), cracks: CRACKS }
    expect(stepWisp(light('ice'), REST, moment(30, 0, { dt: RISE }), memory, { x: 0, y: 0, z: 0 })).toBe(true)
  })
})

describe('a light in a tree', () => {
  it('cannot be caught on foot, however near', () => {
    expect(stepWisp(light('snowball'), REST, moment(0, 0), newMemory(), { x: 0, y: 0, z: 0 })).toBe(false)
  })
})

describe('the light in the geyser', () => {
  it('goes up with an eruption that somebody is near enough to see, and only then', () => {
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('geyser'), REST, moment(10, 0, { erupted: false }), newMemory(), out)).toBe(false)
    expect(stepWisp(light('geyser'), REST, moment(WITNESS + 5, 0, { erupted: true }), newMemory(), out)).toBe(false)
    expect(stepWisp(light('geyser'), REST, moment(20, 0, { erupted: true }), newMemory(), out)).toBe(true)
  })
})

describe('the light by the sledge', () => {
  it('rides along when the sledge starts beside it, and races home part way down the hill', () => {
    const memory = newMemory()
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('sledge'), REST, moment(2, 0, { sledging: true }), memory, out)).toBe(false)
    expect(memory.rideFrom).toEqual({ x: 2, z: 0 })
    expect(stepWisp(light('sledge'), REST, moment(2, -10, { sledging: true }), memory, out)).toBe(false)
    // Ahead of the rider, not at its spot
    expect(out.z).toBeCloseTo(-15)
    expect(stepWisp(light('sledge'), REST, moment(2, -(RIDE + 1), { sledging: true }), memory, out)).toBe(true)
  })

  it('flies across to a rider who passes wide of it, rather than appearing in front of the sledge', () => {
    const memory = newMemory()
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('sledge'), REST, moment(BOARD + 2, 0, { sledging: true }), memory, out)).toBe(false)
    expect(memory.rideFrom).not.toBeNull()
    // Still near its spot a frame later, and with the sledge once the glide is over
    expect(Math.hypot(out.x - REST.x, out.z - REST.z)).toBeLessThan(1)
    for (let t = 0; t < GLIDE + 0.2; t += 0.05) stepWisp(light('sledge'), REST, moment(BOARD + 2, 0, { sledging: true }), memory, out)
    expect(out.x).toBeCloseTo(BOARD + 2)
  })

  it('stays behind for a ride that starts somewhere else, and goes back to wait after one too short', () => {
    const far = newMemory()
    expect(stepWisp(light('sledge'), REST, moment(BOARD_WIDE + 5, 0, { sledging: true }), far, { x: 0, y: 0, z: 0 })).toBe(false)
    expect(far.rideFrom).toBeNull()
    expect(stepWisp(light('sledge'), REST, moment(BOARD_WIDE + 5, -RIDE * 2, { sledging: true }), far, { x: 0, y: 0, z: 0 })).toBe(false)
    const short = newMemory()
    stepWisp(light('sledge'), REST, moment(1, 0, { sledging: true }), short, { x: 0, y: 0, z: 0 })
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('sledge'), REST, moment(1, -5), short, out)).toBe(false)
    expect(out).toEqual(REST)
    expect(short.rideFrom).toBeNull()
  })
})

describe('the light among the stars', () => {
  it('waits high up until the telescope is used nearby, then comes down to the walker and is caught', () => {
    const memory = newMemory()
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('stars'), REST, moment(3, 0), memory, out)).toBe(false)
    expect(out.y).toBe(REST.y + ALOFT)
    let caught = false
    let frames = 0
    while (!caught && frames < 1000) {
      caught = stepWisp(light('stars'), REST, moment(3, 0, { telescope: frames * 0.1 }), memory, out)
      frames++
    }
    expect(caught).toBe(true)
    expect(frames).toBeCloseTo(DESCENT / 0.1, -1)
    // In front of the face
    expect(out.x).toBeCloseTo(3)
    expect(out.z).toBeCloseTo(-1.2)
    expect(out.y).toBeCloseTo(1.5)
  })

  it('pays no mind to a telescope used long ago or far away', () => {
    const out = { x: 0, y: 0, z: 0 }
    expect(stepWisp(light('stars'), REST, moment(3, 0, { telescope: 120 }), newMemory(), out)).toBe(false)
    expect(stepWisp(light('stars'), REST, moment(40, 0, { telescope: 1 }), newMemory(), out)).toBe(false)
    expect(out.y).toBe(REST.y + ALOFT)
  })
})

describe('the way home', () => {
  const from: Point = { x: 0, y: 1, z: 0 }
  const out: Point = { x: 0, y: 0, z: 0 }
  it('starts where the light was caught and ends far off and high up, the way the walker looks', () => {
    homeward(from, { x: 0, z: -1 }, 0, out)
    expect(out.x).toBeCloseTo(0)
    expect(out.y).toBeCloseTo(1)
    expect(out.z).toBeCloseTo(0)
    homeward(from, { x: 0, z: -1 }, 1, out)
    expect(-out.z).toBeGreaterThan(AWAY * 0.9)
    expect(out.y).toBeGreaterThan(CLIMB * 0.9)
  })

  it('stays low enough to be seen by eyes looking ahead for most of the way', () => {
    // A walker 2 m back, eyes 0.6 m over the light, looking level: the view reaches 21 degrees up on a wide screen
    let seen = 0
    for (let i = 1; i <= 20; i++) {
      homeward(from, { x: 0, z: -1 }, i / 20, out)
      const up = Math.atan2(out.y - 1.6, 2 - out.z) * (180 / Math.PI)
      if (up < 20) seen++
    }
    expect(seen).toBeGreaterThanOrEqual(15)
  })
})
