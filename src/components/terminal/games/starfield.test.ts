import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button } from './game'
import { StarfieldGame } from './starfield'
import { buildWave, fireDelay, isBossWave, makeEnemy, moveEnemy } from './starfieldParts'

const start = () => {
  const sfx = vi.fn()
  const game = new StarfieldGame({ random: seededRandom(3), sfx })
  const run = (seconds: number, held: Button[] = [], pressedFirst: Button[] = []) => {
    for (let i = 0; i < Math.round(seconds * 60) && !game.over; i++) {
      game.step({ held: new Set(held), pressed: new Set(i === 0 ? pressedFirst : []), pointer: null })
    }
  }
  return { game, run, sfx }
}

/** Skips the opening breather and lets the first wave be replaced by our own */
const clearField = (game: StarfieldGame) => {
  game.enemies.length = 0
  game.wave = 1
}

describe('starfield', () => {
  it('fires on the press and keeps firing while a is held, faster with a better weapon', () => {
    const { game, run } = start()
    run(0.02, [], ['a'])
    expect(game.shots).toHaveLength(1)
    run(1, ['a'])
    expect(game.shots.length).toBeGreaterThanOrEqual(3)
    expect(fireDelay(4)).toBeLessThan(fireDelay(1))
  })

  it('leaves the first two seconds safe and the first wave harmless', () => {
    const { game, run } = start()
    run(2)
    expect(game.lives).toBe(3)
    expect(game.foes).toHaveLength(0)
    expect(buildWave(1, seededRandom(1)).every((e) => e.every === 0)).toBe(true)
    expect(buildWave(2, seededRandom(1)).some((e) => e.every > 0)).toBe(true)
  })

  it('scores a kill and drops a power-up from the carrier, which upgrades the weapon', () => {
    const { game, run } = start()
    clearField(game)
    game.enemies.push(makeEnemy('sine', { x: 160, y: 120, t: 1, carrier: true, worth: 10 }))
    game.shots.push({ x: 160, y: 120, vx: 0, vy: -300, spent: false })
    run(0.02)
    expect(game.score).toBe(10)
    expect(game.pickups).toHaveLength(1)
    game.pickups[0].x = game.px
    game.pickups[0].y = game.py
    run(0.02)
    expect(game.weapon).toBe(2)
    expect(game.pickups).toHaveLength(0)
  })

  it('a hit costs a life and a weapon level, then the ship is untouchable for a while', () => {
    const { game, run } = start()
    clearField(game)
    game.weapon = 3
    game.foes.push({ x: game.px, y: game.py, vx: 0, vy: 0, spent: false })
    run(0.02)
    expect([game.lives, game.weapon, game.alive]).toEqual([2, 2, false])
    run(1.2)
    expect(game.alive).toBe(true)
    expect(game.invuln).toBeGreaterThan(1)
    game.foes.push({ x: game.px, y: game.py, vx: 0, vy: 0, spent: false })
    run(0.02)
    expect(game.lives).toBe(2)
  })

  it('never drops the weapon below one, and the last life ends the game only after the blast', () => {
    const { game, run } = start()
    clearField(game)
    game.lives = 1
    game.foes.push({ x: game.px, y: game.py, vx: 0, vy: 0, spent: false })
    run(0.5)
    expect(game.weapon).toBe(1)
    expect(game.over).toBeNull()
    run(1.5)
    expect(game.over).toBe('lost')
  })

  it('a boss comes every fourth wave, takes many hits and pays well', () => {
    expect([1, 2, 3, 4, 8].map(isBossWave)).toEqual([false, false, false, true, true])
    const { game, run } = start()
    clearField(game)
    game.wave = 3
    run(0.6)
    const boss = game.boss
    expect(boss).not.toBeNull()
    if (!boss) return
    run(2.5)
    boss.hp = 1
    game.shots.push({ x: boss.x, y: boss.y, vx: 0, vy: 0, spent: false })
    run(0.02)
    expect(game.boss).toBeNull()
    expect(game.score).toBeGreaterThanOrEqual(750)
  })

  it('beating a boss earns a spare life, never more than five', () => {
    const { game, run } = start()
    clearField(game)
    game.wave = 3
    run(3.2)
    const boss = game.boss
    expect(boss).not.toBeNull()
    if (!boss) return
    game.lives = 5
    boss.hp = 1
    game.shots.push({ x: boss.x, y: boss.y, vx: 0, vy: 0, spent: false })
    run(0.02)
    expect(game.boss).toBeNull()
    expect(game.lives).toBe(5)
  })

  it('does nothing for a long time and still ends', () => {
    const { game, run } = start()
    run(120)
    expect(game.over).toBe('lost')
  })

  it('a boss is not hurt while it is still flying in', () => {
    const { game, run } = start()
    clearField(game)
    game.wave = 3
    run(0.6)
    const boss = game.boss
    expect(boss).not.toBeNull()
    if (!boss) return
    const hp = boss.hp
    game.shots.push({ x: boss.x, y: boss.y, vx: 0, vy: 0, spent: false })
    run(0.02)
    expect(boss.hp).toBe(hp)
  })

  it('a diver locks on once and does not follow the ship afterwards', () => {
    const e = makeEnemy('dive', { ox: 100, t: 1.75 })
    moveEnemy(e, 50)
    expect(e.aim).toBe(50)
    e.t = 2.5
    moveEnemy(e, 300)
    expect(e.aim).toBe(50)
    expect(e.x).toBeLessThan(100)
  })
})
