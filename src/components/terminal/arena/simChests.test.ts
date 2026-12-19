import { describe, expect, it } from 'vitest'
import { chestPrice, stepChests, tryOpenChest } from './simChests'
import { createRun, stepRun } from './sim'
import { DT, input, plant } from './simTestKit'
import { goldFor } from './gold'

/** A run with the player standing next to its first chest */
function atChest(seed = 7) {
  const run = createRun(seed)
  const c = run.chests[0]
  run.player.x = c.x + 1
  run.player.z = c.z
  return { run, inp: input({ x: c.x + 1, z: c.z }) }
}

describe('world chests', () => {
  it('starts with six, spreads new ones in over time and stops at eight', () => {
    const run = createRun(3)
    expect(run.chests).toHaveLength(6)
    for (let i = 0; i < 100; i++) stepChests(run, 1)
    expect(run.chests).toHaveLength(8)
  })

  it('price: first free, then rising with every chest bought', () => {
    const prices = [0, 1, 2, 3, 4].map(chestPrice)
    expect(prices[0]).toBe(0)
    for (let i = 1; i < prices.length; i++) expect(prices[i]).toBeGreaterThan(prices[i - 1])
  })

  it('opens the first for free, then needs gold for the next', () => {
    const { run } = atChest()
    expect(tryOpenChest(run)).toBe(true)
    run.ceremony = null
    const c = run.chests[0]
    Object.assign(run.player, { x: c.x, z: c.z })
    expect(tryOpenChest(run)).toBe(false)
    expect(run.chests).toHaveLength(5)
    run.gold = chestPrice(1)
    expect(tryOpenChest(run)).toBe(true)
    expect(run.gold).toBe(0)
  })

  it('cannot open from far away', () => {
    const run = createRun(7)
    run.player.x = 100
    expect(tryOpenChest(run)).toBe(false)
  })

  it('applies the prizes and pauses the run until collected', () => {
    const { run, inp } = atChest()
    tryOpenChest(run)
    expect(run.ceremony?.got.length).toBeGreaterThan(0)
    const got = run.ceremony!.got
    expect(got.some((id) => (run.upgrades[id] ?? 0) > 0)).toBe(true)
    const t = run.t
    for (let i = 0; i < 30; i++) stepRun(run, DT, inp)
    expect(run.t).toBe(t)
  })

  it('kills pay gold, elites and big kinds more', () => {
    expect(goldFor('daemon', false, 0)).toBeGreaterThan(goldFor('bug', false, 0))
    expect(goldFor('bug', true, 0)).toBe(goldFor('bug', false, 0) * 5)
    const run = createRun(5)
    run.crates.length = 0
    const e = plant(run, 'bug', 0, -3)
    e.hp = 1
    run.bolts.push({ id: 99, x: 0, y: e.y, z: -3, vx: 0, vy: 0, vz: -1, life: 1, dmg: 99, pierce: 0, bounces: 0, radius: 0.5, mini: false, hits: [] })
    stepRun(run, DT, input())
    expect(run.gold).toBeGreaterThan(0)
  })
})
