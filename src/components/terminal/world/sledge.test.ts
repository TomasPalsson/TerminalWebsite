import { describe, expect, it } from 'vitest'
import { Sledge } from './sledge'
import { PLACES, WORLD_RADIUS, groundAt } from './terrain'

const DT = 1 / 60
const { x, z } = PLACES.sledhill
/** From the hill towards the lake */
const DOWN = Math.atan2(-(PLACES.lake.x - x), -(PLACES.lake.z - z))

const ride = (sledge: Sledge, steer = 0, brake = false) => {
  let [time, top] = [0, 0]
  while (time < 120 && sledge.step(DT, steer, brake)) {
    time += DT
    top = Math.max(top, sledge.speed)
  }
  return { time, top }
}

describe('the sledge', () => {
  it('goes a long way down towards the lake, fast, and stops by itself', () => {
    const sledge = new Sledge(x + 8, z + 2, DOWN)
    const { time, top } = ride(sledge)
    expect(top).toBeGreaterThan(8)
    expect(top).toBeLessThan(25)
    expect(time).toBeGreaterThan(5)
    expect(time).toBeLessThan(60)
    expect(groundAt(sledge.x, sledge.z)).toBeLessThan(groundAt(x, z) - 8)
  })

  it('stays in the world whatever way it is steered', () => {
    for (let a = 0; a < 6.3; a += 0.5) {
      const sledge = new Sledge(x, z, a)
      ride(sledge, Math.sin(a * 3) * 0.6)
      expect(Math.hypot(sledge.x, sledge.z)).toBeLessThan(WORLD_RADIUS)
    }
  })

  it('stops sooner with the heels down', () => {
    const [free, braked] = [new Sledge(x + 8, z + 2, DOWN), new Sledge(x + 8, z + 2, DOWN)]
    expect(ride(braked, 0, true).time).toBeLessThan(ride(free).time)
  })
})
