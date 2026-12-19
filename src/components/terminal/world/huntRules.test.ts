import { describe, expect, it } from 'vitest'
import { GLINT_EVERY, GLINT_LONG, NEAR, NEEDLE_AFTER, bestLine, caughtLine, duration, endingLines, geyserSign, glowAt, greeting, huntLine, iceSign, missSign, needleOut, noteOf, ordinal, pingEvery, pingPitch, warmth, warmthWord } from './huntRules'

describe('hot and cold', () => {
  it('is cold out of range and grows steadily warmer to hot on the spot', () => {
    expect(warmth(NEAR)).toBe(0)
    expect(warmth(200)).toBe(0)
    expect(warmth(2)).toBe(1)
    const steps = [NEAR - 1, NEAR * 0.75, NEAR * 0.5, NEAR * 0.25, 5, 2].map(warmth)
    steps.slice(1).forEach((w, i) => expect(w).toBeGreaterThan(steps[i]))
  })

  it('has a word for every warmth, and runs from cool to hot as a light comes near', () => {
    expect(warmthWord(warmth(100))).toBe('cold')
    expect(warmthWord(warmth(NEAR - 3))).toBe('cool')
    expect(warmthWord(warmth(3))).toBe('hot')
    // In plain sight of a light (the nearest reveal is 12 m) it is hot; half way to the edge of the range, warm
    expect(warmthWord(warmth(6))).toBe('hot')
    expect(warmthWord(warmth(10))).toBe('warmer')
    expect(warmthWord(warmth(14))).toBe('warm')
    expect(new Set([NEAR - 3, NEAR * 0.6, NEAR * 0.35, 5, 2].map((m) => warmthWord(warmth(m)))).size).toBeGreaterThanOrEqual(4)
  })

  it('pings quicker the nearer, and not at all when cold', () => {
    expect(pingEvery(0)).toBe(Infinity)
    expect(pingEvery(0.1)).toBeGreaterThan(pingEvery(0.9))
    expect(pingEvery(1)).toBeGreaterThan(0.2)
  })

  it('pings an octave higher right on a light than at the edge of the range', () => {
    expect(pingPitch(1) / pingPitch(0)).toBeCloseTo(2)
    expect(pingPitch(0.6)).toBeGreaterThan(pingPitch(0.3))
    expect(pingPitch(5)).toBe(pingPitch(1))
  })
})

describe('hiding', () => {
  /** Brightest it shows over a whole cycle of glints */
  const most = (metres: number, reveal: number) => Math.max(...Array.from({ length: 200 }, (_, i) => glowAt(metres, reveal, (i / 200) * GLINT_EVERY)))
  /** Darkest it is over a cycle: what it shows between glints */
  const least = (metres: number, reveal: number) => Math.min(...Array.from({ length: 200 }, (_, i) => glowAt(metres, reveal, (i / 200) * GLINT_EVERY)))

  it('shows whole near by, fades out towards the edge of its reach, and is dark far off', () => {
    expect(least(3, 14)).toBe(1)
    expect(least(12, 14)).toBeLessThan(0.2)
    expect(least(10, 14)).toBeGreaterThan(least(12, 14))
    expect(most(60, 14)).toBe(0)
  })

  it('gives itself away by a faint glint now and then from a little further than it shows', () => {
    expect(least(20, 14)).toBe(0)
    expect(most(20, 14)).toBeGreaterThan(0.1)
    expect(most(20, 14)).toBeLessThan(0.5)
  })

  it('glints softly, and only to somebody looking roughly its way', () => {
    const seen = (facing: number) => Math.max(...Array.from({ length: 200 }, (_, i) => glowAt(20, 14, (i / 200) * GLINT_EVERY, 0, facing)))
    expect(seen(1)).toBeGreaterThan(0.1)
    expect(seen(0.8)).toBeGreaterThan(0)
    expect(seen(0.3)).toBe(0)
    expect(seen(-1)).toBe(0)
    // A swell, not a flash: a tenth of the way in it is still faint
    expect(glowAt(20, 14, GLINT_LONG * 0.1)).toBeLessThan(seen(1) * 0.2)
  })

  it('stands up for the bell from anywhere', () => {
    expect(glowAt(200, 14, 0.5 * GLINT_EVERY, 1)).toBe(1)
  })

  it('brings the needle only after a while without a find', () => {
    expect(needleOut(0)).toBe(false)
    expect(needleOut(NEEDLE_AFTER - 1)).toBe(false)
    expect(needleOut(NEEDLE_AFTER)).toBe(true)
  })

  it('says what the geyser is doing to somebody waiting, and how the ice is cracking', () => {
    expect(geyserSign(90)).toMatch(/wait by it/)
    expect(geyserSign(30)).toMatch(/breathes/)
    expect(geyserSign(10)).toMatch(/rising/)
    expect(geyserSign(2)).toMatch(/here it comes/)
    // Phones have a jump button too, so the ice asks everybody the same
    expect(iceSign(0, 3)).toMatch(/jump on it, or throw snowballs/)
    expect(iceSign(1, 3)).toMatch(/cracks/)
    expect(iceSign(2, 3)).toMatch(/once more/)
    expect(iceSign(1, 3, 'jump')).toMatch(/closer to the glow. land/)
    expect(iceSign(0, 3, 'throw')).toMatch(/closer to the glow. throw/)
    expect(iceSign(3, 3, 'jump')).not.toMatch(/closer/)
  })

  it('answers a narrow miss in the words of how it was made', () => {
    expect(missSign('jump')).toMatch(/land right over it/)
    expect(missSign('throw')).toMatch(/throw right onto it/)
    expect(missSign('throw', true)).toMatch(/closer to the glow.*branches/)
  })
})

describe('the catch', () => {
  it('rings a scale that climbs with every light, and stays where an ear likes it', () => {
    const notes = Array.from({ length: 12 }, (_, i) => noteOf(i + 1))
    notes.slice(1).forEach((f, i) => expect(f).toBeGreaterThan(notes[i]))
    expect(notes[0]).toBeCloseTo(392, 0)
    expect(notes[5]).toBeCloseTo(784, 0)
    expect(notes[11]).toBeLessThan(2000)
  })

  it('says how many are home and how many to go', () => {
    expect(caughtLine(3, 12)).toBe('3 of 12 home. the sky grows brighter. 9 to go.')
    expect(caughtLine(12, 12)).toBe('every light is home.')
    // The first says how the rest are found
    expect(caughtLine(1, 12)).toMatch(/warmer/)
    // It fits whichever light was first: no light or place is named
    expect(caughtLine(1, 12)).toBe('1 of 12 home. 11 more hide out there: near one it gets warmer.')
  })
})

describe('what the terminal says', () => {
  it('sets the goal the first time out, briefly, and counts on a return', () => {
    const first = greeting(0, 12)
    expect(first[0]).toMatch(/12 pieces of the northern lights/)
    expect(first.length).toBeLessThanOrEqual(2)
    first.forEach((line) => expect(line.length).toBeLessThan(90))
    expect(greeting(5, 12)).toEqual(['welcome back. 5 of 12 lights are home.'])
    expect(greeting(12, 12)[0]).toMatch(/every light/)
  })

  it('keeps the score light: how long, and how many snowballs', () => {
    expect(endingLines({ seconds: 1100, throws: 1 })).toEqual(['every light is home', 'your first hunt: found in 18 min · 1 snowball thrown', 'your best time now. it is kept when you start over.', 'the sky is yours. keep wandering, or start over and beat the time.'])
    expect(endingLines({ seconds: 40, throws: 7, hunt: 1 })[1]).toBe('your first hunt: found in 40 s · 7 snowballs thrown')
  })

  it('says which hunt it was', () => {
    expect(endingLines({ seconds: 40, throws: 0, hunt: 2 })[1]).toBe('your 2nd hunt: found in 40 s · 0 snowballs thrown')
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th'])
    expect(huntLine(3)).toBe('your 3rd hunt')
  })

  it('weighs a finished hunt against the best before it', () => {
    expect(bestLine(1100, null)).toMatch(/your best time now/)
    expect(bestLine(1100, 900)).toBe('your best is still 15 min.')
    expect(bestLine(600, 900)).toBe('a new best. the last was 15 min.')
    expect(bestLine(890, 900)).toBe('a new best, by a hair.')
    expect(endingLines({ seconds: 600, throws: 0 }, 900)[2]).toMatch(/new best/)
  })

  it('reads a duration aloud', () => {
    expect(duration(0)).toBe('0 s')
    expect(duration(59)).toBe('59 s')
    expect(duration(90)).toBe('2 min')
    expect(duration(3900)).toBe('1 h 05 min')
  })
})
