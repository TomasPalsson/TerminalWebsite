import { describe, expect, it } from 'vitest'
import { BOX, WhaleSchedule, type WhaleEvent } from './whaleSchedule'

/** Runs the schedule and keeps every event with the time it happened */
function run(whale: WhaleSchedule, seconds: number, canSee: (t: number) => boolean = () => true, dt = 0.05) {
  const log: (WhaleEvent & { at: number })[] = []
  for (let t = 0; t < seconds; t += dt) {
    whale.step(dt, canSee(whale.time))
    log.push(...whale.events.splice(0).map((e) => ({ ...e, at: whale.time })))
  }
  return log
}
const exits = (log: { kind: string; at: number }[]) => log.filter((e) => e.kind === 'exit').map((e) => e.at)

describe('WhaleSchedule', () => {
  it('breaches first 20 to 30 seconds after the world opens when the water is in sight', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const [first] = exits(run(new WhaleSchedule(seed), 60))
      expect(first).toBeGreaterThanOrEqual(20)
      expect(first).toBeLessThanOrEqual(30)
    }
  })

  it('holds the first breach while nobody looks, and gives it a moment after they do', () => {
    const whale = new WhaleSchedule(3)
    expect(exits(run(whale, 60, () => false))).toHaveLength(0)
    const log = run(whale, 10, () => true)
    const [first] = exits(log)
    expect(first - 60).toBeLessThan(5)
  })

  it('breaches about every 70 seconds', () => {
    const times = exits(run(new WhaleSchedule(9), 700))
    expect(times.length).toBeGreaterThanOrEqual(9)
    const gaps = times.slice(1).map((t, i) => t - times[i])
    gaps.forEach((gap) => {
      expect(gap).toBeGreaterThan(62)
      expect(gap).toBeLessThan(80)
    })
  })

  it('breathes, lifts its flukes and sings between breaches', () => {
    const kinds = new Set(run(new WhaleSchedule(5), 300).map((e) => e.kind))
    for (const kind of ['blow', 'tailUp', 'tailIn', 'exit', 'apex', 'splash', 'song']) expect(kinds).toContain(kind)
  })

  it('answers a call with a breach inside 6 seconds, whatever it was doing', () => {
    for (let wait = 0; wait < 160; wait += 1.7) {
      const whale = new WhaleSchedule(21)
      run(whale, wait)
      const phase = whale.phase
      whale.call()
      const answer = run(whale, 6)
      // Already leaping counts as answering
      const leaping = phase === 'approach' || phase === 'air'
      expect(leaping || answer.some((e) => e.kind === 'exit'), `at ${wait} in ${phase}`).toBe(true)
    }
  })

  it('answers a call made while it is falling back after a breach', () => {
    const whale = new WhaleSchedule(4)
    let splashed = -1
    for (let t = 0; t < 40 && splashed < 0; t += 0.05) {
      whale.step(0.05, true)
      if (whale.events.splice(0).some((e) => e.kind === 'splash')) splashed = t
    }
    expect(splashed).toBeGreaterThan(0)
    run(whale, 3.6)
    whale.call()
    expect(exits(run(whale, 6)).length).toBe(1)
  })

  it('stays inside the water it lives in, even after a long stall', () => {
    const whale = new WhaleSchedule(2)
    for (let i = 0; i < 4000; i++) {
      whale.step(i % 97 === 0 ? 10 : 0.016, true)
      const { x, z } = whale.pose
      expect(x).toBeGreaterThanOrEqual(BOX.x0)
      expect(x).toBeLessThanOrEqual(BOX.x1)
      expect(z).toBeGreaterThanOrEqual(BOX.z0)
      expect(z).toBeLessThanOrEqual(BOX.z1)
      expect(Number.isFinite(whale.pose.y + whale.pose.pitch)).toBe(true)
    }
  })

  it('rises well out of the water at the top of the leap', () => {
    const whale = new WhaleSchedule(6)
    let best = -Infinity
    for (let t = 0; t < 60; t += 0.05) {
      whale.step(0.05, true)
      best = Math.max(best, whale.pose.y)
    }
    expect(best).toBeGreaterThan(0.9)
  })
})
