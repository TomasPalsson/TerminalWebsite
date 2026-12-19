import { describe, expect, it } from 'vitest'
import { ARENA } from './types'
import { MOVE, newMoveState, noKeys, stepMove } from './playerMove'

const DT = 1 / 120

function run(s: ReturnType<typeof newMoveState>, seconds: number, keys = noKeys(), yaw = 0) {
  for (let t = 0; t < seconds; t += DT) stepMove(s, keys, yaw, DT, 1)
}

describe('stepMove', () => {
  it('walks forward at 7 m/s', () => {
    const s = newMoveState(0, 0)
    run(s, 1, { ...noKeys(), fwd: true })
    expect(Math.hypot(s.vx, s.vz)).toBeCloseTo(7, 1)
    expect(s.z).toBeLessThan(-6)
  })

  it('does not go faster diagonally and honours the speed multiplier', () => {
    const s = newMoveState(0, 0)
    for (let t = 0; t < 1; t += DT) stepMove(s, { ...noKeys(), fwd: true, right: true }, 0, DT, 1.5)
    expect(Math.hypot(s.vx, s.vz)).toBeCloseTo(10.5, 1)
  })

  it('reaches the jump apex of v^2 / 2g', () => {
    const s = newMoveState(0, 0)
    let top = 0
    stepMove(s, { ...noKeys(), jump: true }, 0, DT, 1)
    for (let t = 0; t < 1; t += DT) {
      stepMove(s, noKeys(), 0, DT, 1)
      top = Math.max(top, s.y)
    }
    expect(top).toBeCloseTo((MOVE.jump * MOVE.jump) / (2 * MOVE.gravity), 1)
    expect(s.grounded).toBe(true)
  })

  it('double jumps once only', () => {
    const s = newMoveState(0, 0)
    const jump = () => stepMove(s, { ...noKeys(), jump: true }, 0, DT, 1)
    jump()
    run(s, 0.1)
    jump()
    expect(s.vy).toBeGreaterThan(MOVE.doubleJump - 0.5)
    run(s, 0.05)
    const vy = s.vy
    jump()
    expect(s.vy).toBeLessThan(vy)
    run(s, 2)
    jump()
    expect(s.vy).toBeGreaterThan(MOVE.jump - 0.5)
  })

  it('dashes with i-frames, then waits out the cooldown', () => {
    const s = newMoveState(0, 0)
    stepMove(s, { ...noKeys(), dash: true }, 0, DT, 1)
    expect(s.dashT).toBeGreaterThan(0)
    expect(Math.hypot(s.vx, s.vz)).toBeCloseTo(MOVE.dashSpeed, 3)
    run(s, MOVE.dashTime + 0.02)
    expect(s.dashT).toBe(0)
    stepMove(s, { ...noKeys(), dash: true }, 0, DT, 1)
    expect(s.dashT).toBe(0)
    run(s, MOVE.dashCooldown)
    stepMove(s, { ...noKeys(), dash: true }, 0, DT, 1)
    expect(s.dashT).toBeGreaterThan(0)
  })

  it('launches from a jump pad', () => {
    const p = ARENA.pads[0]
    const s = newMoveState(p.x, p.z)
    stepMove(s, noKeys(), 0, DT, 1)
    expect(s.vy).toBeGreaterThan(ARENA.lift - 1)
    expect(s.grounded).toBe(false)
  })

  it('stays inside the wall', () => {
    const s = newMoveState(0, 0)
    run(s, 20, { ...noKeys(), fwd: true })
    expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(ARENA.radius - MOVE.wallGap + 1e-6)
  })
})
