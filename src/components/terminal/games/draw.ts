import { FIELD } from './game'

/** The television's colours. Games share them, so they look like cartridges for one machine. */
export const INK = {
  black: '#05080b',
  night: '#0c1c26',
  slate: '#26414d',
  grey: '#6f8c97',
  white: '#e6f7fb',
  green: '#4dff8e',
  red: '#ff5a52',
  orange: '#ff9d3c',
  yellow: '#ffe14d',
  blue: '#4aa8ff',
  purple: '#b47cff',
  pink: '#ff77c0',
  brown: '#9a6238',
} as const

export function clear(ctx: CanvasRenderingContext2D, color: string = INK.night) {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, FIELD.w, FIELD.h)
}

export function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 2) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

/** Text whose vertical middle is `y` */
export function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, color: string = INK.white, size = 14, align: CanvasTextAlign = 'center') {
  ctx.fillStyle = color
  ctx.font = `700 ${size}px "JetBrains Mono", monospace`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(value, x, y)
}

/** Pixel art: one string per row, one letter per pixel, looked up in `colors`; anything not listed is see-through */
export function sprite(ctx: CanvasRenderingContext2D, rows: readonly string[], colors: Record<string, string>, x: number, y: number, pixel = 2) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const color = colors[row[i]]
      if (color) rect(ctx, x + i * pixel, y + j * pixel, pixel, pixel, color)
    }
  })
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
