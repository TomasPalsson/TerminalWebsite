import { describe, expect, it } from 'vitest'
import { STACK, STACK_AT, STACK_SIZE, backParts, sodStack, spareBoards } from './churchBack'
import { clearOf } from './churchBuild'
import { NAVE, landAt } from './churchLayout'

describe('what leans on the back gable of the church', () => {
  it('stacks the sods against the gable, on the ground, lower than the window sill', () => {
    const sods = sodStack()
    expect(sods.length).toBeGreaterThan(20)
    for (const sod of sods) {
      const [x, y, z] = sod.at ?? [0, 0, 0]
      expect(z).toBeLessThan(-NAVE.l / 2)
      expect(z).toBeGreaterThan(STACK_AT.z - STACK_SIZE.d)
      expect(Math.abs(x - STACK.x)).toBeLessThan(STACK_SIZE.w / 2 + 0.15)
      expect(y).toBeGreaterThan(landAt(x, z) - 0.25)
      expect(y).toBeLessThan(landAt(x, z) + STACK_SIZE.h + 0.2)
    }
  })

  it('lays every course across the joints of the one below', () => {
    const sods = sodStack()
    const [first, second] = [0, 1].map((course) => sods[course * STACK.across * STACK.deep].at?.[0] ?? 0)
    expect(Math.abs(first - second)).toBeGreaterThan(0.05)
  })

  it('stands three boards against the gable, leaning in, clear of the stack', () => {
    const boards = spareBoards()
    expect(boards).toHaveLength(3)
    for (const board of boards) {
      expect(board.turn?.[0]).toBeGreaterThan(0.1)
      expect(board.turn?.[0]).toBeLessThan(0.3)
      expect((board.at?.[0] ?? 0) - STACK.x).toBeGreaterThan(STACK_SIZE.w / 2)
    }
    expect(backParts()).toHaveLength(sodStack().length + 3)
  })
})

describe('a batten on a gable with an opening in it', () => {
  const window = { half: 0.3, from: 1, to: 1.8 }

  it('runs whole where nothing is in its way', () => {
    expect(clearOf(0.8, 3, [window])).toEqual([[-0.3, 3]])
  })

  it('stops under the frame and starts again over it', () => {
    expect(clearOf(0.1, 3, [window])).toEqual([[-0.3, 1], [1.8, 3]])
  })

  it('leaves out a stub too short to see', () => {
    expect(clearOf(0, 1.82, [window])).toEqual([[-0.3, 1]])
  })
})
