import { seededRandom } from '../../random'

/** Pixels per metre, and the room's cross-section the two painted layers cover: x -3.2..3.2, y -0.86..2.34 */
export const PPM = 320
export const PAINT = { w: 6.4, h: 3.2, top: 2.34 }

type Ctx = CanvasRenderingContext2D

/** Soft light, as a circle that fades out */
function glow(c: Ctx, x: number, y: number, r: number, rgb: string, alpha: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgb},${alpha})`)
  g.addColorStop(0.35, `rgba(${rgb},${alpha * 0.35})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
}

/** Draws in metres with y up, as seen from outside (x grows to the viewer's right) */
function frame(c: Ctx, layer: 0 | 1) {
  c.save()
  c.setTransform(PPM, 0, 0, -PPM, (PAINT.w / 2) * PPM, PAINT.top * PPM + layer * PAINT.h * PPM)
  // Each layer keeps to its own half of the canvas
  c.beginPath()
  c.rect(-PAINT.w / 2, PAINT.top - PAINT.h, PAINT.w, PAINT.h)
  c.clip()
}

/** The far wall of the room, warm from the lamp: planks, shelves of books, a picture, string lights */
function paintBack(c: Ctx) {
  const random = seededRandom(5)
  frame(c, 0)
  const wall = c.createLinearGradient(0, 2.34, 0, -0.86)
  wall.addColorStop(0, '#26160a')
  wall.addColorStop(1, '#4a2e17')
  c.fillStyle = wall
  c.fillRect(-3.2, -0.86, 6.4, 3.2)
  c.strokeStyle = 'rgba(20,10,4,0.35)'
  c.lineWidth = 0.004
  for (let x = -3.2; x < 3.2; x += 0.14) {
    c.beginPath()
    c.moveTo(x, -0.86)
    c.lineTo(x + (random() - 0.5) * 0.01, 2.34)
    c.stroke()
  }
  glow(c, 1.45, 0.75, 2.2, '255,190,110', 0.7)
  glow(c, -0.5, 0.5, 0.9, '255,200,130', 0.8)
  glow(c, -1.62, 0.1, 0.6, '255,190,110', 0.5)
  glow(c, -2.3, 0.9, 1.3, '255,170,90', 0.4)
  shelves(c, random)
  picture(c)
  garland(c, 1.78, 1.28, -3.2, 3.2, 17)
  garland(c, 2.1, 1.55, -3.2, 3.2, 12)
  c.restore()
}

const SPINES = ['#7a2c28', '#2f4a5c', '#8a6a2c', '#3b5a3a', '#5a3a62', '#a8452a', '#2a3340', '#9a8a68']

/** Two shelves of books with a candle and a jar on them */
function shelves(c: Ctx, random: () => number) {
  for (const [y, left] of [[1.1, -3.1], [0.5, -3.1]] as const) {
    let x = left
    c.fillStyle = '#1d120a'
    c.fillRect(left - 0.05, y - 0.03, 2.1, 0.04)
    while (x < left + 1.6) {
      const [w, h] = [0.035 + random() * 0.05, 0.2 + random() * 0.14]
      c.fillStyle = SPINES[Math.floor(random() * SPINES.length)]
      c.fillRect(x, y + 0.01, w, h)
      c.fillStyle = 'rgba(255,200,130,0.35)'
      c.fillRect(x + w * 0.8, y + 0.01, w * 0.2, h)
      x += w + 0.004
      if (random() < 0.08) x += 0.1
    }
    c.fillStyle = '#d8c08a'
    round(c, left + 1.75, y + 0.01, 0.1, 0.13, 0.03)
    c.fill()
    glow(c, left + 1.8, y + 0.1, 0.35, '255,190,100', 0.6)
  }
}

/** A framed painting of mountains above the shelves */
function picture(c: Ctx) {
  c.fillStyle = '#150d07'
  c.fillRect(-2.55, 1.46, 0.72, 0.5)
  const sky = c.createLinearGradient(0, 1.96, 0, 1.5)
  sky.addColorStop(0, '#1d3a4a')
  sky.addColorStop(1, '#5a7a6a')
  c.fillStyle = sky
  c.fillRect(-2.5, 1.5, 0.62, 0.42)
  c.fillStyle = '#0d1a22'
  c.beginPath()
  c.moveTo(-2.5, 1.5)
  c.lineTo(-2.35, 1.72)
  c.lineTo(-2.25, 1.6)
  c.lineTo(-2.1, 1.82)
  c.lineTo(-1.88, 1.5)
  c.fill()
}

/** Bulbs strung in a sag from one side to the other */
function garland(c: Ctx, top: number, low: number, x0: number, x1: number, count: number) {
  c.strokeStyle = 'rgba(10,6,3,0.9)'
  c.lineWidth = 0.008
  const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, top - (top - low) * 4 * t * (1 - t)]
  c.beginPath()
  c.moveTo(...at(0))
  for (let i = 1; i <= 40; i++) c.lineTo(...at(i / 40))
  c.stroke()
  for (let i = 0; i < count; i++) {
    const [x, y] = at((i + 0.5) / count)
    glow(c, x, y - 0.03, 0.17, '255,200,110', 0.8)
    c.fillStyle = '#fff1c8'
    c.beginPath()
    c.arc(x, y - 0.03, 0.017, 0, Math.PI * 2)
    c.fill()
  }
}

const DARK = '#080605'

/** Warm light on the edge of a dark shape that faces the lamp */
function rim(c: Ctx, x0: number, x1: number, width = 0.007) {
  const g = c.createLinearGradient(x1, 0, x0, 0)
  g.addColorStop(0, 'rgba(255,185,105,0.95)')
  g.addColorStop(1, 'rgba(255,150,80,0.05)')
  c.strokeStyle = g
  c.lineWidth = width
  c.stroke()
}

/** The back of an old CRT monitor, vents and a cable, and a cat asleep on top of it */
function paintMonitor(c: Ctx) {
  const [x, y] = [-0.5, -0.11]
  c.fillStyle = '#2c2924'
  round(c, x - 0.26, y, 0.52, 0.38, 0.03)
  c.fill()
  rim(c, x - 0.26, x + 0.26)
  c.fillStyle = '#1e1c19'
  round(c, x - 0.16, y + 0.02, 0.32, 0.38, 0.05)
  c.fill()
  rim(c, x - 0.16, x + 0.16)
  c.strokeStyle = '#100e0c'
  c.lineWidth = 0.008
  for (let i = 0; i < 7; i++) {
    c.beginPath()
    c.moveTo(x - 0.09, y + 0.12 + i * 0.03)
    c.lineTo(x + 0.09, y + 0.12 + i * 0.03)
    c.stroke()
  }
  c.fillStyle = '#c9c0a8'
  c.fillRect(x + 0.1, y + 0.06, 0.07, 0.04)
  c.strokeStyle = '#0d0b0a'
  c.lineWidth = 0.014
  c.beginPath()
  c.moveTo(x + 0.14, y + 0.04)
  c.bezierCurveTo(x + 0.3, y - 0.02, x + 0.5, y + 0.06, x + 0.9, y + 0.0)
  c.stroke()
  paintCat(c, x, y + 0.42)
}

/** A loaf of cat: head tucked, ears, a tail hanging down the side */
function paintCat(c: Ctx, x: number, y: number) {
  c.fillStyle = DARK
  c.beginPath()
  c.ellipse(x + 0.02, y + 0.08, 0.2, 0.1, 0, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.arc(x - 0.16, y + 0.1, 0.07, 0, Math.PI * 2)
  c.fill()
  for (const dx of [-0.05, 0.03]) {
    c.beginPath()
    c.moveTo(x - 0.16 + dx - 0.025, y + 0.15)
    c.lineTo(x - 0.16 + dx + 0.005, y + 0.23)
    c.lineTo(x - 0.16 + dx + 0.03, y + 0.15)
    c.fill()
  }
  c.strokeStyle = DARK
  c.lineWidth = 0.035
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x + 0.2, y + 0.06)
  c.bezierCurveTo(x + 0.32, y + 0.0, x + 0.3, y - 0.25, x + 0.22, y - 0.38)
  c.stroke()
  c.beginPath()
  c.ellipse(x + 0.02, y + 0.08, 0.2, 0.1, 0, Math.PI * 1.05, Math.PI * 1.75)
  rim(c, x - 0.2, x + 0.22, 0.008)
}

/** An electric seven-candle star in the window of the kind every Icelandic house puts up in winter */
function paintCandelabra(c: Ctx, x: number, y: number) {
  c.strokeStyle = DARK
  c.lineWidth = 0.014
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x, y + 0.06)
  c.stroke()
  c.lineWidth = 0.012
  c.beginPath()
  c.arc(x, y + 0.1, 0.2, Math.PI * 0.08, Math.PI * 0.92)
  c.stroke()
  c.fillStyle = DARK
  c.fillRect(x - 0.1, y - 0.01, 0.2, 0.02)
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.08 + (0.84 * i) / 6)
    const [bx, by] = [x + Math.cos(a) * 0.2, y + 0.1 + Math.sin(a) * 0.2 * 0.9]
    glow(c, bx, by + 0.03, 0.22, '255,205,120', 0.9)
    c.fillStyle = '#fff3d2'
    c.beginPath()
    c.ellipse(bx, by + 0.03, 0.012, 0.022, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = DARK
    c.fillRect(bx - 0.008, by - 0.012, 0.016, 0.032)
  }
}

/** The desk lamp that lights it all, shade turned down towards the keyboard, and a mug beside it */
function paintLamp(c: Ctx, x: number, y: number) {
  glow(c, x - 0.1, y + 0.5, 1.5, '255,214,150', 0.9)
  c.strokeStyle = DARK
  c.lineWidth = 0.014
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + 0.12, y + 0.34)
  c.lineTo(x - 0.1, y + 0.6)
  c.stroke()
  c.fillStyle = DARK
  c.beginPath()
  c.ellipse(x, y + 0.01, 0.1, 0.025, 0, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.moveTo(x - 0.1, y + 0.66)
  c.lineTo(x - 0.0, y + 0.7)
  c.lineTo(x - 0.28, y + 0.53)
  c.lineTo(x - 0.17, y + 0.5)
  c.fill()
  glow(c, x - 0.16, y + 0.5, 0.3, '255,236,190', 1)
  c.fillStyle = '#fff6dc'
  c.beginPath()
  c.arc(x - 0.16, y + 0.52, 0.03, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#6a2018'
  round(c, x + 0.3, y, 0.09, 0.1, 0.02)
  c.fill()
  c.strokeStyle = 'rgba(255,230,200,0.22)'
  c.lineWidth = 0.012
  c.beginPath()
  c.moveTo(x + 0.34, y + 0.12)
  c.bezierCurveTo(x + 0.28, y + 0.2, x + 0.4, y + 0.26, x + 0.33, y + 0.36)
  c.stroke()
}

/** The desk the monitor stands on, with books and a pot plant on it */
function paintDesk(c: Ctx) {
  c.fillStyle = '#120c08'
  c.fillRect(-3.2, -0.86, 6.4, 0.75)
  c.fillStyle = 'rgba(255,170,90,0.45)'
  c.fillRect(-3.2, -0.12, 6.4, 0.012)
  c.fillStyle = '#3a2a22'
  c.fillRect(-1.7, -0.11, 0.3, 0.05)
  c.fillStyle = '#4a3a2a'
  c.fillRect(-1.68, -0.06, 0.26, 0.04)
  c.fillStyle = DARK
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    c.moveTo(2.3, -0.11)
    c.quadraticCurveTo(2.3 + Math.cos(i * 1.1 + 2) * 0.3, -0.11 + 0.25 + (i % 3) * 0.1, 2.3 + Math.cos(i * 1.1 + 2) * 0.35, -0.11 + 0.4 + (i % 2) * 0.1)
    c.quadraticCurveTo(2.3 + Math.cos(i * 1.1 + 2) * 0.1, -0.11 + 0.3, 2.3, -0.11)
  }
  c.fill()
}

/** A paper star hanging in the window on a thread, lit from inside */
function paintStar(c: Ctx, x: number, y: number) {
  c.strokeStyle = DARK
  c.lineWidth = 0.006
  c.beginPath()
  c.moveTo(x, 2.1)
  c.lineTo(x, y + 0.2)
  c.stroke()
  glow(c, x, y, 0.5, '255,225,160', 0.8)
  c.fillStyle = '#fff2cf'
  c.beginPath()
  for (let i = 0; i < 16; i++) {
    const [a, r] = [(i / 16) * Math.PI * 2 + 0.1, i % 2 ? 0.09 : 0.2]
    c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  c.closePath()
  c.fill()
}

/** What stands near the glass: seen as black shapes with a warm edge, against the lit wall behind */
function paintFront(c: Ctx) {
  frame(c, 1)
  paintDesk(c)
  c.save()
  c.translate(-0.5, -0.11)
  c.scale(1.3, 1.3)
  c.translate(0.5, 0.11)
  paintMonitor(c)
  c.restore()
  paintCandelabra(c, -1.62, -0.11)
  paintLamp(c, 1.5, -0.11)
  paintStar(c, 0.62, 0.95)
  c.restore()
}

/** The window's two layers on one canvas: the far wall above, what stands by the glass below */
export function paintWindow(canvas: HTMLCanvasElement) {
  canvas.width = PAINT.w * PPM
  canvas.height = PAINT.h * PPM * 2
  const c = canvas.getContext('2d')
  if (!c) return
  paintBack(c)
  paintFront(c)
}
