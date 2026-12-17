import * as THREE from 'three'
import { seededRandom } from '../../random'

const SIZE = 1024
const CELL_W = 512
const CELL_H = 256
/** Different fronds drawn in the atlas */
export const FRONDS = 4
/** A corner of the atlas that is plain opaque white: everything that is not needles points its uvs here */
export const SOLID_UV: [number, number] = [0.998, 0.004]

/** The part of the atlas frond `i` lives in: u0, v0, u1, v1 */
export function frondRect(i: number): [number, number, number, number] {
  const [col, row] = [i % 2, Math.floor(i / 2)]
  const [u0, v1] = [(col * CELL_W) / SIZE, 1 - (row * CELL_H) / SIZE]
  return [u0 + 0.002, v1 - CELL_H / SIZE + 0.002, u0 + CELL_W / SIZE - 0.002, v1 - 0.002]
}

const SHADES = ['#234a2f', '#2c5a3e', '#346742', '#417a4d', '#4f8c5a', '#62a068']

/** One frond: a stem with branchlets reaching forward from both sides, each dressed with short needles */
function drawFrond(ctx: CanvasRenderingContext2D, x0: number, y0: number, seed: number) {
  const random = seededRandom(seed)
  const mid = y0 + CELL_H / 2
  const bend = (random() - 0.5) * 16
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#2a2018'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(x0 + 6, mid)
  ctx.quadraticCurveTo(x0 + CELL_W * 0.55, mid + bend, x0 + CELL_W - 8, mid + bend * 0.5)
  ctx.stroke()
  const branchlets = 17
  for (const side of [-1, 1])
    for (let k = 0; k < branchlets; k++) {
      const t = (k + 0.3 + random() * 0.5) / branchlets
      const sx = x0 + 14 + t * (CELL_W - 40)
      const sy = mid + bend * t * (1 - t) * 2
      const len = (t ** 0.5 * (1 - t) ** 0.55 * 2.05 + 0.05) * (CELL_H / 2 - 14) * (0.8 + random() * 0.3)
      branchlet(ctx, sx, sy, side, len, random)
    }
}

function branchlet(ctx: CanvasRenderingContext2D, sx: number, sy: number, side: number, len: number, random: () => number) {
  const angle = 0.85 + random() * 0.35
  const [dx, dy] = [Math.cos(angle), Math.sin(angle) * side]
  ctx.strokeStyle = '#2f241b'
  ctx.lineWidth = 3.2
  ctx.beginPath()
  ctx.moveTo(sx, sy)
  ctx.lineTo(sx + dx * len, sy + dy * len)
  ctx.stroke()
  const steps = Math.max(3, Math.floor(len / 6))
  for (let s = 1; s <= steps; s++) {
    const f = s / steps
    const [px, py] = [sx + dx * len * f, sy + dy * len * f]
    const reach = (8 + random() * 6) * (1 - f * 0.4)
    if (random() < 0.2) continue
    for (const turn of [-1, 1, 0.1]) {
      const a = Math.atan2(dy, dx) + turn * (0.75 + random() * 0.35) + (random() - 0.5) * 0.25
      ctx.strokeStyle = SHADES[Math.floor(random() * SHADES.length)]
      ctx.lineWidth = 3 + random() * 1.2
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(px + Math.cos(a) * reach, py + Math.sin(a) * reach)
      ctx.stroke()
    }
  }
}

/** The needles of conifer boughs, painted in code: an atlas of fronds on clear ground, with one white patch for everything else */
export function frondTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (ctx) {
    for (let i = 0; i < FRONDS; i++) drawFrond(ctx, (i % 2) * CELL_W, Math.floor(i / 2) * CELL_H, 31 + i * 17)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(SIZE - 16, SIZE - 16, 16, 16)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  return texture
}
