import { describe, expect, it } from 'vitest'
import { HIDING, type Spot } from './huntSpots'
import { SLEDGE_TOP, Sledge } from './sledge'
import { PLACES, WORLD_RADIUS, groundAt } from './terrain'
import { BOARD, newMemory, stepWisp, type Moment } from './wispRules'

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

/** A ride from the top, steered `steer` from `after` seconds on, at a slow frame rate's steps: whether the light at `spot` was won, and how near the sledge came to it */
function rideFor(spot: Spot, steer: number, after: number) {
  const sledge = new Sledge(SLEDGE_TOP.x, SLEDGE_TOP.z, SLEDGE_TOP.yaw)
  const light = { ...spot, id: 'sledhill' as const, challenge: 'sledge' as const }
  const rest = { x: spot.x, y: groundAt(spot.x, spot.z) + spot.up, z: spot.z }
  const [memory, out] = [newMemory(), { x: 0, y: 0, z: 0 }]
  const m: Moment = { eye: { x: 0, y: 0, z: 0 }, ahead: { x: 0, z: 0 }, sledging: true, telescope: Infinity, erupted: false, landed: false, dt: 0.05 }
  let [time, nearest] = [0, Infinity]
  while (time < 120 && sledge.step(0.05, time > after ? steer : 0)) {
    time += 0.05
    Object.assign(m.eye, { x: sledge.x, y: sledge.height + 1.62, z: sledge.z })
    Object.assign(m.ahead, { x: -Math.sin(sledge.yaw), z: -Math.cos(sledge.yaw) })
    nearest = Math.min(nearest, Math.hypot(sledge.x - spot.x, sledge.z - spot.z))
    if (stepWisp(light, rest, m, memory, out)) return { won: true, nearest }
  }
  return { won: false, nearest }
}

describe('the light beside the sledge run', () => {
  const later = HIDING.find((h) => h.id === 'sledhill')!.spots.slice(1)
  const steered: [number, number][] = [[0.2, 0], [-0.2, 0], [0.4, 1], [-0.4, 1], [-0.6, 1], [0.6, 2], [-0.6, 2], [1, 2], [-1, 2]]

  it('comes along with a rider who steers well wide of it, from wherever it waits beside the run', () => {
    later.forEach((spot) => steered.forEach(([steer, after]) => expect(rideFor(spot, steer, after).won, `${spot.hint} ${steer} from ${after} s`).toBe(true)))
  })

  it('is caught by some of those rides only because the catch is wide', () => {
    const wide = later.flatMap((spot) => steered.map(([steer, after]) => rideFor(spot, steer, after))).filter((r) => r.nearest > BOARD)
    expect(wide.length).toBeGreaterThan(2)
    wide.forEach((r) => expect(r.won).toBe(true))
  })
})
