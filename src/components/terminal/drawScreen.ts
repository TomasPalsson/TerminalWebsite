import type { LiveLine } from './liveLine'
import { SCREEN, SCREEN_BG_OFF, inkFor, screenBackground, shade, wrapRows, type LineKind } from './screenTexture'

/** A run of text in one ink, somewhere on a row */
type Run = { row: number; col: number; text: string; ink: string }

/** The screen as rows of characters, before any of it is painted */
export type Layout = { runs: Run[]; rows: number; cursor: { row: number; col: number } }

const PROMPT_WIDTH = 2

/** Breaks a run at the right edge, exactly at the last column so the cursor's place can be counted */
function flow(text: string, at: number, cols: number, firstRow: number, ink: string): Run[] {
  const runs: Run[] = []
  let done = 0
  while (done < text.length) {
    const col = (at + done) % cols
    const piece = text.slice(done, done + cols - col)
    runs.push({ row: firstRow + Math.floor((at + done) / cols), col, text: piece, ink })
    done += piece.length
  }
  return runs
}

/** The line being typed: prompt, command, arguments and what it expects next */
function layoutLive(live: LiveLine, cols: number, row: number, color: string): Layout {
  const label = live.search === null ? '$ ' : `search: `
  const command = live.text.match(/^\s*\S*/)?.[0] ?? ''
  const at = live.search === null ? PROMPT_WIDTH : label.length
  const rest = live.search === null ? live.ghost : live.search && `  → ${live.search}`
  const end = at + live.text.length
  const runs = [
    ...flow(label, 0, cols, row, shade(color, 0.7)),
    ...flow(command, at, cols, row, live.valid ? shade(color, 1.6) : inkFor('error', color)),
    ...flow(live.text.slice(command.length), at + command.length, cols, row, shade(color, 1.35)),
    ...flow(rest, end, cols, row, shade(color, 0.42)),
  ]
  const caret = at + live.cursor
  let rows = Math.floor(Math.max(caret, end + rest.length - 1) / cols) + 1
  if (live.hints.length) {
    const hints = wrapRows([live.hints.join('  ')], cols)
    hints.forEach(({ text }, i) => runs.push({ row: row + rows + i, col: 0, text, ink: shade(color, 0.62) }))
    rows += hints.length
  }
  return { runs, rows, cursor: { row: row + Math.floor(caret / cols), col: caret % cols } }
}

/** Finished lines, then the live one */
export function layoutScreen(lines: string[], live: LiveLine, cols: number, color: string): Layout {
  const past = wrapRows(lines, cols)
  const ink = (kind: LineKind) => inkFor(kind, color)
  const runs = past.flatMap(({ text, kind }, row): Run[] =>
    kind === 'prompt' && text.startsWith('$')
      ? [{ row, col: 0, text: '$', ink: shade(color, 0.7) }, { row, col: 1, text: text.slice(1), ink: ink(kind) }]
      : [{ row, col: 0, text, ink: ink(kind) }]
  )
  const typed = layoutLive(live, cols, past.length, color)
  return { runs: [...runs, ...typed.runs], rows: past.length + typed.rows, cursor: typed.cursor }
}

const VISIBLE_ROWS = Math.floor((SCREEN.height - SCREEN.margin * 2) / SCREEN.lineHeight)

/** How many rows there are to scroll back through */
export const hiddenRows = (layout: Layout) => Math.max(0, layout.rows - VISIBLE_ROWS)

export type DrawScreenOptions = {
  ctx: CanvasRenderingContext2D
  /** Finished lines; the one being typed is `live` */
  lines: string[]
  live: LiveLine
  color: string
  cursorVisible: boolean
  power: boolean
  /** Rows scrolled back from the newest */
  scroll?: number
}

/** Says there is more above or below, in the corner where text seldom reaches */
function drawMore(ctx: CanvasRenderingContext2D, text: string, y: number, charWidth: number, color: string) {
  const width = (text.length + 2) * charWidth
  const x = SCREEN.width - SCREEN.margin - width
  ctx.fillStyle = shade(color, 0.6)
  ctx.fillRect(x, y, width, SCREEN.lineHeight - 6)
  ctx.fillStyle = screenBackground(color)
  ctx.fillText(text, x + charWidth, y + 3)
}

function drawText({ ctx, lines, live, color, cursorVisible, scroll = 0 }: DrawScreenOptions): number {
  const { width, height, margin, fontSize, lineHeight, font } = SCREEN
  ctx.font = `500 ${fontSize}px ${font}`
  ctx.textBaseline = 'top'
  const charWidth = ctx.measureText('M').width || fontSize * 0.6
  const layout = layoutScreen(lines, live, Math.floor((width - margin * 2) / charWidth), color)
  const hidden = hiddenRows(layout)
  const back = Math.min(scroll, hidden)
  const first = hidden - back
  const onScreen = (row: number) => row >= first && row < first + VISIBLE_ROWS
  const top = (row: number) => margin + (row - first) * lineHeight

  ctx.shadowBlur = 9
  layout.runs.forEach(({ row, col, text, ink }) => {
    if (!onScreen(row)) return
    ctx.fillStyle = ctx.shadowColor = ink
    ctx.fillText(text, margin + col * charWidth, top(row))
  })

  const { row, col } = layout.cursor
  if (cursorVisible && onScreen(row)) {
    ctx.fillStyle = ctx.shadowColor = shade(color, 1.35)
    ctx.fillRect(margin + col * charWidth, top(row) - 3, charWidth, lineHeight - 6)
    const under = (live.text + live.ghost)[live.cursor]
    ctx.shadowBlur = 0
    ctx.fillStyle = screenBackground(color)
    if (under && live.search === null) ctx.fillText(under, margin + col * charWidth, top(row))
  }
  ctx.shadowBlur = 0
  if (first > 0) drawMore(ctx, `▲ ${first} more`, 4, charWidth, color)
  if (back > 0) drawMore(ctx, `▼ ${back} newer`, height - lineHeight, charWidth, color)
  return hidden
}

/** Paints the terminal and returns how far back it can scroll */
export function drawScreen(options: DrawScreenOptions): number {
  const { ctx, color, power } = options
  const { width, height } = SCREEN
  ctx.save()
  ctx.shadowBlur = 0
  ctx.fillStyle = power ? screenBackground(color) : SCREEN_BG_OFF
  ctx.fillRect(0, 0, width, height)
  const hidden = power ? drawText(options) : 0

  // Corners fall off a little, as on a curved tube
  const vignette = ctx.createRadialGradient(width / 2, height / 2, height * 0.45, width / 2, height / 2, width * 0.72)
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.28)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)
  ctx.restore()
  return hidden
}
