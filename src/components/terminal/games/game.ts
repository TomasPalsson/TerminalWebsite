import type { RoomFx } from '../../../utils/roomFx'

/** The television's picture, in the units every game draws and thinks in; (0, 0) is the top left */
export const FIELD = { w: 320, h: 240 } as const

/** Games advance in fixed steps of this many seconds, whatever the frame rate */
export const TICK = 1 / 60

export const BUTTONS = ['up', 'down', 'left', 'right', 'a'] as const
export type Button = (typeof BUTTONS)[number]

export type Input = {
  /** Buttons down right now. `a` is Space, Enter, or a click. */
  held: ReadonlySet<Button>
  /** Buttons that went down since the last step */
  pressed: ReadonlySet<Button>
  /** Mouse or finger over the picture, in field units; null until it first moves, and again once keys take over */
  pointer: { x: number; y: number; down: boolean } | null
}

/** One play-through. Made fresh for every game, so there is nothing to reset. */
export interface Game {
  /** Advances by TICK seconds. Not called again once `over` is set. */
  step(input: Input): void
  /** Paints the whole picture. Must not change the game. */
  draw(ctx: CanvasRenderingContext2D): void
  readonly score: number
  /** Null while playing */
  readonly over: 'won' | 'lost' | null
}

/** What the console hands a game: no Math.random, no audio of its own */
export type GameEnv = {
  random: () => number
  sfx: (name: RoomFx) => void
}

/** Everything the menu needs to know. One file per game exports one of these; games/index.ts lists them. */
export type GameDef = {
  /** Lower case, one word: what `play <id>` takes */
  id: string
  title: string
  /** Controls in a few words, shown under the television */
  hint: string
  /** Emblem in the menu, drawn into a 48 × 36 box at (0, 0) */
  icon: (ctx: CanvasRenderingContext2D) => void
  create: (env: GameEnv) => Game
}
