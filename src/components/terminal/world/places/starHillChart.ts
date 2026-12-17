import { seededRandom } from '../../random'
import type { Body } from './starHillFacts'

export const CHART_W = 800
export const CHART_H = 640
const INK = '#1b2a44'
const SKY = '#233f6e'
const CARD = '#d8cba8'
const FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
const WHEEL = { x: 400, y: 232, r: 196 }
/** Letters that fit on one line of the card's text strip */
export const LINE_CHARS = 40

/** Breaks text into lines of at most `max` characters, on spaces */
export function wrapLines(text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) lines.push(line)
  return lines
}

/** A planisphere's star wheel, with the Plough drawn on it, turned by `angle` */
function drawWheel(ctx: CanvasRenderingContext2D, angle: number, mark: Body | null) {
  const { x, y, r } = WHEEL
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = SKY
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.rotate(angle)
  const random = seededRandom(5)
  for (let i = 0; i < 70; i++) {
    const [a, d] = [random() * Math.PI * 2, Math.sqrt(random()) * (r - 12)]
    ctx.fillStyle = `rgba(250,244,220,${0.55 + random() * 0.45})`
    ctx.beginPath()
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 1.2 + random() * 2.8, 0, Math.PI * 2)
    ctx.fill()
  }
  // The Plough, with the pointer stars leading off to the pole star at the middle
  const plough: [number, number][] = [[-120, -96], [-82, -88], [-48, -76], [-14, -58], [-6, -102], [-48, -126], [-70, -118]]
  ctx.strokeStyle = 'rgba(240,235,210,0.7)'
  ctx.lineWidth = 2
  ctx.beginPath()
  plough.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
  ctx.stroke()
  ctx.fillStyle = '#f4efd8'
  plough.forEach(([px, py]) => ctx.fillRect(px - 3, py - 3, 6, 6))
  if (mark) {
    // The one named below, ringed
    const hash = [...mark.name].reduce((n, c) => n * 31 + c.charCodeAt(0), 7)
    const [mx, my] = [Math.cos(hash) * (r - 60) * 0.8, Math.sin(hash) * (r - 60) * 0.8]
    ctx.strokeStyle = '#d8a63a'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(mx, my, 14, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#f9e9a8'
    ctx.beginPath()
    ctx.arc(mx, my, 4.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  // Pole star, fixed, and the brass rim and months
  ctx.fillStyle = '#f9e9a8'
  ctx.beginPath()
  ctx.arc(x, y, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#8a6a30'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.arc(x, y, r + 4, 0, Math.PI * 2)
  ctx.stroke()
}

/** Paints the whole card: the wheel at `angle`, and under it the name and fact of what the wheel points at */
export function paintChart(ctx: CanvasRenderingContext2D, angle: number, body: Body | null) {
  ctx.fillStyle = CARD
  ctx.fillRect(0, 0, CHART_W, CHART_H)
  ctx.strokeStyle = INK
  ctx.lineWidth = 3
  ctx.strokeRect(14, 14, CHART_W - 28, CHART_H - 28)
  // Months round the edge
  ctx.fillStyle = INK
  ctx.font = `600 15px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  'JFMAMJJASOND'.split('').forEach((m, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2
    ctx.fillText(m, WHEEL.x + Math.cos(a) * (WHEEL.r + 24), WHEEL.y + Math.sin(a) * (WHEEL.r + 24))
  })
  drawWheel(ctx, angle, body)
  ctx.textAlign = 'center'
  ctx.fillStyle = INK
  if (!body) {
    ctx.font = `700 30px ${FONT}`
    ctx.fillText('TURN THE WHEEL', CHART_W / 2, 512)
    ctx.font = `500 21px ${FONT}`
    ctx.fillText('and see what it points at', CHART_W / 2, 556)
    return
  }
  ctx.font = `700 34px ${FONT}`
  ctx.fillText(`${body.name.toUpperCase()}  ·  ${body.kind}`, CHART_W / 2, 482)
  ctx.font = `500 22px ${FONT}`
  wrapLines(body.fact, LINE_CHARS).slice(0, 3).forEach((line, i) => ctx.fillText(line, CHART_W / 2, 530 + i * 30))
}
