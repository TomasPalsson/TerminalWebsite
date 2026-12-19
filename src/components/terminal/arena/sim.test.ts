import { describe, expect, it } from 'vitest'
import { chooseUpgrade, createRun, stepRun, xpNeed } from './sim'
import { collectChest } from './simChests'
import { resolveSwap, swapOptions } from './simSwap'
import { bossScale } from './simEnemy'
import { heightAt } from './terrain'
import { killEnemy } from './simKill'
import { DT, aimAt, events, gem, input, plant, steps } from './simTestKit'
import { applyUpgrade } from './upgrades'
import { ARENA, type Enemy } from './types'

describe('sim', () => {
  it('xpNeed follows the design formula', () => {
    expect(xpNeed(1)).toBe(7)
    expect(xpNeed(5)).toBe(Math.round(5 + 1.6 * 5 ** 1.65))
  })

  it('spawning ramps up', () => {
    const run = createRun(1)
    const inp = input({ invulnerable: true })
    steps(run, inp, 10)
    const early = run.enemies.length
    steps(run, inp, 60)
    expect(run.enemies.length).toBeGreaterThan(early * 2)
    // 220 for the ordinary swarm, plus the 40 of the 1:00 surge
    expect(run.enemies.length).toBeLessThanOrEqual(260)
  })

  it('never spawns straight behind where the player looks', () => {
    const run = createRun(4)
    const inp = input({ invulnerable: true, dir: { x: 0, y: 0, z: -1 } })
    const seen = new Set<number>()
    let behind = 0
    for (let i = 0; i < 20; i++) {
      steps(run, inp, 1)
      for (const e of run.enemies) {
        if (seen.has(e.id) || e.kind === 'worm') continue
        seen.add(e.id)
        // Looking down -z: straight behind is +z, within 45 degrees of it
        if (e.z > Math.abs(e.x)) behind++
      }
    }
    expect(seen.size).toBeGreaterThan(20)
    expect(behind).toBe(0)
  })

  it('a gun bolt kills a bug and drops a gem', () => {
    const run = createRun(2)
    const bug = plant(run, 'bug', 0, -10)
    const inp = input({ firing: true })
    aimAt(inp, 0, bug.y, -10)
    steps(run, inp, 1)
    expect(bug.dead).toBe(true)
    expect(run.kills).toBe(1)
    expect(run.gems.some((g) => g.kind === 'xp')).toBe(true)
    expect(events(run, 'kill').length).toBe(1)
  })

  it('standing on gems levels up, asks for a card and freezes time', () => {
    const run = createRun(3)
    for (let i = 0; i < 7; i++) gem(run, 'xp', 1)
    steps(run, input({ invulnerable: true }), 1)
    expect(run.level).toBe(2)
    expect(run.choices).toHaveLength(3)
    const t = run.t
    steps(run, input(), 1)
    expect(run.t).toBe(t)
  })

  it('chooseUpgrade applies the card and recomputes stats', () => {
    const run = createRun(4)
    run.choices = [{ id: 'heavy', level: 1 }]
    run.pending = 1
    chooseUpgrade(run, 0)
    expect(run.upgrades.heavy).toBe(1)
    expect(run.stats.damage).toBeCloseTo(12 * 1.3)
    expect(run.choices).toBeNull()
    expect(run.pending).toBe(0)
  })

  it('pierce never hits the same enemy twice', () => {
    const run = createRun(5)
    applyUpgrade(run, 'pierce')
    applyUpgrade(run, 'pierce')
    const big = plant(run, 'daemon', 0, -8)
    big.hp = big.maxHp = 1e9
    const inp = input({ firing: true })
    aimAt(inp, 0, big.y, -8)
    stepRun(run, DT, inp)
    inp.firing = false
    for (let i = 0; i < 40; i++) {
      stepRun(run, DT, inp)
      for (const b of run.bolts) expect(new Set(b.hits).size).toBe(b.hits.length)
    }
    expect(events(run, 'hit').length).toBe(1)
  })

  it('a leak splits into three bugs', () => {
    const run = createRun(6)
    const leak = plant(run, 'leak', 5, 5)
    killEnemy(run, leak)
    expect(run.enemies.filter((e) => e.kind === 'bug')).toHaveLength(3)
  })

  it('an elite drops a chest that grants an upgrade', () => {
    const run = createRun(7)
    const elite = plant(run, 'virus', 30, 30, true)
    expect(elite.hp).toBeCloseTo(26 * 5)
    killEnemy(run, elite)
    const chest = run.gems.find((g) => g.kind === 'chest')
    expect(chest).toBeDefined()
    chest!.x = 0
    chest!.z = 0
    steps(run, input({ invulnerable: true }), 0.5)
    expect(events(run, 'chest')).toHaveLength(1)
    expect(Object.keys(run.upgrades).length).toBeGreaterThanOrEqual(1)
  })

  it('contact damage respects iframes and invulnerable', () => {
    const run = createRun(8)
    plant(run, 'bug', 0, 0)
    stepRun(run, DT, input())
    expect(run.hp).toBe(94)
    stepRun(run, DT, input())
    expect(run.hp).toBe(94)
    const safe = createRun(8)
    plant(safe, 'bug', 0, 0)
    steps(safe, input({ invulnerable: true }), 1)
    expect(safe.hp).toBe(100)
  })

  it('death ends the run as lost', () => {
    const run = createRun(9)
    run.hp = 3
    plant(run, 'bug', 0, 0)
    stepRun(run, DT, input())
    expect(run.over).toBe('lost')
    expect(run.events).toContainEqual({ type: 'over', won: false })
    const t = run.t
    stepRun(run, DT, input())
    expect(run.t).toBe(t)
  })

  it('the boss warns, arrives at bossAt, charges, and killing it wins', () => {
    const run = createRun(10)
    const inp = input({ invulnerable: true })
    run.t = ARENA.bossAt - 10.05
    steps(run, inp, 0.2)
    expect(events(run, 'boss')).toContainEqual({ type: 'boss', phase: 'warn' })
    expect(run.bossStage).toBe(1)
    steps(run, inp, 10, true)
    expect(run.bossStage).toBe(2)
    const boss = run.enemies.find((e) => e.kind === 'boss')!
    expect(boss.maxHp).toBe(6000 * bossScale(run.level))
    steps(run, inp, 6, true)
    expect(events(run, 'boss')).toContainEqual({ type: 'boss', phase: 'charge' })
    killEnemy(run, boss)
    expect(run.bossStage).toBe(3)
    steps(run, inp, 3, true)
    expect(run.over).toBe('won')
    expect(events(run, 'over')).toContainEqual({ type: 'over', won: true })
  })
})

/** Circles at 18 m, aims at the nearest enemy, always takes card 0 */
function bot(seed: number) {
  const run = createRun(seed)
  const inp = input()
  inp.firing = true
  let angle = 0
  let levelAt120 = 0
  while (!run.over && run.t < 330) {
    if (run.choices) chooseUpgrade(run, 0)
    collectChest(run)
    if (run.swap) resolveSwap(run, swapOptions(run)[0])
    angle += (7 * run.stats.speed * DT) / 18
    inp.x = Math.cos(angle) * 18
    inp.z = Math.sin(angle) * 18
    // Fired from eye level above the hill it stands on, as the real gun is
    inp.muzzle = { x: inp.x, y: heightAt(inp.x, inp.z) + 1.4, z: inp.z }
    let best: Enemy | null = null
    let bestD = Infinity
    for (const e of run.enemies) {
      const d = Math.hypot(e.x - inp.x, e.z - inp.z)
      if (d < bestD) {
        best = e
        bestD = d
      }
    }
    if (best) aimAt(inp, best.x, best.y, best.z)
    else inp.dir = { x: -Math.sin(angle), y: 0, z: Math.cos(angle) }
    const before = run.t
    stepRun(run, DT, inp)
    if (before < 120 && run.t >= 120) levelAt120 = run.level
    run.events.length = 0
  }
  return { run, levelAt120 }
}

describe('balance bot', () => {
  it.each([1, 2, 3])('seed %i survives and levels', (seed) => {
    const { run, levelAt120 } = bot(seed)
    console.log(`seed ${seed}: t=${run.t.toFixed(0)}s level=${run.level} kills=${run.kills} hp=${run.hp.toFixed(0)} won=${run.over === 'won'} lvl@120=${levelAt120}`)
    expect(run.t).toBeGreaterThanOrEqual(90)
    // 7, not 8: slot limits and the steeper late curve (picked to stop level-49 runs) slow the first minutes a little too
    expect(levelAt120).toBeGreaterThanOrEqual(7)
  }, 120_000)
})
