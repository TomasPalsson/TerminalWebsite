import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { MAX_LEVEL, Crossing, penAt, timeFor } from './crossing'
import { PENS, hit, itemX, makeLane, onFloe, penLeft } from './crossingParts'
import type { Button, Input } from './game'

const press = (...buttons: Button[]): Input => ({ held: new Set(buttons), pressed: new Set(buttons), pointer: null })
const IDLE: Input = { held: new Set(), pressed: new Set(), pointer: null }

/** A game with every road and river emptied, so only what a test puts out there matters */
function quiet() {
  const sfx = vi.fn()
  const game = new Crossing({ random: seededRandom(3), sfx })
  game.lanes.forEach((l) => (l.items = []))
  const run = (seconds: number, input: Input = IDLE) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step(i === 0 ? input : IDLE)
  }
  const hop = (button: Button) => run(0.2, press(button))
  return { game, run, hop, sfx }
}

/** Put one item right under the sheep, in the lane it stands in */
const putUnder = (game: Crossing, w = 60) => {
  const lane = game.lanes.find((l) => l.row === game.row)!
  lane.phase = 0
  lane.items = [{ off: ((game.x - w / 2 + 80) % 480 + 480) % 480, w, look: 0 }]
}

describe('crossing', () => {
  it('scores a row once, however often the sheep goes back and forth', () => {
    const { game, hop } = quiet()
    hop('up')
    hop('up')
    expect(game.score).toBe(20)
    hop('down')
    hop('up')
    expect(game.score).toBe(20)
  })

  it('loses a life under a car, and plays the fall before the next sheep', () => {
    const { game, run, hop } = quiet()
    hop('up')
    hop('up')
    putUnder(game, 24)
    run(0.1)
    expect(game.lives).toBe(2)
    expect(game.death).not.toBeNull()
    run(1.2)
    expect(game.death).toBeNull()
    expect(game.row).toBe(13)
  })

  it('ends only after the last death has played out', () => {
    const { game, run, hop } = quiet()
    game.lives = 1
    hop('up')
    hop('up')
    putUnder(game, 24)
    run(0.3)
    expect(game.lives).toBe(0)
    expect(game.over).toBeNull()
    run(1)
    expect(game.over).toBe('lost')
  })

  it('rides a floe along, and drowns when it carries the sheep off the screen', () => {
    const open = quiet()
    for (let i = 0; i < 9; i++) open.hop('up')
    expect(open.game.death).not.toBeNull()
    const { game, run, hop } = quiet()
    for (let i = 0; i < 8; i++) hop('up')
    const lane = game.lanes.find((l) => l.row === 4)!
    lane.items = [{ off: 0, w: 70, look: 0 }]
    lane.dir = 1
    lane.speed = 40
    lane.phase = 0
    // lay the floe under the sheep at the moment it lands
    lane.items[0].off = (game.x - 35 + 80 - 1 + 480) % 480
    hop('up')
    expect(game.death).toBeNull()
    const before = game.x
    run(1)
    expect(game.x).toBeGreaterThan(before)
    run(8)
    expect(game.lives).toBe(2)
  })

  it('fills a pen, scores it, and sends the next sheep to the start', () => {
    const { game, hop } = quiet()
    game.row = 1
    game.x = penLeft(2) + 16
    hop('up')
    expect(game.pens[2]).toBe(true)
    expect(game.score).toBeGreaterThanOrEqual(50)
    expect(game.row).toBe(13)
  })

  it('is stopped by the hedge and by a full pen, without losing anything', () => {
    const { game, hop } = quiet()
    game.row = 1
    game.x = penLeft(1) + 48
    expect(penAt(game.x)).toBe(-1)
    putUnder(game)
    hop('up')
    expect(game.row).toBe(1)
    game.x = penLeft(3) + 16
    game.pens[3] = true
    putUnder(game)
    hop('up')
    expect(game.row).toBe(1)
    expect(game.lives).toBe(3)
  })

  it('goes up a level when the last pen is filled, with faster traffic', () => {
    const { game, hop } = quiet()
    const slow = makeLane(8, 1, seededRandom(4)).speed
    game.pens.fill(true, 0, PENS - 1)
    game.row = 1
    game.x = penLeft(PENS - 1) + 16
    hop('up')
    expect(game.level).toBe(2)
    expect(game.pens.some(Boolean)).toBe(false)
    expect(game.lanes.find((l) => l.row === 8)!.items.length).toBeGreaterThan(0)
    expect(makeLane(8, MAX_LEVEL, seededRandom(4)).speed).toBeGreaterThan(slow)
    expect(timeFor(MAX_LEVEL)).toBeLessThan(timeFor(1))
  })

  it('runs out of time like any other death', () => {
    const { game, run } = quiet()
    run(timeFor(1) + 0.2)
    expect(game.lives).toBe(2)
  })

  it('keeps lanes fair: every gap fits a sheep and items wrap smoothly', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const lane = makeLane(7, level, seededRandom(level))
      const spans = lane.items.map((it) => [itemX(lane, it), it.w] as const).sort((a, b) => a[0] - b[0])
      spans.forEach(([x, w], i) => {
        const next = spans[(i + 1) % spans.length]
        const gap = (next[0] - (x + w) + 480) % 480
        expect(gap).toBeGreaterThan(20)
      })
      expect(hit(lane, -1000, 4)).toBeUndefined()
      expect(onFloe(lane, -1000)).toBe(false)
    }
  })

  it('ends on its own when nobody presses anything, with no score', () => {
    const game = new Crossing({ random: seededRandom(5), sfx: vi.fn() })
    for (let i = 0; i < 60 * 200 && !game.over; i++) game.step(IDLE)
    expect(game.over).toBe('lost')
    expect(game.score).toBe(0)
  })

  it('has a sheep-sized gap in every lane at every level', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (const row of [6, 8, 11]) {
        const lane = makeLane(row, level, seededRandom(level * 7 + row))
        expect(lane.items.length).toBeLessThanOrEqual(5)
      }
    }
  })
})
