import { describe, expect, it } from 'vitest'
import { createRun } from './sim'
import { makeEnemy, moveEnemies } from './simEnemy'
import { newMoveState, noKeys, stepMove } from './playerMove'
import { heightAt, terrain } from './terrain'
import type { PlayerInput } from './types'

/** The hilliest spot on a coarse grid of the play circle */
function hilltop() {
  let best = { x: 0, z: 0, h: -9 }
  for (let x = -40; x <= 40; x += 2) for (let z = -40; z <= 40; z += 2) if (heightAt(x, z) > best.h) best = { x, z, h: heightAt(x, z) }
  return best
}

describe('standing on the terrain', () => {
  it('puts the player and a bug on the ground at a hilltop', () => {
    terrain.seed = 3
    const top = hilltop()
    expect(top.h).toBeGreaterThan(1)

    const s = newMoveState(top.x, top.z)
    for (let i = 0; i < 240; i++) stepMove(s, noKeys(), 0, 1 / 120, 1)
    expect(s.grounded).toBe(true)
    expect(s.y).toBeCloseTo(heightAt(s.x, s.z), 5)

    const run = createRun(1)
    const bug = makeEnemy(run, 'bug', top.x, top.z)
    run.enemies.push(bug)
    const input = { x: top.x + 3, y: 1.6, z: top.z, dir: { x: 1, y: 0, z: 0 }, muzzle: { x: 0, y: 0, z: 0 }, firing: false, invulnerable: false } as PlayerInput
    moveEnemies(run, 0.1, input)
    expect(bug.y).toBeCloseTo(heightAt(bug.x, bug.z) + bug.r, 5)
    expect(bug.y).toBeGreaterThan(1)
  })
})
