import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { Cavern } from './cavern'
import { COL, Cave, MIN_GAP, chainMultiplier, gapAt, touches } from './cavernParts'
import { TICK, type Input } from './game'

const IDLE: Input = { held: new Set(), pressed: new Set(), pointer: null }
const HOLD: Input = { held: new Set(['a']), pressed: new Set(), pointer: null }
const start = (seed = 3) => {
  const sfx = vi.fn()
  return { game: new Cavern({ random: seededRandom(seed), sfx }), sfx }
}
const run = (game: Cavern, seconds: number, input: () => Input) => {
  for (let i = 0; i < seconds * 60 && !game.over; i++) game.step(input())
}
/** A steady hand: thrusts when below the middle of the passage ahead */
const pilot = (game: Cavern) => (): Input => (game.y + game.vy * 0.12 > game.ahead(24) ? HOLD : IDLE)

describe('cavern', () => {
  it('is always passable and narrows with distance', () => {
    ;[1, 2, 3, 4, 5].forEach((seed) => {
      const cave = new Cave(seededRandom(seed))
      cave.ensure(6000)
      let prev = cave.centre(0)
      for (let i = 0; i <= 6000; i++) {
        const s = cave.at(i)
        expect(s.bot - s.top).toBeGreaterThanOrEqual(MIN_GAP * 0.7)
        expect(Math.abs(cave.centre(i) - prev)).toBeLessThan(3)
        prev = cave.centre(i)
      }
    })
    expect(gapAt(2000)).toBeLessThan(gapAt(0))
    expect(gapAt(1e6)).toBe(MIN_GAP)
  })

  it('leaves the first seconds safe: a ship nobody flies hovers', () => {
    const { game } = start()
    run(game, 2.5, () => IDLE)
    expect(game.lives).toBe(3)
    expect(game.over).toBeNull()
  })

  it('scores distance, and a steady pilot keeps going without a scratch', () => {
    const { game } = start()
    run(game, 60, pilot(game))
    expect(game.lives).toBe(3)
    expect(game.score).toBeGreaterThan(150)
  })

  it('counts crystals with a chain bonus', () => {
    expect([0, 2, 3, 6, 9, 30].map(chainMultiplier)).toEqual([1, 1, 2, 3, 4, 4])
    const c = { x: 100, y: 80, taken: false }
    expect(touches(104, 85, c)).toBe(true)
    expect(touches(130, 80, c)).toBe(false)
    expect(touches(100, 80, { ...c, taken: true })).toBe(false)
    const { game } = start()
    run(game, 40, pilot(game))
    // The pilot flies the middle, where the crystals are, so it must have picked some up
    expect(game.score).toBeGreaterThan(Math.floor(game.cave.first * COL / 25) + 10)
  })

  it('loses a life on the wall, with a clink of rock', () => {
    const { game, sfx } = start()
    run(game, 6, () => IDLE)
    expect(game.lives).toBeLessThan(3)
    expect(sfx).toHaveBeenCalledWith('thud')
  })

  it('cannot lose two lives at once: a crash buys a moment of grace', () => {
    const { game } = start()
    while (game.lives === 3) game.step(IDLE)
    const lives = game.lives
    expect(lives).toBe(2)
    run(game, 1.2, () => IDLE)
    expect(game.lives).toBe(lives)
  })

  it('ends the run after the last life, once the wreck has burned', () => {
    const { game } = start()
    let i = 0
    for (; i < 60 * 60 && game.lives > 0; i++) game.step(IDLE)
    expect(game.lives).toBe(0)
    expect(game.over).toBeNull()
    for (let k = 0; k < 0.5 / TICK; k++) game.step(IDLE)
    expect(game.over).toBeNull()
    for (let k = 0; k < 0.6 / TICK; k++) game.step(IDLE)
    expect(game.over).toBe('lost')
  })

  it('breaks the chain when a crystal slips past', () => {
    const { game } = start()
    run(game, 1, () => IDLE)
    const g = game as unknown as { chain: number; dist: number }
    g.chain = 5
    game.cave.crystals.length = 0
    game.cave.crystals.push({ x: g.dist + 20, y: 5, taken: false })
    run(game, 0.8, () => IDLE)
    expect(g.chain).toBe(0)
  })

  it('lets a beginner with a slow reaction last half a minute, and speeds up', () => {
    const { game } = start(5)
    let held = false
    const queue: boolean[] = []
    for (let i = 0; i < 40 * 60 && !game.over; i++) {
      if (i % 6 === 0) queue.push(game.y + game.vy * 0.2 > game.ahead(30))
      if (queue.length > 2) held = queue.shift() as boolean
      game.step(held ? HOLD : IDLE)
    }
    expect(game.score).toBeGreaterThan(300)
  })
})
