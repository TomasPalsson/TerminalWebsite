import { describe, expect, it } from 'vitest'
import { createRun } from './sim'
import { OC_MAX } from './overclock'
import { SLOTS, UPGRADES, applyUpgrade, baseStats, rollChoices, statsFor } from './upgrades'
import type { UpgradeId } from './types'

describe('upgrades', () => {
  it('statsFor with nothing owned is the base', () => {
    expect(statsFor({})).toEqual(baseStats())
  })

  it('stacks levels', () => {
    const s = statsFor({ rapid: 2, multi: 3, pierce: 2, segfault: 1 })
    expect(s.fireRate).toBeCloseTo(7)
    expect(s.bolts).toBe(4)
    expect(s.pierce).toBe(2)
    expect(s.explodeRadius).toBeCloseTo(2)
  })

  it('rollChoices gives distinct, unmaxed cards', () => {
    const run = createRun(1)
    run.upgrades.rapid = 5
    for (let i = 0; i < 50; i++) {
      const cards = rollChoices(run)
      expect(cards).toHaveLength(3)
      expect(new Set(cards.map((c) => c.id)).size).toBe(3)
      // a maxed item may come back only as a +1 overclock card
      expect(cards.some((c) => c.id === 'rapid' && c.mode !== 'oc')).toBe(false)
    }
  })

  it('offers no new weapon once four are owned', () => {
    const run = createRun(2)
    Object.assign(run.upgrades, { cursor: 1, ping: 1, kill9: 1, fork: 1 } satisfies Partial<Record<UpgradeId, number>>)
    for (let i = 0; i < 50; i++) {
      for (const c of rollChoices(run, 20)) expect(UPGRADES[c.id].kind === 'weapon' && c.mode === 'new' ? (run.upgrades[c.id] ?? 0) > 0 : true).toBe(true)
    }
  })

  it('returns fewer cards when almost everything is maxed', () => {
    const run = createRun(3)
    for (const id of Object.keys(UPGRADES) as UpgradeId[]) run.upgrades[id] = 5
    for (const id of Object.keys(UPGRADES) as UpgradeId[]) run.overclock[id] = OC_MAX
    run.upgrades.rapid = 4
    expect(rollChoices(run).map((c) => c.id)).toEqual(['rapid'])
  })

  it('a finished build is offered gold and a heal, which pay out and take no slot', () => {
    const run = createRun(3)
    for (const id of Object.keys(UPGRADES) as UpgradeId[]) if (UPGRADES[id].kind !== 'bonus') [run.upgrades[id], run.overclock[id]] = [UPGRADES[id].max, OC_MAX]
    const cards = rollChoices(run).map((c) => c.id).sort()
    expect(cards).toEqual(['bounty', 'patch'])
    const gold = run.gold
    applyUpgrade(run, 'bounty')
    expect(run.gold).toBe(gold + 60)
    expect(run.upgrades.bounty).toBeUndefined()
  })

  it('offers nothing new of a kind once its slots are full', () => {
    const run = createRun(3)
    const guns = (Object.keys(UPGRADES) as UpgradeId[]).filter((id) => UPGRADES[id].kind === 'gun')
    guns.slice(0, SLOTS.gun ?? 0).forEach((id) => (run.upgrades[id] = 1))
    for (let i = 0; i < 50; i++) for (const c of rollChoices(run, 30)) if (UPGRADES[c.id].kind === 'gun' && c.mode === 'new') expect(run.upgrades[c.id]).toBeGreaterThan(0)
  })

  it('never offers evolutions, and they are defined', () => {
    const run = createRun(5)
    for (let i = 0; i < 100; i++) for (const c of rollChoices(run, 30)) expect(UPGRADES[c.id].kind).not.toBe('evolution')
    expect(['bluescreen', 'ddos', 'rmrf', 'forkbomb'].map((id) => UPGRADES[id as UpgradeId].max)).toEqual([1, 1, 1, 1])
  })

  it('applyUpgrade caps at max, sudo heals, hp never exceeds max', () => {
    const run = createRun(4)
    run.hp = 50
    applyUpgrade(run, 'sudo')
    expect(run.stats.maxHp).toBe(125)
    expect(run.hp).toBe(75)
    for (let i = 0; i < 9; i++) applyUpgrade(run, 'rapid')
    expect(run.upgrades.rapid).toBe(5)
    run.hp = 125
    applyUpgrade(run, 'sudo')
    expect(run.hp).toBe(150)
  })
})
