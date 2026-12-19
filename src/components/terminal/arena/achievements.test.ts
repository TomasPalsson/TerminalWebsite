import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, nearMiss, recordRun } from './achievements'
import { emptyMeta } from './meta'
import { createRun } from './sim'

const run = (over: Partial<ReturnType<typeof createRun>> = {}) => Object.assign(createRun(1), { over: 'lost' as const }, over)

describe('recordRun', () => {
  it('adds the run to the lifetime totals', () => {
    const { meta } = recordRun(emptyMeta(), run({ kills: 30, t: 50, upgrades: { ddos: 1, ping: 8 } }), 12)
    expect(meta.life).toEqual({ runs: 1, kills: 30, wins: 0, bestT: 50, bestStreak: 12, evolutions: 1 })
  })

  it('unlocks a character once and pays shards once', () => {
    const first = recordRun(emptyMeta(), run({ t: 130, kills: 5, upgrades: { bluescreen: 1 } }), 0)
    expect(first.newly.map((a) => a.id).sort()).toEqual(['evolve', 'uptime'])
    expect(first.meta.unlocked).toEqual(['root', 'sysadmin'])
    expect(first.meta.shards).toBe(40)
    const again = recordRun(first.meta, run({ t: 140 }), 0)
    expect(again.newly).toEqual([])
    expect(again.meta.shards).toBe(40)
    expect(again.meta.unlocked).toEqual(['root', 'sysadmin'])
  })

  it('every character has an achievement that unlocks it', () => {
    for (const c of ['sysadmin', 'hacker', 'intern']) expect(ACHIEVEMENTS.some((a) => a.unlock === c)).toBe(true)
  })

  it('a win counts and does not mutate the input', () => {
    const m = emptyMeta()
    const { meta } = recordRun(m, run({ over: 'won' }), 0)
    expect(meta.life.wins).toBe(1)
    expect(m.life.runs).toBe(0)
    expect(meta.done).toContain('panic')
  })
})

describe('nearMiss', () => {
  it('names the boss when you fall short of it', () => {
    expect(nearMiss(run({ t: 240 }), emptyMeta())).toBe('KERNEL PANIC was 1:00 away')
  })

  it('otherwise the closest unfinished achievement past halfway', () => {
    const meta = { ...emptyMeta(), life: { ...emptyMeta().life, kills: 700, bestStreak: 90 } }
    expect(nearMiss(run({ t: 400 }), meta)).toBe('90/100 kill streak')
  })

  it('is silent when nothing is close', () => {
    expect(nearMiss(run({ t: 400 }), emptyMeta())).toBeNull()
  })
})
