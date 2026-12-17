import { describe, expect, it } from 'vitest'
import { LEG_PHASE, gaitFor, hoofAt, legAngles } from './horsesGait'

const hoof = (leg: number, phase: number, speed: number) => hoofAt(leg, legAngles(leg, phase, speed))

describe('gait', () => {
  it.each([1, 3.4])('swings the hooves through in the four-beat order, a quarter cycle apart, at %s m/s', (speed) => {
    // The phase at which each hoof is highest, the middle of its swing
    const apex = [0, 1, 2, 3].map((leg) => {
      const heights = Array.from({ length: 1000 }, (_, i) => hoof(leg, i / 1000, speed)[1])
      return heights.indexOf(Math.max(...heights)) / 1000
    })
    const order = [0, 1, 2, 3].sort((a, b) => apex[a] - apex[b])
    // Left hind, left fore, right hind, right fore, round and round
    const at = order.indexOf(2)
    expect([...order.slice(at), ...order.slice(0, at)]).toEqual([2, 0, 3, 1])
    order.forEach((leg, i) => expect(Math.abs(((apex[order[(i + 1) % 4]] - apex[leg] + 1) % 1) - 0.25)).toBeLessThan(0.07))
  })

  it.each([1, 3.4])('keeps a planted hoof still on the ground at %s m/s', (speed) => {
    const { stride, duty } = gaitFor(speed)
    for (const leg of [0, 1, 2, 3]) {
      // The stance starts when this leg's own phase is 0
      const start = 1 - LEG_PHASE[leg]
      const ground = Array.from({ length: 40 }, (_, i) => {
        const phase = start + ((i / 39) * duty * 0.9)
        const [, y, z] = hoof(leg, phase, speed)
        // The body has gone `stride * phase` forward by now, so the hoof must have gone as far back
        return { y, world: z + stride * phase }
      })
      const worlds = ground.map((g) => g.world)
      expect(Math.max(...worlds) - Math.min(...worlds)).toBeLessThan(0.12)
      expect(Math.min(...ground.map((g) => g.y))).toBeGreaterThan(-0.05)
    }
  })

  it('lifts a swinging hoof clear of the ground, and higher at a tolt', () => {
    const lift = (speed: number) => Math.max(...Array.from({ length: 100 }, (_, i) => hoof(0, i / 100, speed)[1]))
    expect(lift(1)).toBeGreaterThan(0.08)
    expect(lift(3.4)).toBeGreaterThan(lift(1))
  })

  it('takes longer strides and shorter stances the faster it goes', () => {
    expect(gaitFor(3.4).stride).toBeGreaterThan(gaitFor(1).stride)
    expect(gaitFor(3.4).duty).toBeLessThan(gaitFor(1).duty)
    expect(gaitFor(1).duty).toBeGreaterThan(0.6)
  })
})
