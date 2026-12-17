import { describe, it, expect, vi } from 'vitest'
import { drawScreen, layoutScreen } from './drawScreen'
import { IDLE_LINE } from './liveLine'
import { SCREEN, SCREEN_BG_OFF, screenBackground, shade } from './screenTexture'

const GREEN = '#39ff6e'

/** Minimal 2D context stub that records what was painted */
const makeCtx = (charWidth = 10) => {
  const gradient = { addColorStop: vi.fn() }
  const ctx = {
    fillStyle: '' as string | object,
    font: '',
    textBaseline: '',
    shadowColor: '',
    shadowBlur: 0,
    fillRects: [] as { x: number; y: number; w: number; h: number; style: string | object }[],
    texts: [] as { text: string; x: number; y: number }[],
    save: vi.fn(),
    restore: vi.fn(),
    measureText: vi.fn(() => ({ width: charWidth })),
    createRadialGradient: vi.fn(() => gradient),
    fillRect(x: number, y: number, w: number, h: number) {
      this.fillRects.push({ x, y, w, h, style: this.fillStyle })
    },
    fillText(text: string, x: number, y: number) {
      this.texts.push({ text, x, y })
    },
  }
  return ctx as unknown as CanvasRenderingContext2D & typeof ctx
}

const ROWS = Math.floor((SCREEN.height - SCREEN.margin * 2) / SCREEN.lineHeight)
const forty = Array.from({ length: 40 }, (_, i) => `line ${i}`)
const paint = (over: Partial<Parameters<typeof drawScreen>[0]> = {}) => {
  const ctx = makeCtx(10)
  const hidden = drawScreen({ ctx, lines: forty, live: IDLE_LINE, color: GREEN, cursorVisible: true, power: true, ...over })
  return { ctx, hidden, texts: ctx.texts.map((t) => t.text) }
}

describe('drawScreen', () => {
  it('shows the newest rows with the prompt last, and says how much is above', () => {
    const { ctx, hidden, texts } = paint()
    expect(ctx.fillRects[0]).toMatchObject({ x: 0, y: 0, w: SCREEN.width, h: SCREEN.height, style: screenBackground(GREEN) })
    expect(hidden).toBe(41 - ROWS)
    expect(texts).toContain('line 39')
    expect(texts).not.toContain('line 0')
    expect(texts).toContain(`▲ ${hidden} more`)
  })

  it('scrolls back to the first row and no further', () => {
    const { texts } = paint({ scroll: 999 })
    expect(texts).toContain('line 0')
    expect(texts).not.toContain('line 39')
    expect(texts).toContain(`▼ ${41 - ROWS} newer`)
  })

  it('puts the cursor where the typing is, not at the end', () => {
    const { ctx } = paint({ lines: [], live: { ...IDLE_LINE, text: 'help', cursor: 1 } })
    const cursor = ctx.fillRects.find((r) => r.style === shade(GREEN, 1.35))
    expect(cursor?.x).toBe(SCREEN.margin + 3 * 10)
  })

  it('draws no cursor when it is blinked off', () => {
    expect(paint({ cursorVisible: false }).ctx.fillRects.some((r) => r.style === shade(GREEN, 1.35))).toBe(false)
  })

  it('paints only dead glass when powered off', () => {
    const { ctx, texts } = paint({ power: false })
    expect(ctx.fillRects[0].style).toBe(SCREEN_BG_OFF)
    expect(texts).toHaveLength(0)
  })
})

describe('layoutScreen', () => {
  const live = { ...IDLE_LINE, text: 'scx hello', cursor: 9, valid: false }

  it('wraps the typed line at the edge and keeps the cursor in step', () => {
    const { rows, cursor } = layoutScreen([], live, 8, GREEN)
    expect(rows).toBe(2)
    expect(cursor).toEqual({ row: 1, col: 3 })
  })

  it('marks a first word that is no command', () => {
    const { runs } = layoutScreen([], live, 40, GREEN)
    expect(runs.find((r) => r.text === 'scx')?.ink).toBe('#ff7b72')
    expect(runs.find((r) => r.text === ' hello')?.ink).not.toBe('#ff7b72')
  })

  it('offers completions under the prompt', () => {
    const { runs, rows } = layoutScreen([], { ...IDLE_LINE, hints: ['cat', 'calc'] }, 40, GREEN)
    expect(rows).toBe(2)
    expect(runs[runs.length - 1]).toMatchObject({ row: 1, text: 'cat  calc' })
  })
})
