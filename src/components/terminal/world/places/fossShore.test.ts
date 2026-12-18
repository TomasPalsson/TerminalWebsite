import { describe, expect, it, vi } from 'vitest'
import { atFoss } from './fossLayout'
import { toWorld } from './lighthouseLayout'
import { rimParts } from './lighthouseShore'

/** Where every rock the lighthouse lays round its headland lies, in the headland's own metres */
const laid: number[][] = []
vi.mock('./lighthouseGeometry', async (real) => ({
  ...(await real<typeof import('./lighthouseGeometry')>()),
  stones: (_: unknown, lumps: { at: number[] }[]) => lumps.map(({ at }) => laid.push(at) && { rock: true }),
}))

describe('the waterfall and the lighthouse shore', () => {
  it('has none of the headland rocks in the hollow, where one would hide the pool from the sea, and keeps the rest', () => {
    const parts = rimParts([])
    expect(laid.length).toBeGreaterThan(20)
    const kept = laid.filter(([x, , z]) => !atFoss(...toWorld(x, z)))
    expect(kept.length).toBeLessThan(laid.length)
    expect(parts.filter((part) => 'rock' in part).length).toBe(kept.length)
  })
})
