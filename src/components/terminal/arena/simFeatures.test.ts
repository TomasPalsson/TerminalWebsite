import { describe, expect, it, vi } from 'vitest'
import { DT, aimAt, clean, events, gem, input, own, plant, steps } from './simTestKit'
import { createRun, stepRun } from './sim'
import { leaders } from './simKinds'
import { applyUpgrade, evolutionReady, rerollChoices, rollChoices } from './upgrades'
import type { ArenaEvent } from './types'

// These scenarios are laid out on a level floor: the hills have their own test (terrainStand.test.ts)
vi.mock('./terrain', () => ({ heightAt: () => 0, terrain: { seed: 1 }, rerollTerrain: () => {}, HILL: 3.2 }))

describe('new enemies', () => {
  it('worm segments follow the one ahead', () => {
    const run = clean(20)
    run.t = 100
    for (let i = 0; i < 200; i++) stepRun(run, DT, input({ invulnerable: true }))
    const worms = run.enemies.filter((e) => e.kind === 'worm')
    expect(worms.length).toBeGreaterThanOrEqual(6)
    const line = createRun(21)
    line.t = 100
    const head = plant(line, 'worm', 0, -20)
    const tail = plant(line, 'worm', 0, -22)
    leaders.set(tail, head)
    const before = Math.hypot(tail.x - head.x, tail.z - head.z)
    steps(line, input({ invulnerable: true }), 1)
    expect(Math.hypot(tail.x - head.x, tail.z - head.z)).toBeLessThan(before + 1.5)
    expect(Math.hypot(head.x, head.z - 0)).toBeLessThan(20)
  })

  it('a spammer keeps its distance and its shot hurts', () => {
    const run = clean(22)
    const sp = plant(run, 'spammer', 0, -30)
    const inp = input()
    steps(run, inp, 12)
    const d = Math.hypot(sp.x, sp.z)
    expect(d).toBeGreaterThan(10)
    expect(d).toBeLessThan(18)
    expect(events(run, 'enemyShot').length).toBeGreaterThan(0)
    const hp = run.hp
    run.events.length = 0
    run.shots.push({ id: 999, x: 0, y: 1.2, z: -5, vx: 0, vz: 14, life: 4, dmg: 10 })
    run.iframes = 0
    steps(run, inp, 0.6)
    expect(run.hp).toBeLessThan(hp)
    expect(events(run, 'hurt').length).toBeGreaterThan(0)
  })

  it('a shot passes a dashing player', () => {
    const run = clean(23)
    run.shots.push({ id: 999, x: 0, y: 1.2, z: -2, vx: 0, vz: 14, life: 4, dmg: 10 })
    steps(run, input({ invulnerable: true }), 0.5)
    expect(run.hp).toBe(100)
  })

  it('a locker shield soaks frontal bolts', () => {
    const front = clean(24)
    const a = plant(front, 'locker', 0, -10)
    const inp = input({ firing: true })
    aimAt(inp, 0, a.y, -10)
    for (let i = 0; i < 12 && events(front, 'hit').length === 0; i++) stepRun(front, DT, inp)
    const first = events(front, 'hit')[0] as Extract<ArenaEvent, { type: 'hit' }>
    expect(first.dmg).toBeLessThanOrEqual(12 * 2 * 0.2 + 1e-9)
    expect(a.flash).toBeGreaterThan(0)
    const back = clean(24)
    plant(back, 'locker', 0, -10)
    const behind = input({ firing: true, muzzle: { x: 0, y: 1.4, z: -14 }, dir: { x: 0, y: 0, z: 1 } })
    steps(back, behind, 0.3)
    const bh = events(back, 'hit')[0] as Extract<ArenaEvent, { type: 'hit' }>
    expect(bh.dmg).toBeGreaterThanOrEqual(12)
  })
})

describe('multishot', () => {
  it('fans bolts out side by side with the middle one on the crosshair', () => {
    const run = clean(40)
    run.stats.bolts = 3
    stepRun(run, DT, input({ firing: true }))
    const [a, b, c] = run.bolts
    expect(run.bolts).toHaveLength(3)
    expect(Math.abs(a.x - b.x)).toBeGreaterThan(0.25)
    expect(Math.abs(c.x - b.x)).toBeGreaterThan(0.25)
    expect(Math.abs(b.vx)).toBeLessThan(2)
    expect(Math.abs(a.vx)).toBeGreaterThan(5)
  })
})

describe('evolutions, surges, crates', () => {
  it('a chest gives the evolution when a pair qualifies', () => {
    const run = clean(30)
    own(run, 'cursor', 'firewall')
    gem(run, 'chest', 0)
    steps(run, input({ invulnerable: true }), 0.5)
    expect(run.upgrades.bluescreen).toBe(1)
    expect(events(run, 'evolve')).toEqual([{ type: 'evolve', id: 'bluescreen' }])
    expect(events(run, 'chest')).toEqual([{ type: 'chest', got: ['bluescreen'], oc: [] }])
  })

  it('no evolution below max weapon level or without the passive', () => {
    const run = clean(31)
    own(run, 'ping')
    run.upgrades.grep = 1
    run.upgrades.ping = 4
    expect(evolutionReady(run)).toBeNull()
    run.upgrades.ping = 5
    expect(evolutionReady(run)).toBe('ddos')
    run.upgrades.ddos = 1
    expect(evolutionReady(run)).toBeNull()
  })

  it('bluescreen has 12 blocks that knock back', () => {
    const run = clean(32)
    run.upgrades.bluescreen = 1
    const e = plant(run, 'daemon', 3.2, 0)
    e.hp = e.maxHp = 1e6
    for (let i = 0; i < 40; i++) stepRun(run, DT, input({ invulnerable: true }))
    expect(events(run, 'hit').length).toBeGreaterThan(3)
  })

  it('ddos pings fast and slows', () => {
    const run = clean(33)
    run.upgrades.ddos = 1
    const e = plant(run, 'daemon', 9, 0)
    e.hp = e.maxHp = 1e6
    steps(run, input({ invulnerable: true }), 2)
    expect(events(run, 'ping').length).toBeGreaterThanOrEqual(2)
    expect(events(run, 'ping')[0]).toMatchObject({ radius: 4 * 1.6 })
  })

  it('rmrf chains ten targets', () => {
    const run = clean(34)
    run.upgrades.rmrf = 1
    run.upgrades.kill9 = 5
    for (let i = 0; i < 12; i++) plant(run, 'daemon', 5 + i * 0.5, 0).hp = 1e6
    steps(run, input({ invulnerable: true }), 0.2)
    const zap = events(run, 'zap')[0] as Extract<ArenaEvent, { type: 'zap' }>
    expect(zap.points).toHaveLength(11)
  })

  it('forkbomb throws 4 minis per gun kill', () => {
    const run = clean(35)
    run.upgrades.forkbomb = 1
    const a = plant(run, 'bug', 0, -6)
    const inp = input({ firing: true })
    aimAt(inp, 0, a.y, -6)
    stepRun(run, DT, inp)
    steps(run, { ...inp, firing: false }, 0.3)
    expect(a.dead).toBe(true)
    expect(run.bolts.filter((b) => b.mini)).toHaveLength(4)
  })

  it('a surge of 40 closes in at 60 s', () => {
    const run = clean(36)
    run.t = 59.99
    stepRun(run, DT, input({ invulnerable: true }))
    expect(events(run, 'surge')).toHaveLength(1)
    expect(run.enemies.length).toBeGreaterThanOrEqual(40)
    const again = clean(36)
    again.t = 200
    stepRun(again, DT, input({ invulnerable: true }))
    expect(again.enemies.filter((e) => e.kind === 'worm').length).toBeGreaterThanOrEqual(40)
  })

  it('crates start at three, break into a gem, and are replaced', () => {
    expect(createRun(37).crates).toHaveLength(3)
    const run = clean(37)
    run.crates.push({ id: 900, x: 0, z: -8, hp: 30 })
    const inp = input({ firing: true })
    aimAt(inp, 0, 0.5, -8)
    steps(run, inp, 1)
    expect(run.crates.find((c) => c.id === 900)).toBeUndefined()
    expect(events(run, 'crate')).toHaveLength(1)
    expect(run.gems.some((g) => ['heart', 'magnet', 'bomb'].includes(g.kind))).toBe(true)
    steps(run, input({ invulnerable: true }), 20)
    expect(run.crates.length).toBeGreaterThanOrEqual(3)
    expect(run.crates.length).toBeLessThanOrEqual(5)
  })

  it('a bomb gem kills every non-boss enemy within 18 m', () => {
    const run = clean(38)
    const near = plant(run, 'daemon', 10, 0)
    const far = plant(run, 'daemon', 30, 0)
    const boss = plant(run, 'boss', 5, 5)
    gem(run, 'bomb', 0)
    steps(run, input({ invulnerable: true }), 0.5)
    expect(near.dead).toBe(true)
    expect(far.dead).toBe(false)
    expect(boss.dead).toBe(false)
    expect(events(run, 'bomb')).toHaveLength(1)
    expect(events(run, 'kill').length).toBeGreaterThanOrEqual(1)
  })
})

describe('perks in a run', () => {
  it('change stats, rerolls and lives, and survive upgrades', () => {
    const run = createRun(40, { hp: 2, damage: 5, pickup: 1, greed: 3, reroll: 2, revive: 1 })
    expect(run.hp).toBe(120)
    expect(run.stats.damage).toBeCloseTo(12 * 1.3)
    expect(run.stats.pickup).toBeCloseTo(6 * 1.15)
    expect(run.stats.xpGain).toBeCloseTo(1.3)
    expect([run.rerolls, run.revives]).toEqual([2, 1])
    applyUpgrade(run, 'heavy')
    expect(run.stats.maxHp).toBe(120)
    expect(run.stats.damage).toBeCloseTo(12 * 1.3 * 1.3)
  })

  it('rerollChoices spends a reroll and redeals', () => {
    const run = createRun(41, { reroll: 1 })
    run.choices = rollChoices(run)
    rerollChoices(run)
    expect(run.rerolls).toBe(0)
    expect(run.choices).toHaveLength(3)
    rerollChoices(run)
    expect(run.rerolls).toBe(0)
  })

  it('a revive stands in for dying once', () => {
    const run = clean(42)
    run.revives = 1
    run.hp = 3
    const bug = plant(run, 'bug', 0, 0)
    const far = plant(run, 'bug', 30, 0)
    stepRun(run, DT, input())
    expect(run.over).toBeNull()
    expect(run.hp).toBe(50)
    expect(run.revives).toBe(0)
    expect(bug.dead).toBe(true)
    expect(far.dead).toBe(false)
    expect(events(run, 'revive')).toHaveLength(1)
    run.hp = 1
    run.iframes = 0
    plant(run, 'bug', 0, 0)
    stepRun(run, DT, input())
    expect(run.over).toBe('lost')
  })
})


describe('characters and damage', () => {
  it('starting kits apply and fill hp', () => {
    const h = createRun(1, {}, 'hacker')
    expect(h.upgrades.kill9).toBe(1)
    expect(h.upgrades.crit).toBe(1)
    expect(h.hp).toBe(h.stats.maxHp)
    const s = createRun(1, {}, 'sysadmin')
    expect(s.stats.maxHp).toBe(125)
    expect(s.hp).toBe(125)
  })

  it('gun damage is tracked and never exceeds the hp enemies lost', () => {
    const run = clean(30)
    const enemy = plant(run, 'bug', 0, -12)
    const inp = input({ firing: true, invulnerable: true })
    aimAt(inp, enemy.x, enemy.y, enemy.z)
    let spawned = 0
    const push = run.enemies.push.bind(run.enemies)
    run.enemies.push = (...es) => {
      for (const e of es) spawned += e.maxHp
      return push(...es)
    }
    spawned += enemy.maxHp
    steps(run, inp, 30)
    const total = Object.values(run.damage).reduce((a, b) => a + b, 0)
    expect(run.damage.gun).toBeGreaterThan(0)
    expect(total).toBeLessThanOrEqual(spawned + 1e-6)
  })
})
