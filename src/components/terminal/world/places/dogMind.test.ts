import { describe, expect, it } from 'vitest'
import { DogMind, LOST, NOTICE, PACE, TRICKS, type Pt, type Step } from './dogMind'

const HOME = { x: 0, z: 0, heading: 0 }
const free: Step = (_, to) => to
/** Nothing north of z = 5 can be walked on */
const shore: Step = (_, to) => ({ x: to.x, z: Math.min(to.z, 5) })

function run(dog: DogMind, seconds: number, visitor: Pt | ((t: number) => Pt), step: Step = free) {
  for (let t = 0; t < seconds; t += 1 / 30) dog.update(1 / 30, typeof visitor === 'function' ? visitor(t) : visitor, step)
}
const gap = (dog: DogMind, p: Pt) => Math.hypot(dog.x - p.x, dog.z - p.z)

describe('the farm dog', () => {
  it('waits on the doorstep until somebody comes near, then barks and goes to meet them', () => {
    const dog = new DogMind(HOME)
    run(dog, 3, { x: 0, z: NOTICE + 20 })
    expect(dog.mood).toBe('wait')
    expect(gap(dog, HOME)).toBe(0)
    const visitor = { x: 3, z: NOTICE - 2 }
    run(dog, 8, visitor)
    expect(dog.events).toContain('bark')
    expect(gap(dog, visitor)).toBeLessThan(2.7)
    expect(gap(dog, visitor)).toBeGreaterThan(1.2)
  })

  it('sits down when the visitor stands still, and gets up when they leave', () => {
    const dog = new DogMind(HOME)
    const visitor = { x: 0, z: 6 }
    run(dog, 12, visitor)
    expect(dog.mood).toBe('sit')
    expect(dog.sitting).toBe(true)
    expect(dog.speed).toBe(0)
    run(dog, 6, (t) => ({ x: 0, z: 6 + t * 3 }))
    expect(dog.mood).not.toBe('sit')
    expect(dog.speed).toBeGreaterThan(PACE.walk)
  })

  it('keeps up with a walking visitor without running into them, facing the way it goes', () => {
    const dog = new DogMind(HOME)
    const walk = (t: number) => ({ x: t * 3.1, z: 5 })
    let closest = Infinity
    for (let t = 0; t < 30; t += 1 / 30) {
      dog.update(1 / 30, walk(t), free)
      if (t > 4) closest = Math.min(closest, gap(dog, walk(t)))
    }
    expect(gap(dog, walk(30))).toBeLessThan(7)
    expect(closest).toBeGreaterThan(1)
    expect(Math.abs(Math.atan2(Math.sin(dog.heading - Math.PI / 2), Math.cos(dog.heading - Math.PI / 2)))).toBeLessThan(0.4)
  })

  it('does its tricks one after another when patted, and not two at once', () => {
    const dog = new DogMind(HOME)
    run(dog, 8, { x: 0, z: 5 })
    expect(dog.offer).toBe('paw')
    expect(dog.pet()).toBe('paw')
    expect(dog.pet()).toBeNull()
    expect(dog.mood).toBe('trick')
    run(dog, TRICKS.paw + 0.5, { x: 0, z: 5 })
    expect(dog.trick).toBeNull()
    expect(dog.pet()).toBe('rollover')
    run(dog, TRICKS.rollover + 0.5, { x: 0, z: 5 })
    expect(dog.pet()).toBe('playDead')
    expect(dog.offer).toBe('paw')
  })

  it('stops at the water, sits, and does not tread on the spot', () => {
    const dog = new DogMind(HOME, () => 0)
    const afloat = { x: 0, z: 14 }
    run(dog, 2, { x: 0, z: 8 }, shore)
    run(dog, 3, afloat, shore)
    expect(dog.z).toBeLessThanOrEqual(5)
    expect(dog.mood).toBe('sit')
    expect(dog.speed).toBe(0)
    let changes = 0
    let mood = dog.mood
    for (let t = 0; t < 4; t += 1 / 30) {
      dog.update(1 / 30, afloat, shore)
      if (dog.mood !== mood) changes += 1
      mood = dog.mood
    }
    expect(changes).toBeLessThanOrEqual(1)
  })

  it('goes home when the visitor is lost, and settles facing the way it always does', () => {
    const dog = new DogMind({ x: 0, z: 0, heading: 1 })
    run(dog, 6, { x: 0, z: 6 })
    run(dog, 0.5, { x: 0, z: LOST + 40 })
    expect(dog.mood).toBe('home')
    run(dog, 20, { x: 0, z: LOST + 40 })
    expect(dog.mood).toBe('wait')
    expect(gap(dog, HOME)).toBeLessThan(0.35)
    expect(dog.heading).toBe(1)
  })

  it('looks at the visitor with its head before turning its body', () => {
    const dog = new DogMind(HOME)
    run(dog, 2, { x: 14, z: 14 })
    expect(dog.mood).toBe('wait')
    expect(dog.look.yaw).toBeGreaterThan(0.5)
    expect(dog.heading).toBe(0)
  })
})
