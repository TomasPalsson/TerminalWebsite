import { describe, expect, it } from 'vitest'
import { SEA_LEVEL, groundAt } from '../terrain'
import { GATE, SITE, YARD, inChurchyard, toWorld } from './churchLayout'
import { DISTANCE, FoxBrain, dry, startNear, type FoxWorld, type Pt } from './foxBrain'
import { LEG, cycleStep, gaitName, stride, newStride, touchdowns } from './foxGait'

const FLAT: FoxWorld['ground'] = () => 0
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

function world(visitor: Pt, extra: Partial<FoxWorld> = {}): FoxWorld {
  return { visitor, seated: false, ground: FLAT, goal: null, ...extra }
}

/** Runs the fox for `seconds` with the visitor following `path(t)` */
function run(brain: FoxBrain, seconds: number, path: (t: number) => Pt, extra: Partial<FoxWorld> = {}, each?: (b: FoxBrain, t: number) => void) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    brain.update(1 / 60, world(path(t), extra))
    each?.(brain, t)
  }
}

const dist = (b: FoxBrain, p: Pt) => Math.hypot(b.x - p.x, b.z - p.z)
const DOOR: Pt = { x: -1.35, z: 8.2 }

describe('FoxBrain', () => {
  it('starts about twelve metres off, on dry ground, and watches', () => {
    const start = startNear(DOOR, groundAt)
    expect(Math.hypot(start.x - DOOR.x, start.z - DOOR.z)).toBeCloseTo(DISTANCE.watch, 0)
    expect(dry(groundAt, start.x, start.z)).toBe(true)
    const fox = new FoxBrain(start, seeded(1))
    run(fox, 3, () => DOOR, { ground: groundAt })
    expect(fox.mood).toBe('watching')
    expect(fox.stage).toBe('wary')
  })

  it('stays away while the visitor moves about, and backs off when they come close', () => {
    const fox = new FoxBrain({ x: 12, z: 0 }, seeded(2))
    run(fox, 20, (t) => ({ x: 0.5 * t, z: 0 }))
    expect(fox.stage).toBe('wary')
    expect(dist(fox, { x: 10, z: 0 })).toBeGreaterThan(6)
  })

  it('comes closer when the visitor stands still, and then stays as a companion', () => {
    const fox = new FoxBrain({ x: 12, z: 0 }, seeded(3))
    run(fox, 60, () => ({ x: 0, z: 0 }))
    expect(fox.stage).toBe('friend')
    expect(dist(fox, { x: 0, z: 0 })).toBeLessThan(DISTANCE.farthest + 0.5)
    expect(dist(fox, { x: 0, z: 0 })).toBeGreaterThan(DISTANCE.closest - 0.6)
  })

  it('trots along within a few metres of somebody walking, and catches up at a gallop when left behind', () => {
    const fox = new FoxBrain({ x: 3, z: 0 }, seeded(4))
    fox.call()
    const gaits = new Set<string>()
    const gaps: number[] = []
    run(fox, 28, (t) => ({ x: 0, z: t * 3.1 }), {}, (b, t) => {
      gaits.add(b.gait)
      if (t > 8) gaps.push(dist(b, { x: 0, z: t * 3.1 }))
    })
    expect(Math.max(...gaps)).toBeLessThan(7)
    expect(Math.min(...gaps)).toBeGreaterThan(0.8)
    expect(gaits.has('trot')).toBe(true)
    const far = new FoxBrain({ x: 0, z: -40 }, seeded(5))
    far.call()
    run(far, 4, () => ({ x: 0, z: 0 }), {}, (b) => gaits.add(b.gait))
    expect(gaits.has('gallop')).toBe(true)
  })

  it('never walks into the sea, even when the visitor stands in it or runs along the shore', () => {
    const fox = new FoxBrain({ x: 0, z: -20 }, seeded(6))
    fox.call()
    let lowest = Infinity
    run(fox, 90, (t) => ({ x: -30 + t, z: -50 }), { ground: groundAt }, (b) => (lowest = Math.min(lowest, groundAt(b.x, b.z))))
    expect(lowest).toBeGreaterThan(SEA_LEVEL)
  })

  it('stays out of the churchyard, though its friend walks in by the gate and stands among the graves', () => {
    const gate = toWorld(0, GATE.z + 6)
    const fox = new FoxBrain({ x: gate.x + 3, z: gate.z + 3 }, seeded(4))
    fox.stage = 'friend'
    // In through the gate, round the church and out again, slowly
    const way: Pt[] = [toWorld(0, GATE.z + 4), toWorld(0, GATE.z - 2), toWorld(YARD.x - 1.2, 0), toWorld(0, YARD.back + 1.2), toWorld(-YARD.x + 1.2, 0), toWorld(0, GATE.z - 2), toWorld(0, GATE.z + 5)]
    const path = (t: number): Pt => {
      const k = Math.min(way.length - 1.001, t / 12)
      const [a, b, f] = [way[Math.floor(k)], way[Math.floor(k) + 1], k % 1]
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }
    }
    let nearest = Infinity
    run(fox, 100, path, {}, (b) => {
      expect(inChurchyard(b.x, b.z, 0)).toBe(false)
      nearest = Math.min(nearest, dist(b, SITE))
    })
    // It did come along, as far as the wall
    expect(nearest).toBeLessThan(Math.hypot(YARD.x, YARD.front) + 6)
    expect(dry(FLAT, SITE.x, SITE.z)).toBe(false)
  })

  it('sits when the visitor stays put a while, and curls up when they sit down', () => {
    const fox = new FoxBrain({ x: 4, z: 0 }, seeded(7))
    fox.pet()
    run(fox, 14, () => ({ x: 0, z: 0 }))
    expect(['sit', 'stand', 'curl']).toContain(fox.act)
    run(fox, 30, () => ({ x: 0, z: 0 }), { seated: true })
    expect(fox.act).toBe('curl')
    expect(fox.mood).toBe('resting')
    expect(dist(fox, { x: 0, z: 0 })).toBeLessThan(4.2)
  })

  it('leads: trots towards the goal, waits for the visitor and goes on', () => {
    const goal = { x: 30, z: 0 }
    const fox = new FoxBrain({ x: 3, z: 0 }, seeded(8))
    fox.call()
    run(fox, 10, () => ({ x: 0, z: 0 }), { goal })
    const first = fox.x
    expect(first).toBeGreaterThan(5)
    run(fox, 20, () => ({ x: 0, z: 0 }), { goal })
    // Waits rather than going all the way without them
    expect(fox.x).toBeLessThan(25)
    const seen = new Set<string>()
    run(fox, 40, (t) => ({ x: Math.min(t * 1.5, 26), z: 0 }), { goal }, (b) => seen.add(b.mood))
    expect(seen.has('leading')).toBe(true)
    expect(Math.abs(fox.x - goal.x)).toBeLessThan(6)
  })

  it('stops to listen, then crouches, leaps, dives into the snow and shakes itself', () => {
    const fox = new FoxBrain({ x: 3.5, z: 0 }, () => 0)
    fox.pet()
    const acts: string[] = []
    let highest = 0
    let bursts = 0
    run(fox, 80, () => ({ x: 0, z: 0 }), {}, (b) => {
      if (acts[acts.length - 1] !== b.act) acts.push(b.act)
      highest = Math.max(highest, b.air)
      bursts = b.burst.count
    })
    const i = acts.indexOf('listen')
    expect(i).toBeGreaterThanOrEqual(0)
    expect(acts.slice(i, i + 5)).toEqual(['listen', 'crouch', 'leap', 'dig', 'shake'])
    expect(highest).toBeGreaterThan(0.4)
    expect(bursts).toBeGreaterThan(0)
  })

  it('closes up to be petted, and settles again afterwards', () => {
    const fox = new FoxBrain({ x: 3, z: 0 }, seeded(10))
    run(fox, 3, () => ({ x: 0, z: 0 }))
    fox.pet()
    run(fox, 1, () => ({ x: 0, z: 0 }))
    expect(fox.act).toBe('pet')
    expect(fox.mood).toBe('happy')
    expect(fox.joy).toBeGreaterThan(0.5)
    run(fox, 8, () => ({ x: 0, z: 0 }))
    expect(fox.act).not.toBe('pet')
  })

  it('never produces a number that is not one, whatever the visitor does', () => {
    const fox = new FoxBrain({ x: 12, z: 0 }, seeded(11))
    run(fox, 120, (t) => ({ x: 40 * Math.sin(t), z: 40 * Math.cos(t * 1.3) }), { ground: groundAt })
    for (const v of [fox.x, fox.z, fox.y, fox.heading, fox.speed, fox.phase, fox.look.yaw, fox.look.pitch]) expect(Number.isFinite(v)).toBe(true)
  })
})

describe('gait', () => {
  it('walks, trots and gallops with speed', () => {
    expect([0, 0.8, 3, 7].map(gaitName)).toEqual(['stand', 'walk', 'trot', 'gallop'])
  })

  it('swings diagonal legs together at a trot, and every leg through the full reach', () => {
    const [a, b] = [stride(newStride(), 0.1, 3), stride(newStride(), 0.1, 3)]
    expect(Math.sign(a.hip[0])).toBe(Math.sign(a.hip[3]))
    expect(Math.sign(a.hip[1])).toBe(Math.sign(a.hip[2]))
    expect(Math.sign(a.hip[0])).not.toBe(Math.sign(a.hip[1]))
    expect(b.knee.every((k) => Number.isFinite(k))).toBe(true)
  })

  it.each([0.8, 1.6, 3, 4.8, 7])('keeps a planted paw where it was put at %f m/s', (speed) => {
    // A step of the fox forward, and how far a fore paw that is down goes back under the body meanwhile
    const metres = 0.002
    const turn = cycleStep(speed, metres)
    let checked = 0
    for (let phase = 0; phase < 1; phase += 0.01) {
      const [a, b] = [stride(newStride(), phase, speed), stride(newStride(), phase + turn, speed)]
      // Down: the knee is not folded, and the leg is on its way back
      if (a.knee[0] > 0.2 || b.knee[0] > 0.2 || b.hip[0] < a.hip[0]) continue
      expect(LEG.fore * (Math.sin(b.hip[0]) - Math.sin(a.hip[0]))).toBeCloseTo(metres, 5)
      checked++
    }
    expect(checked).toBeGreaterThan(10)
  })

  it('puts each foot down once a cycle', () => {
    const hits = [0, 0, 0, 0]
    const down = [false, false, false, false]
    for (let p = 0; p < 3; p += 0.01) touchdowns(p, p + 0.01, 3, down).forEach((h, i) => (hits[i] += Number(h)))
    expect(hits).toEqual([3, 3, 3, 3])
  })
})
