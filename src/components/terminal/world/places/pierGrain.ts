import * as THREE from 'three'
import { seededRandom } from '../../random'

let grain: THREE.CanvasTexture | null = null

/** Bump map of old boards: long streaks of grain with a few knots, stretched along x where the boards run */
export function boardGrain(): THREE.CanvasTexture {
  if (grain) return grain
  const [w, h] = [256, 128]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const random = seededRandom(5)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 170; i++) {
    const [y, len, x0] = [random() * h, w * (0.3 + random() * 0.7), random() * w]
    const tone = Math.floor(80 + random() * 110)
    ctx.strokeStyle = `rgba(${tone},${tone},${tone},${0.25 + random() * 0.5})`
    ctx.lineWidth = 0.6 + random() * 1.6
    ctx.beginPath()
    ctx.moveTo(x0, y)
    ctx.bezierCurveTo(x0 + len * 0.3, y + (random() - 0.5) * 3, x0 + len * 0.6, y + (random() - 0.5) * 3, x0 + len, y)
    ctx.stroke()
  }
  for (let i = 0; i < 5; i++) {
    const [x, y, r] = [random() * w, random() * h, 3 + random() * 4]
    const knot = ctx.createRadialGradient(x, y, 0, x, y, r)
    knot.addColorStop(0, 'rgba(30,30,30,0.9)')
    knot.addColorStop(1, 'rgba(128,128,128,0)')
    ctx.fillStyle = knot
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  grain = new THREE.CanvasTexture(canvas)
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  grain.repeat.set(0.3, 1)
  grain.anisotropy = 8
  return grain
}
