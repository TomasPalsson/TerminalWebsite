/** The rules of Crates with no drawing in them: levels, the board and its undo */

/** # wall, $ crate, . mark, @ you. Easiest first; the tests prove each one can be solved. */
export const LEVELS: readonly (readonly string[])[] = [
  ['#######', '#     #', '# @$ .#', '#     #', '#######'],
  ['#######', '#     #', '# $ . #', '#   @ #', '#######'],
  ['########', '#      #', '# @ $  #', '#   #  #', '#  .#  #', '########'],
  ['#######', '#.    #', '#  $  #', '# $@  #', '#    .#', '#######'],
  ['########', '#  .   #', '# $  # #', '#  @$  #', '# .    #', '########'],
  ['########', '#. #   #', '# $@$  #', '#  #  .#', '# $    #', '#.    ##', '########'],
  ['#######', '#  #  #', '# $ $ #', '# .#. #', '#  @  #', '#######'],
  ['########', '#   .  #', '# $#   #', '# @ $$ #', '#  ..  #', '########'],
  ['#########', '#   #   #', '# $ # . #', '#  @$ . #', '#   $   #', '#.      #', '#########'],
  ['#######', '#. #  #', '# $$  #', '#  @$ #', '# #   #', '# .  .#', '#######'],
  ['#########', '#  #    #', '# $$ . . #', '#  @#   #', '# $ #.  #', '#       #', '#########'],
]

/** left, right, up, down: the order the buttons are checked in */
export const DX = [-1, 1, 0, 0] as const
export const DY = [0, 0, -1, 1] as const

export type Level = { w: number; h: number; walls: boolean[]; marks: boolean[]; crates: number[]; player: number }

export function parse(rows: readonly string[]): Level {
  const w = Math.max(...rows.map((r) => r.length))
  const level: Level = { w, h: rows.length, walls: [], marks: [], crates: [], player: 0 }
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const c = row[x] ?? '#'
      level.walls.push(c === '#')
      level.marks.push(c === '.' || c === '*' || c === '+')
      if (c === '$' || c === '*') level.crates.push(y * w + x)
      if (c === '@' || c === '+') level.player = y * w + x
    }
  })
  return level
}

export type Step = 'blocked' | 'walk' | 'push'

export class Board {
  readonly level: Level
  crates: number[]
  player: number
  /** One entry per step taken: direction * 2, plus 1 when it pushed a crate */
  history: number[] = []

  constructor(level: Level) {
    this.level = level
    this.crates = [...level.crates]
    this.player = level.player
  }

  get cx() {
    return this.player % this.level.w
  }

  crateAt(cell: number) {
    return this.crates.indexOf(cell)
  }

  private free(x: number, y: number) {
    const { w, h, walls } = this.level
    return x >= 0 && y >= 0 && x < w && y < h && !walls[y * w + x]
  }

  /** Walks one cell, pushing a crate if there is one and room behind it */
  go(dir: number): Step {
    const { w } = this.level
    const [x, y] = [this.cx + DX[dir], Math.floor(this.player / w) + DY[dir]]
    if (!this.free(x, y)) return 'blocked'
    const target = y * w + x
    const crate = this.crateAt(target)
    if (crate >= 0) {
      const [bx, by] = [x + DX[dir], y + DY[dir]]
      // A crate cannot go through a wall or another crate
      if (!this.free(bx, by) || this.crateAt(by * w + bx) >= 0) return 'blocked'
      this.crates[crate] = by * w + bx
    }
    this.player = target
    this.history.push(dir * 2 + (crate >= 0 ? 1 : 0))
    return crate >= 0 ? 'push' : 'walk'
  }

  /** Takes back the last step; returns it, or null at the start */
  undo(): { dir: number; pushed: boolean } | null {
    const last = this.history.pop()
    if (last === undefined) return null
    const [dir, pushed] = [last >> 1, (last & 1) === 1]
    const delta = DX[dir] + DY[dir] * this.level.w
    if (pushed) this.crates[this.crateAt(this.player + delta)] = this.player
    this.player -= delta
    return { dir, pushed }
  }

  onMark(crate: number) {
    return this.level.marks[this.crates[crate]]
  }

  solved() {
    return this.crates.every((c) => this.level.marks[c])
  }
}
