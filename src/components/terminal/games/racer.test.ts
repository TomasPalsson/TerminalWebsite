import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button } from './game'
import { Race, bonusFor, pickLane, racer } from './racer'
import { PLAYER_Z, SEG } from './racerParts'

const start = () => {
  const sfx = vi.fn()
  const race = racer.create({ random: seededRandom(3), sfx }) as Race
  const run = (seconds: number, ...held: Button[]) => {
    for (let i = 0; i < seconds * 60 && !race.over; i++) race.step({ held: new Set(held), pressed: new Set(), pointer: null })
  }
  return { race, run, sfx }
}

describe('racer', () => {
  it('pulls away on its own and scores the distance', () => {
    const { race, run } = start()
    run(3)
    expect(race.speed).toBeGreaterThan(3000)
    expect(race.score).toBeGreaterThan(50)
  })

  it('goes faster flat out than cruising, and slows when braking', () => {
    const cruise = start()
    const flat = start()
    for (let i = 0; i < 720; i++) {
      cruise.race.x = 0
      cruise.race.cars.length = 0
      flat.race.cars.length = 0
      flat.race.x = 0
      cruise.run(1 / 60)
      flat.run(1 / 60, 'up')
    }
    expect(flat.race.speed).toBeGreaterThan(cruise.race.speed)
    flat.run(1, 'down')
    expect(flat.race.speed).toBeLessThan(cruise.race.speed * 0.2)
  })

  it('stays on the tarmac belt: steering is limited and the grass is slow', () => {
    const { race, run } = start()
    run(8, 'left')
    expect(race.x).toBeGreaterThanOrEqual(-1.9)
    expect(race.x).toBeLessThan(-1.05)
    expect(race.speed).toBeLessThan(0.35 * 9500)
  })

  it('a checkpoint adds time and moves on a stage', () => {
    const { race, run, sfx } = start()
    run(1)
    race.pos = race.nextCp - PLAYER_Z - 500
    const before = race.time
    run(1)
    expect(race.stage).toBe(1)
    expect(race.time).toBeGreaterThan(before + bonusFor(0) - 1.1)
    expect(sfx).toHaveBeenCalledWith('chime')
  })

  it('bonus shrinks with every stage but never below a floor', () => {
    expect(bonusFor(1)).toBeLessThan(bonusFor(0))
    expect(bonusFor(500)).toBe(18)
  })

  it('running out of time ends the race only after the car has rolled to a stop', () => {
    const { race, run } = start()
    run(5)
    race.time = 0.02
    run(0.5)
    expect(race.over).toBeNull()
    expect(race.speed).toBeLessThan(9500)
    run(3)
    expect(race.over).toBe('lost')
  })

  it('hitting traffic costs speed once, not every step', () => {
    const { race, run, sfx } = start()
    run(6, 'up')
    const speed = race.speed
    race.cars.push({ z: race.pos + PLAYER_Z + 60, lane: 1, speed: 3000, look: { body: '#fff', roof: '#fff', truck: false }, passed: false })
    race.x = 0
    run(0.1, 'up')
    expect(race.speed).toBeLessThan(speed * 0.5)
    expect(sfx.mock.calls.filter(([name]) => name === 'thud')).toHaveLength(1)
  })

  it('never fills all three lanes with cars, however the dice fall', () => {
    const near = [0, 2].map((lane) => ({ z: 50000, lane }))
    for (let seed = 1; seed < 60; seed++) expect(pickLane(near, 50500, seededRandom(seed))).not.toBe(1)
    expect(pickLane([], 50500, seededRandom(1))).toBeGreaterThanOrEqual(0)
  })

  it('keeps the first seconds clear of traffic', () => {
    const { race, run } = start()
    run(2.5)
    expect(race.cars.every((car) => car.z - (race.pos + PLAYER_Z) > 5 * SEG)).toBe(true)
  })

  it('an idle driver is thrown off and the race ends within two minutes', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const race = racer.create({ random: seededRandom(seed), sfx: () => {} }) as Race
      for (let i = 0; i < 120 * 60 && !race.over; i++) race.step({ held: new Set(), pressed: new Set(), pointer: null })
      expect(race.over).toBe('lost')
    }
  })
})
