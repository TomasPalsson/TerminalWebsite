import { describe, expect, it, vi } from 'vitest'
import { GameConsole } from './console'
import { TICK, type Button, type Game, type GameDef } from './game'

const makeDef = (id: string, over: Game['over'] = null) => {
  const step = vi.fn()
  const def: GameDef = { id, title: id, hint: '', icon: () => {}, create: vi.fn(() => ({ step, draw: () => {}, score: 3, get over() { return step.mock.calls.length ? over : null } })) }
  return { def, step }
}
const press = (...buttons: Button[]) => ({ held: new Set(buttons), pressed: new Set(buttons), pointer: null })
const setup = (...games: ReturnType<typeof makeDef>[]) => {
  const events = { sfx: vi.fn(), random: () => 0.5, onGame: vi.fn(), onOver: vi.fn(() => 9) }
  return { machine: new GameConsole(games.map((g) => g.def), events), events }
}

describe('GameConsole', () => {
  it('picks a game from the menu', () => {
    const [a, b] = [makeDef('a'), makeDef('b')]
    const { machine, events } = setup(a, b)
    machine.menu()
    machine.advance(TICK, press('right'))
    machine.advance(TICK, press('a'))
    expect(events.onGame).toHaveBeenLastCalledWith(b.def)
  })

  it('counts a press once when it has to catch up', () => {
    const a = makeDef('a')
    const { machine } = setup(a)
    machine.start(a.def)
    machine.advance(TICK * 3.5, press('a'))
    expect(a.step.mock.calls.map(([input]) => input.pressed.size)).toEqual([1, 0, 0])
  })

  it('says when no step ran, so a press is kept for the next frame', () => {
    const { machine } = setup(makeDef('a'))
    expect(machine.advance(TICK / 2, press('a'))).toBe(false)
    expect(machine.advance(TICK, press('a'))).toBe(true)
  })

  it('reports the end once and starts afresh on a press, but not at once', () => {
    const a = makeDef('a', 'lost')
    const { machine, events } = setup(a)
    machine.start(a.def)
    machine.advance(TICK, press())
    machine.advance(TICK, press('a'))
    expect(events.onOver).toHaveBeenCalledTimes(1)
    expect(a.def.create).toHaveBeenCalledTimes(1)
    for (let i = 0; i < 60; i++) machine.advance(TICK, press())
    machine.advance(TICK, press('a'))
    expect(a.def.create).toHaveBeenCalledTimes(2)
  })
})
