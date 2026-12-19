import { describe, expect, it } from 'vitest'
import { DEALER, rerollPrice } from './merchant'
import { createRun, stepRun } from './sim'
import { buyItem, closeShop, dealerInReach, openShop, rerollStock, shopView, stepMerchant } from './simMerchant'
import { DT, input } from './simTestKit'
import { sellable } from './merchant'
import { UPGRADES } from './upgrades'
import { ARENA } from './types'

/** A run at `t` seconds with no enemies in the way, stepped through the merchant only */
function at(t: number, seed = 11) {
  const run = createRun(seed)
  run.t = t
  return run
}

/** A run whose dealer has arrived, with the player standing at its counter and the shop open */
function shopping(gold = 10_000) {
  const run = at(DEALER.first)
  stepMerchant(run)
  Object.assign(run.player, { x: run.merchant.x, z: run.merchant.z })
  run.gold = gold
  expect(openShop(run)).toBe(true)
  return run
}

describe('the dealer: schedule', () => {
  it('arrives at 1:30, 15-25 m from the player, inside the arena, and says so', () => {
    const run = at(DEALER.first - 0.1)
    stepMerchant(run)
    expect(run.merchant.here).toBe(false)
    run.t = DEALER.first
    stepMerchant(run)
    const m = run.merchant
    expect(m.here).toBe(true)
    const d = Math.hypot(m.x - run.player.x, m.z - run.player.z)
    expect(d).toBeGreaterThanOrEqual(DEALER.minDist - 1e-6)
    expect(d).toBeLessThanOrEqual(DEALER.maxDist + 1e-6)
    expect(Math.hypot(m.x, m.z)).toBeLessThan(ARENA.radius)
    expect(run.events.some((e) => e.type === 'merchant' && e.phase === 'arrive')).toBe(true)
  })

  it('stays 40 s, leaves with a goodbye, and comes back two minutes after it arrived', () => {
    const run = at(DEALER.first)
    stepMerchant(run)
    run.t = DEALER.first + DEALER.stay - 0.1
    stepMerchant(run)
    expect(run.merchant.here).toBe(true)
    run.t = DEALER.first + DEALER.stay
    run.events.length = 0
    stepMerchant(run)
    expect(run.merchant.here).toBe(false)
    const bye = run.events.find((e) => e.type === 'merchant' && e.phase === 'leave')
    expect(bye && 'line' in bye && bye.line).toBeTruthy()
    run.t = DEALER.first + DEALER.every - 0.1
    stepMerchant(run)
    expect(run.merchant.here).toBe(false)
    run.t = DEALER.first + DEALER.every
    stepMerchant(run)
    expect(run.merchant.here).toBe(true)
    expect(run.merchant.visit).toBe(2)
  })

  it('never arrives once the boss is coming, and goes if the boss starts while it is here', () => {
    const late = at(ARENA.bossAt - 30)
    late.merchant.nextAt = 0
    stepMerchant(late)
    expect(late.merchant.here).toBe(false)
    const boss = at(DEALER.first + 5)
    boss.merchant.nextAt = 0
    boss.bossStage = 2
    stepMerchant(boss)
    expect(boss.merchant.here).toBe(false)
    const run = at(DEALER.first)
    stepMerchant(run)
    run.bossStage = 1
    stepMerchant(run)
    expect(run.merchant.here).toBe(false)
  })

  it('waits for time the run actually plays: a shop that is open freezes the clock', () => {
    const run = shopping()
    const t = run.t
    for (let i = 0; i < 30; i++) stepRun(run, DT, input({ x: run.player.x, z: run.player.z }))
    expect(run.t).toBe(t)
    closeShop(run)
    stepRun(run, DT, input({ x: run.player.x, z: run.player.z }))
    expect(run.t).toBeGreaterThan(t)
  })
})

describe('the dealer: shop', () => {
  it('opens only within reach of a stall that is there', () => {
    const run = at(DEALER.first)
    expect(openShop(run)).toBe(false)
    stepMerchant(run)
    expect(dealerInReach(run)).toBe(false)
    expect(openShop(run)).toBe(false)
    Object.assign(run.player, { x: run.merchant.x + 1, z: run.merchant.z })
    expect(openShop(run)).toBe(true)
    expect(shopView(run)?.tiles.length).toBeGreaterThanOrEqual(3)
  })

  it('stocks valid items, priced above a chest and climbing with run time', () => {
    const run = shopping()
    for (const item of run.merchant.stock) {
      expect(sellable(run, item)).toBe(true)
      expect(item.price).toBeGreaterThan(30)
      if (item.id) expect(UPGRADES[item.id]).toBeDefined()
    }
    const early = at(DEALER.first)
    const late = at(DEALER.first + 120)
    stepMerchant(early)
    stepMerchant(late)
    expect(late.merchant.stock[0].price).toBeGreaterThan(early.merchant.stock[0].price * 1.3 - 1)
  })

  it('buying takes the gold, applies the item and marks it sold', () => {
    const run = shopping(5000)
    const i = run.merchant.stock.findIndex((it) => it.kind === 'card')
    const item = run.merchant.stock[i]
    const before = run.upgrades[item.id!] ?? 0
    expect(buyItem(run, i)).toBe(true)
    expect(run.gold).toBe(5000 - item.price)
    expect(run.upgrades[item.id!]).toBe(before + 1)
    expect(item.sold).toBe(true)
    expect(buyItem(run, i)).toBe(false)
    expect(shopView(run)?.tiles[i].sold).toBe(true)
  })

  it('a heal heals, an overclock adds a stack', () => {
    const run = shopping(9000)
    run.hp = 10
    const heal = run.merchant.stock.findIndex((it) => it.kind === 'heal')
    expect(buyItem(run, heal)).toBe(true)
    expect(run.hp).toBeGreaterThan(50)
    run.merchant.stock.push({ kind: 'oc', id: 'rapid', price: 80, sold: false })
    run.upgrades.rapid = 1
    expect(buyItem(run, run.merchant.stock.length - 1)).toBe(true)
    expect(run.overclock.rapid).toBe(1)
  })

  it('cannot buy without the gold, or with the shop shut', () => {
    const run = shopping(0)
    expect(buyItem(run, 0)).toBe(false)
    expect(run.gold).toBe(0)
    expect(run.merchant.stock[0].sold).toBe(false)
    run.gold = 9999
    closeShop(run)
    expect(buyItem(run, 0)).toBe(false)
    expect(run.gold).toBe(9999)
  })

  it('rerolling costs gold, rises each time, and deals a fresh counter', () => {
    const run = shopping(9999)
    const first = rerollPrice(run.merchant)
    expect(rerollStock(run)).toBe(true)
    expect(run.gold).toBe(9999 - first)
    expect(rerollPrice(run.merchant)).toBeGreaterThan(first)
    expect(run.merchant.stock.every((it) => !it.sold && sellable(run, it))).toBe(true)
    run.gold = 0
    expect(rerollStock(run)).toBe(false)
  })

  it('sometimes sells an exploit, only while a slot is free', () => {
    let seen = 0
    for (let seed = 1; seed < 40; seed++) {
      const run = at(DEALER.first, seed)
      stepMerchant(run)
      seen += run.merchant.stock.filter((it) => it.kind === 'exploit').length
    }
    expect(seen).toBeGreaterThan(3)
    expect(seen).toBeLessThan(30)
    const full = at(DEALER.first)
    for (const id of ['leech', 'echo', 'panic'] as const) full.upgrades[id] = 1
    for (let i = 0; i < 20; i++) {
      full.merchant.here = false
      full.merchant.nextAt = 0
      stepMerchant(full)
      expect(full.merchant.stock.some((it) => it.kind === 'exploit')).toBe(false)
    }
  })

  it('does not disturb the main random stream', () => {
    const a = createRun(5)
    const b = createRun(5)
    a.t = b.t = DEALER.first
    stepMerchant(a)
    expect(a.rng()).toBe(b.rng())
  })
})
