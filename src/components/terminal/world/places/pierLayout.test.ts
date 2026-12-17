import { describe, expect, it } from 'vitest'
import { SEA_LEVEL, groundAt } from '../terrain'
import { BENCH, BOAT, BOAT_FLOOR, DECKS, HALF, LANTERNS, PX, ROD, SOLIDS, TOP, Z0, Z1 } from './pierLayout'

describe('pier layout', () => {
  it('has its boards about a metre over the sea', () => {
    expect(TOP - SEA_LEVEL).toBeCloseTo(1, 1)
  })

  it('meets the ground where the first board lies, so a walker steps straight on', () => {
    for (const dx of [-HALF, -0.6, 0, 0.6, HALF]) expect(Math.abs(groundAt(PX + dx, Z0) - TOP)).toBeLessThan(0.1)
  })

  it('runs out over deep water to about z -62', () => {
    expect(Z1).toBeCloseTo(-62, 0)
    expect(groundAt(PX, Z1)).toBeLessThan(SEA_LEVEL - 3)
  })

  it('keeps everything standing on the boards, within the walking deck', () => {
    const deck = DECKS[0]
    for (const { x, z } of [...LANTERNS, BENCH, ROD]) {
      expect(Math.abs(x - deck.x)).toBeLessThanOrEqual(deck.w / 2)
      expect(z).toBeLessThan(Z0)
      expect(z).toBeGreaterThan(Z1)
    }
  })

  it('floors the boat and the way to it just under the water, which is wadeable', () => {
    const boarding = DECKS.filter((d) => d.top === BOAT_FLOOR)
    expect(boarding.length).toBe(2)
    expect(BOAT_FLOOR).toBeGreaterThan(SEA_LEVEL - 0.25)
    const reach = (x: number) => boarding.some((d) => Math.abs(x - d.x) < d.w / 2 && Math.abs(BOAT.z - d.z) < d.d / 2)
    // From the pier's edge to the boat's middle there is no gap
    for (let x = PX + HALF + 0.1; x <= BOAT.x; x += 0.1) expect(reach(x)).toBe(true)
  })

  it('has solids on the boards and none off the end', () => {
    for (const s of SOLIDS) expect(s.z).toBeGreaterThan(Z1)
  })
})
