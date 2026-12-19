import { describe, expect, it, vi } from 'vitest'
import { PERKS, buyPerk, emptyMeta, loadMeta, refundAll, saveMeta, shardsFor } from './meta'
import { PERK_IDS, STORE_TOTAL, spentOn } from './storeItems'
import { statsFor } from './upgrades'
import { createRun } from './sim'
import { priceFor } from './simChests'
import { UPGRADES } from './upgrades'

describe('meta', () => {
  it('no-ops without a window', () => {
    expect(loadMeta()).toEqual(emptyMeta())
    expect(() => saveMeta(emptyMeta())).not.toThrow()
  })

  it('shardsFor: kills/8 + level*3 + t/10, doubled for a win', () => {
    const run = createRun(1)
    run.kills = 80
    run.level = 10
    run.t = 125
    expect(shardsFor(run)).toBe(10 + 30 + 12)
    run.over = 'won'
    expect(shardsFor(run)).toBe(104)
  })

  it('buyPerk charges, levels up, and refuses when poor or maxed', () => {
    const m = { ...emptyMeta(), shards: 100 }
    const one = buyPerk(m, 'hp')
    expect(one).toEqual({ ...m, shards: 40, perks: { hp: 1 } })
    expect(m).toEqual({ ...emptyMeta(), shards: 100 })
    expect(buyPerk(one!, 'hp')).toBeNull()
    expect(buyPerk({ ...one!, shards: 500 }, 'hp')!.shards).toBe(410)
    expect(buyPerk({ ...emptyMeta(), shards: 10 }, 'hp')).toBeNull()
    expect(buyPerk({ ...emptyMeta(), shards: 999, perks: { revive: 1 } }, 'revive')).toBeNull()
  })

  it('costs grow', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(PERKS.hp.cost)).toEqual([60, 90, 135, 205, 305, 455, 685, 1025])
  })

  it('the whole store is 25-ish good runs of shards, and levels get steeper', () => {
    expect(PERK_IDS).toHaveLength(18)
    expect(STORE_TOTAL).toBeGreaterThan(35000)
    expect(STORE_TOTAL).toBeLessThan(65000)
    for (const id of PERK_IDS) {
      const costs = Array.from({ length: PERKS[id].max }, (_, i) => PERKS[id].cost(i))
      costs.slice(1).forEach((c, i) => expect(c).toBeGreaterThan(costs[i]))
    }
  })

  it('locked perks refuse to sell until the requirement is met', () => {
    const m = { ...emptyMeta(), shards: 99999 }
    expect(buyPerk(m, 'loadout')).toBeNull()
    expect(buyPerk({ ...m, life: { ...m.life, runs: 5 } }, 'loadout')!.perks).toEqual({ loadout: 1 })
  })

  it('refundAll returns every shard paid and clears the perks', () => {
    const m = { ...emptyMeta(), shards: 50, perks: { hp: 3, damage: 2 } }
    const back = refundAll(m)
    expect(back.perks).toEqual({})
    expect(back.shards).toBe(50 + spentOn('hp', 3) + spentOn('damage', 2))
    expect(spentOn('hp', 3)).toBe(60 + 90 + 135)
  })

  it('run perks: seed gold, preloaded gun mods, cheaper chests', () => {
    const run = createRun(7, { gold: 2, loadout: 2, haggle: 5 })
    expect(run.gold).toBe(60)
    const mods = Object.keys(run.upgrades).filter((id) => UPGRADES[id as keyof typeof UPGRADES].kind === 'gun')
    expect(mods).toHaveLength(2)
    run.chestsBought = 3
    expect(priceFor(run)).toBe(Math.round(Math.round(20 + 32 + 12) * 0.8))
    expect(createRun(7, { loadout: 2 }).upgrades).toEqual(run.upgrades)
  })

  it('new perks change stats', () => {
    const s = statsFor({}, { crit: 4, rate: 2, armor: 2, regen: 4, dash: 2, speed: 3 })
    expect(s.crit).toBeCloseTo(0.05 + 0.06)
    expect(s.fireRate).toBeCloseTo(5 * 1.06)
    expect(s.armor).toBeCloseTo(0.975 ** 2)
    expect(s.regen).toBeCloseTo(1)
    expect(s.dashCd).toBeCloseTo(0.94 ** 2)
    expect(s.speed).toBeCloseTo(1.09)
  })

  describe('loadMeta with a browser', () => {
    const load = (raw: unknown) => {
      vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(raw) } })
      const m = loadMeta()
      vi.unstubAllGlobals()
      return m
    }
    it('loads an old save without the new fields', () => {
      expect(load({ shards: 7, perks: { hp: 2 } })).toEqual({ ...emptyMeta(), shards: 7, perks: { hp: 2 } })
    })
    it('keeps old perk levels, defaults new ones to 0, clamps and drops garbage', () => {
      const m = load({ shards: 12.7, perks: { hp: 99, revive: 1, crit: 'x', luck: -2, nope: 3, gold: 1.5, haggle: 2 } })
      expect(m.shards).toBe(12)
      expect(m.perks).toEqual({ hp: 8, revive: 1, haggle: 2 })
    })
    it('survives a garbage save', () => {
      expect(load('garbage')).toEqual(emptyMeta())
      expect(load({ shards: -5, perks: [1, 2] })).toEqual(emptyMeta())
    })
    it('drops unknown ids and bad numbers, keeps root unlocked', () => {
      const m = load({ character: 'ghost', unlocked: ['hacker', 'ghost'], done: ['a', 3], life: { runs: 4, kills: -1, wins: 'x' } })
      expect(m.character).toBe('root')
      expect(m.unlocked).toEqual(['root', 'hacker'])
      expect(m.done).toEqual(['a'])
      expect(m.life).toEqual({ ...emptyMeta().life, runs: 4 })
    })
    it('refuses a selected character that is not unlocked', () => {
      expect(load({ character: 'intern', unlocked: [] }).character).toBe('root')
    })
  })
})
