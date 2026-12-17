import { describe, expect, it } from 'vitest'
import { seededRandom } from '../random'
import { GAMES } from './index'
import { BUTTONS, FIELD, type Button, type GameDef, type Input } from './game'

/**
 * What every game must live up to. Picks up each file in this folder by itself, listed on the menu or not,
 * so a new game can be checked with: npx vitest run src/components/terminal/games/games.test.ts -t "<id>:"
 */
const modules = import.meta.glob<Record<string, unknown>>('./*.ts', { eager: true })
const sources = import.meta.glob<string>('./*.ts', { eager: true, query: '?raw', import: 'default' })

const isGame = (value: unknown): value is GameDef => typeof value === 'object' && value !== null && 'create' in value && 'icon' in value
const FOUND = Object.entries(modules).flatMap(([path, exports]) => Object.values(exports).filter(isGame).map((def) => ({ path, def })))

const NO_NUMBERS = new Set(['fillText', 'strokeText'])

/** A context that remembers what was painted and refuses nonsense */
function recorder() {
  const log: string[] = []
  let depth = 0
  const state: Record<string, unknown> = {}
  const ctx = new Proxy(state, {
    get: (target, name: string) => {
      if (name === 'measureText') return (s: string) => ({ width: s.length * 8 })
      if (name.startsWith('create')) return () => ({ addColorStop: () => {} })
      if (name in target) return target[name]
      return (...args: unknown[]) => {
        args.forEach((a) => {
          if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${name}(${args.join(', ')}) is not a place on the screen`)
        })
        if (NO_NUMBERS.has(name) && /undefined|NaN|null/.test(String(args[0]))) throw new Error(`wrote "${args[0]}"`)
        if (name === 'save') depth += 1
        if (name === 'restore') depth -= 1
        log.push(`${name}(${args.map((a) => (typeof a === 'number' ? a.toFixed(2) : String(a))).join()})${String(target.fillStyle ?? '')}`)
      }
    },
    set: (target, name: string, value) => {
      target[name] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, log, depth: () => depth }
}

const IDLE: Input = { held: new Set(), pressed: new Set(), pointer: null }

/** Someone mashing buttons, or waving the mouse about */
function masher(seed: number, withPointer: boolean) {
  const random = seededRandom(seed)
  const held = new Set<Button>()
  let pointer: Input['pointer'] = null
  return (): Input => {
    const pressed = new Set<Button>()
    if (random() < 0.12) {
      const button = BUTTONS[Math.floor(random() * BUTTONS.length)]
      if (!held.delete(button)) {
        held.add(button)
        pressed.add(button)
      }
    }
    if (withPointer && random() < 0.2) pointer = { x: (random() * 1.4 - 0.2) * FIELD.w, y: (random() * 1.4 - 0.2) * FIELD.h, down: random() < 0.5 }
    return { held: new Set(held), pressed, pointer }
  }
}

/** Plays `seconds`, painting now and then; returns the last picture and how it stands */
function play(def: GameDef, seed: number, seconds: number, next: () => Input) {
  const game = def.create({ random: seededRandom(seed), sfx: () => {} })
  let picture: string[] = []
  const draw = () => {
    const { ctx, log, depth } = recorder()
    game.draw(ctx)
    expect(depth(), 'save() and restore() must pair up').toBe(0)
    picture = log
  }
  draw()
  for (let i = 0; i < seconds * 60 && !game.over; i++) {
    game.step(next())
    if (i % 20 === 0) draw()
    if (!Number.isInteger(game.score) || game.score < 0) throw new Error(`score is ${game.score}`)
  }
  draw()
  return { picture: picture.join('\n'), score: game.score, over: game.over }
}

describe.each(FOUND.map((game) => [game.def.id, game] as const))('%s:', (_id, { path, def }) => {
  it('fits the menu', () => {
    expect(path).toBe(`./${def.id}.ts`)
    expect(def.id).toMatch(/^[a-z0-9]{2,11}$/)
    expect(def.title.length).toBeLessThanOrEqual(12)
    expect(def.hint.length).toBeLessThanOrEqual(60)
    const { ctx, log, depth } = recorder()
    def.icon(ctx)
    expect(log.length).toBeGreaterThan(1)
    expect(depth()).toBe(0)
  })

  it('survives three minutes of button mashing and mouse waving', () => {
    ;[1, 2, 3, 4].forEach((seed) => play(def, seed, 180, masher(seed, seed % 2 === 0)))
  }, 20000)

  it('plays the same game from the same seed, and draws without changing it', () => {
    const once = () => play(def, 7, 40, masher(9, false))
    expect(once()).toEqual(once())
    const game = def.create({ random: seededRandom(1), sfx: () => {} })
    for (let i = 0; i < 90 && !game.over; i++) game.step(IDLE)
    const [a, b] = [recorder(), recorder()]
    game.draw(a.ctx)
    game.draw(b.ctx)
    expect(b.log).toEqual(a.log)
  })

  it('answers the buttons', () => {
    const still = play(def, 5, 4, () => IDLE).picture
    const alive = [1, 2, 3].some((seed) => play(def, 5, 4, masher(seed, false)).picture !== still)
    expect(alive).toBe(true)
  })

  it('leaves the clock, the page and real randomness alone', () => {
    expect(sources[path]).not.toMatch(/Math\.random|Date\.now|performance\.|setTimeout|setInterval|requestAnimationFrame|\bwindow\b|\bdocument\b|localStorage/)
  })
})

describe('the menu', () => {
  it('lists every game in the folder once', () => {
    expect([...GAMES].map((g) => g.id).sort()).toEqual(FOUND.map(({ def }) => def.id).sort())
  })
})
