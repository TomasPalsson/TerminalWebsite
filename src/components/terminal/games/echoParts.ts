import { INK } from './draw'
import { TICK } from './game'
import type { RoomFx } from '../../../utils/roomFx'

/** The cross: pad 0 up, 1 right, 2 down, 3 left, in the order of the arrows' keys */
export const CENTER = { x: 160, y: 134 } as const
export const PADS = [
  { key: 'up', x: 160, y: 72, w: 80, h: 56, color: INK.green, dim: '#12522f', sound: 'blip' },
  { key: 'right', x: 244, y: 134, w: 80, h: 56, color: INK.red, dim: '#5c1f1c', sound: 'beep' },
  { key: 'down', x: 160, y: 196, w: 80, h: 56, color: INK.yellow, dim: '#5c5016', sound: 'blop' },
  { key: 'left', x: 76, y: 134, w: 80, h: 56, color: INK.blue, dim: '#1b3d63', sound: 'click' },
] as const satisfies readonly { key: string; x: number; y: number; w: number; h: number; color: string; dim: string; sound: RoomFx }[]

/** Seconds from the start of one note to the start of the next: quicker as the sequence grows, never frantic */
export const period = (len: number) => Math.max(0.26, 0.72 - 0.03 * len)

/** Which pad a point in field units belongs to, or -1 on the hub; clicks anywhere else pick the nearest arm */
export function padAt(x: number, y: number): number {
  const dx = x - CENTER.x
  const dy = y - CENTER.y
  if (Math.hypot(dx, dy) < 18) return -1
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3
  return dy > 0 ? 2 : 0
}

const SPARK_COLORS = [INK.green, INK.red, INK.yellow, INK.blue, INK.white] as const
export const SPARK_WHITE = 4
const MAX = 64

/** A fixed pool of sparks: nothing is allocated while playing */
export class Sparks {
  private x = new Float32Array(MAX)
  private y = new Float32Array(MAX)
  private vx = new Float32Array(MAX)
  private vy = new Float32Array(MAX)
  private life = new Float32Array(MAX)
  private hue = new Uint8Array(MAX)
  private next = 0

  burst(x: number, y: number, count: number, hue: number, speed: number, random: () => number) {
    for (let n = 0; n < count; n++) {
      const i = this.next
      this.next = (this.next + 1) % MAX
      const angle = random() * Math.PI * 2
      const fast = speed * (0.4 + random() * 0.6)
      this.x[i] = x
      this.y[i] = y
      this.vx[i] = Math.cos(angle) * fast
      this.vy[i] = Math.sin(angle) * fast - 20
      this.life[i] = 0.45 + random() * 0.4
      this.hue[i] = hue
    }
  }

  update() {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= TICK
      this.vy[i] += 260 * TICK
      this.x[i] += this.vx[i] * TICK
      this.y[i] += this.vy[i] * TICK
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue
      ctx.globalAlpha = Math.min(1, this.life[i] * 2.5)
      ctx.fillStyle = SPARK_COLORS[this.hue[i]]
      ctx.fillRect(this.x[i] - 1.5, this.y[i] - 1.5, 3, 3)
    }
    ctx.globalAlpha = 1
  }
}

/** One pad, dim until `glow` (0 to 1) lights it; it swells a little while lit */
export function drawPad(ctx: CanvasRenderingContext2D, index: number, glow: number) {
  const pad = PADS[index]
  const w = pad.w * (1 + 0.12 * glow)
  const h = pad.h * (1 + 0.12 * glow)
  ctx.save()
  ctx.fillStyle = pad.dim
  ctx.fillRect(pad.x - pad.w / 2, pad.y - pad.h / 2, pad.w, pad.h)
  if (glow > 0) {
    ctx.globalAlpha = 0.3 * glow
    ctx.fillStyle = pad.color
    ctx.fillRect(pad.x - w / 2 - 4, pad.y - h / 2 - 4, w + 8, h + 8)
    ctx.globalAlpha = glow
    ctx.fillRect(pad.x - w / 2, pad.y - h / 2, w, h)
  }
  ctx.globalAlpha = 0.45 + 0.55 * glow
  ctx.fillStyle = glow > 0.5 ? INK.black : INK.white
  drawArrow(ctx, pad.x, pad.y, index)
  ctx.restore()
}

/** A triangle pointing the way of the pad */
function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, index: number) {
  const dx = [0, 1, 0, -1][index]
  const dy = [-1, 0, 1, 0][index]
  ctx.beginPath()
  ctx.moveTo(x + dx * 9, y + dy * 9)
  ctx.lineTo(x - dx * 6 - dy * 8, y - dy * 6 + dx * 8)
  ctx.lineTo(x - dx * 6 + dy * 8, y - dy * 6 - dx * 8)
  ctx.closePath()
  ctx.fill()
}

/** A red cross over the pad that was wrongly pressed */
export function drawCross(ctx: CanvasRenderingContext2D, index: number) {
  const pad = PADS[index]
  ctx.strokeStyle = INK.white
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(pad.x - 14, pad.y - 14)
  ctx.lineTo(pad.x + 14, pad.y + 14)
  ctx.moveTo(pad.x + 14, pad.y - 14)
  ctx.lineTo(pad.x - 14, pad.y + 14)
  ctx.stroke()
}
