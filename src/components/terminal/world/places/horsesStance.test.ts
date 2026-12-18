import { describe, expect, it } from 'vitest'
import { MOVING, WALK_COVERS, bank, clipFor, collected, footing, paceFor, reachFor } from './horsesStance'
import { TOLT_SPEED, WALK_SPEED } from './horsesWander'

describe('how a horse stands and goes', () => {
  it('stands when still and walks when moving, without flickering about the line', () => {
    expect(clipFor(0, null)).toBe('stand')
    expect(clipFor(WALK_SPEED, 'stand')).toBe('walk')
    expect(clipFor(MOVING * 0.8, 'stand')).toBe('stand')
    expect(clipFor(MOVING * 0.8, 'walk')).toBe('walk')
    expect(clipFor(MOVING * 0.3, 'walk')).toBe('stand')
  })

  it('runs the walk as fast as the ground goes by, so the hooves do not slide', () => {
    expect(paceFor(WALK_SPEED) * WALK_COVERS).toBeCloseTo(WALK_SPEED, 5)
    expect(paceFor(0.5) * WALK_COVERS).toBeCloseTo(0.5, 5)
    // A smaller horse takes more steps over the same ground
    expect(paceFor(WALK_SPEED, 0.9)).toBeGreaterThan(paceFor(WALK_SPEED, 1))
    // A stride measured longer than the usual one is stepped more slowly, and a horse that barely moves barely steps
    expect(paceFor(WALK_SPEED, 1, 1.1) * 1.1).toBeCloseTo(WALK_SPEED, 5)
    expect(paceFor(0.05)).toBeLessThan(0.1)
  })

  it('tolts with quicker steps than the walk, but not a blur of them', () => {
    const beats = paceFor(TOLT_SPEED) / 1.333
    expect(paceFor(TOLT_SPEED)).toBeGreaterThan(paceFor(WALK_SPEED) * 2)
    expect(beats).toBeGreaterThan(1.6)
    expect(beats).toBeLessThan(2.6)
    for (let v = 0; v < 4; v += 0.1) expect(paceFor(v + 0.1)).toBeGreaterThanOrEqual(paceFor(v))
  })

  it('reaches further at the tolt by as much as its steps fall short, so the hooves cover the ground it does', () => {
    expect(reachFor(WALK_SPEED)).toBe(1)
    expect(reachFor(0.3)).toBe(1)
    expect(reachFor(TOLT_SPEED)).toBeGreaterThan(1.2)
    expect(reachFor(TOLT_SPEED)).toBeLessThan(1.4)
    for (const size of [0.96, 1, 1.04]) {
      for (let v = 1.5; v <= TOLT_SPEED; v += 0.1) expect(paceFor(v, size) * WALK_COVERS * reachFor(v, size) * size).toBeCloseTo(v, 5)
      for (let v = 0; v < 4; v += 0.1) expect(reachFor(v + 0.1, size)).toBeGreaterThanOrEqual(reachFor(v, size) - 1e-9)
    }
  })

  it('goes collected only at the tolt', () => {
    expect(collected(WALK_SPEED)).toBe(0)
    expect(collected(TOLT_SPEED)).toBe(1)
  })

  it('stands on the slope it is on', () => {
    const out = { y: 0, pitch: 0, roll: 0 }
    expect(footing(3, 4, 1.2, out, () => 2)).toMatchObject({ y: 2, pitch: 0, roll: 0 })
    // Ground rising towards +z: facing +z the nose is up, facing -z it is down
    const hill = (_x: number, z: number) => 0.2 * z
    expect(footing(0, 0, 0, out, hill).pitch).toBeLessThan(-0.1)
    expect(footing(0, 0, Math.PI, out, hill).pitch).toBeGreaterThan(0.1)
    // Facing +x on the same hill, its right side (+z) is the high one
    expect(footing(0, 0, Math.PI / 2, out, hill).roll).toBeLessThan(-0.1)
    expect(footing(0, 5, 0, out, hill).y).toBeCloseTo(1, 5)
  })

  it('leans into a turn, more the faster it goes', () => {
    expect(bank(0, 1)).toBe(0)
    expect(bank(3.4, 0.4)).toBeGreaterThan(bank(1, 0.4))
    expect(bank(3.4, -0.4)).toBeLessThan(0)
  })
})
