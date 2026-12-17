import type { RoomFx } from '../../../utils/roomFx'
import { INK, clear, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type Input } from './game'
import { PongMatch } from './pong'

const COLUMNS = 4
const CELL = { w: 76, h: 62, left: 8, top: 34 } as const
const ROWS_SHOWN = 3
/** Longest stretch made up for after a stall, in steps */
const MAX_STEPS = 6
/** The end of a game holds this long, so a button still held does not skip the score */
const HOLD = 0.6

export type ConsoleEvents = {
  sfx: (name: RoomFx) => void
  random: () => number
  /** A game was picked, or null for the menu */
  onGame: (def: GameDef | null) => void
  /** Returns the best score so far, this one included */
  onOver: (def: GameDef, score: number, result: 'won' | 'lost') => number
}

type Play = { def: GameDef; game: Game; since: number; best: number }

const NOTHING: Input = { held: new Set(), pressed: new Set(), pointer: null }

/** The machine under the television: shows a menu, runs the chosen game, and plays Pong with itself when nobody is there */
export class GameConsole {
  private mode: 'attract' | 'menu' | 'play' = 'attract'
  private demo: PongMatch
  private playing: Play | null = null
  private cursor = 0
  private spare = 0

  constructor(private games: GameDef[], private events: ConsoleEvents) {
    this.demo = new PongMatch(events.random)
  }

  /** The visitor has left */
  attract() {
    this.mode = 'attract'
    this.playing = null
  }

  menu() {
    this.mode = 'menu'
    this.playing = null
    this.events.onGame(null)
  }

  start(def: GameDef) {
    this.mode = 'play'
    this.cursor = Math.max(0, this.games.indexOf(def))
    this.playing = { def, game: def.create({ random: this.events.random, sfx: this.events.sfx }), since: 0, best: 0 }
    this.events.onGame(def)
  }

  /** Runs as many steps as `delta` seconds hold */
  advance(delta: number, input: Input) {
    this.spare = Math.min(this.spare + delta, TICK * MAX_STEPS)
    // A press counts once, however many steps this frame makes up
    let now = input
    while (this.spare >= TICK) {
      this.spare -= TICK
      this.step(now)
      now = { ...now, pressed: NOTHING.pressed }
    }
    return now !== input
  }

  private step(input: Input) {
    if (this.mode === 'attract') this.demo.step(TICK)
    else if (this.mode === 'menu') this.browse(input)
    else if (this.playing) this.play(this.playing, input)
  }

  private play(play: Play, input: Input) {
    if (!play.game.over) {
      play.game.step(input)
      const result = play.game.over as Game['over']
      if (result) play.best = this.events.onOver(play.def, play.game.score, result)
      return
    }
    play.since += TICK
    if (play.since > HOLD && input.pressed.has('a')) this.start(play.def)
  }

  private browse({ pressed, pointer }: Input) {
    const before = this.cursor
    const last = this.games.length - 1
    const move = Number(pressed.has('right')) - Number(pressed.has('left')) + COLUMNS * (Number(pressed.has('down')) - Number(pressed.has('up')))
    const to = this.cursor + move
    if (move && to >= 0) this.cursor = Math.min(to, last)
    const under = pointer ? this.cellAt(pointer.x, pointer.y) : null
    if (under !== null) this.cursor = under
    if (this.cursor !== before) this.events.sfx('blip')
    // A click beside the games picks none
    if (pressed.has('a') && !(pointer && under === null)) this.start(this.games[this.cursor])
  }

  private get firstRow() {
    return Math.max(0, Math.floor(this.cursor / COLUMNS) - ROWS_SHOWN + 1)
  }

  private cellAt(x: number, y: number): number | null {
    const col = Math.floor((x - CELL.left) / CELL.w)
    const row = Math.floor((y - CELL.top) / CELL.h)
    const index = (row + this.firstRow) * COLUMNS + col
    return col >= 0 && col < COLUMNS && row >= 0 && row < ROWS_SHOWN && index < this.games.length ? index : null
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save()
    if (this.mode === 'attract') {
      ctx.scale(2, 2)
      this.demo.draw(ctx)
    } else if (this.mode === 'menu') this.drawMenu(ctx)
    else if (this.playing) this.drawPlay(ctx, this.playing)
    ctx.restore()
  }

  private drawPlay(ctx: CanvasRenderingContext2D, { def, game, since, best }: Play) {
    ctx.save()
    game.draw(ctx)
    ctx.restore()
    if (!game.over) return
    rect(ctx, 50, 74, 220, 92, INK.slate)
    rect(ctx, 52, 76, 216, 88, INK.black)
    text(ctx, game.over === 'won' ? 'YOU WIN' : 'GAME OVER', FIELD.w / 2, 94, game.over === 'won' ? INK.green : INK.red, 20)
    text(ctx, `${def.title}  ${game.score}   best ${best}`, FIELD.w / 2, 120, INK.white, 11)
    if (since > HOLD) text(ctx, 'press to play again', FIELD.w / 2, 146, INK.grey, 11)
  }

  private drawMenu(ctx: CanvasRenderingContext2D) {
    clear(ctx)
    text(ctx, 'PICK A GAME', FIELD.w / 2, 17, INK.green, 15)
    const first = this.firstRow * COLUMNS
    this.games.slice(first, first + ROWS_SHOWN * COLUMNS).forEach((def, i) => {
      const x = CELL.left + (i % COLUMNS) * CELL.w
      const y = CELL.top + Math.floor(i / COLUMNS) * CELL.h
      const chosen = first + i === this.cursor
      rect(ctx, x + 2, y + 2, CELL.w - 4, CELL.h - 4, chosen ? INK.green : INK.slate)
      rect(ctx, x + 4, y + 4, CELL.w - 8, CELL.h - 8, INK.black)
      ctx.save()
      ctx.beginPath()
      ctx.rect(x + 14, y + 6, 48, 36)
      ctx.clip()
      ctx.translate(x + 14, y + 6)
      def.icon(ctx)
      ctx.restore()
      text(ctx, def.title, x + CELL.w / 2, y + 50, chosen ? INK.white : INK.grey, 9)
    })
    const rows = Math.ceil(this.games.length / COLUMNS)
    if (rows > ROWS_SHOWN) text(ctx, `${Math.floor(this.cursor / COLUMNS) + 1}/${rows}`, FIELD.w - 8, 17, INK.grey, 10, 'right')
  }
}
