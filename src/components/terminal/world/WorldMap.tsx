'use client'

import React, { useEffect, useRef } from 'react'
import { useSceneStore } from '../sceneStore'
import { HIDDEN_LIGHTS } from './lightHunt'
import { SIGHTS } from './sights'
import { PLACES, SEA_LEVEL, groundAt, slopeAt, type PlaceId } from './terrain'
import { whereabouts } from './whereabouts'

const SIZE = 560
/** Metres across the paper, and its middle */
const SPAN = 220
const MIDDLE = { x: 6, z: 8 } as const
const toMap = (x: number, z: number): [number, number] => [((x - MIDDLE.x) / SPAN + 0.5) * SIZE, ((z - MIDDLE.z) / SPAN + 0.5) * SIZE]

let paper: HTMLCanvasElement | null = null

/** Drawn once: hills shaded by hand from the north-west, contours, and the sea in blue */
function drawPaper(): HTMLCanvasElement {
  if (paper) return paper
  const n = SIZE / 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(n, n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, z] = [MIDDLE.x + ((i + 0.5) / n - 0.5) * SPAN, MIDDLE.z + ((j + 0.5) / n - 0.5) * SPAN]
    const h = groundAt(x, z)
    const [dx, dz] = slopeAt(x, z, 1.2)
    const light = 1 + (dx + dz) * 0.28
    const contour = Math.abs((((h + 100) % 3) + 3) % 3 - 1.5) > 1.42 ? 0.86 : 1
    const ink = h < SEA_LEVEL ? [20, 46 + Math.max(-20, h * 2 + 8), 62] : [58, 78, 84].map((c) => c * light * contour)
    pixels.data.set([...ink, 255], (j * n + i) * 4)
  }
  ctx.putImageData(pixels, 0, 0)
  paper = canvas
  return canvas
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function drawMap(ctx: CanvasRenderingContext2D, here: PlaceId | null, lights: string[]) {
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(drawPaper(), 0, 0, SIZE, SIZE)
  ctx.font = '500 13px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ;(Object.keys(PLACES) as PlaceId[]).forEach((id) => {
    const [x, y] = toMap(PLACES[id].x, PLACES[id].z)
    dot(ctx, x, y, id === here ? 6 : 4, id === here ? '#ffffff' : '#ffb566')
    ctx.fillStyle = '#e9f3f5'
    ctx.fillText(PLACES[id].name, x, y - 10)
  })
  // What is worth a walk and is no place: a smaller dot and a smaller name
  ctx.font = '400 11px "JetBrains Mono", monospace'
  SIGHTS.forEach((sight) => {
    const [x, y] = toMap(sight.x, sight.z)
    dot(ctx, x, y, 2.5, '#9fb4bd')
    ctx.fillStyle = '#b8c9cf'
    ctx.fillText(sight.name, x, y - 7)
  })
  // Only the ones already home: the others are for finding
  HIDDEN_LIGHTS.filter((l) => lights.includes(l.id)).forEach((l) => dot(ctx, ...toMap(l.x, l.z), 3, '#39ff6e'))
  const [x, y] = toMap(whereabouts.x, whereabouts.z)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-whereabouts.yaw)
  ctx.fillStyle = '#39ff6e'
  ctx.beginPath()
  ctx.moveTo(0, -11)
  ctx.lineTo(7, 8)
  ctx.lineTo(0, 4)
  ctx.lineTo(-7, 8)
  ctx.fill()
  ctx.restore()
}

export function WorldMap({ here }: { here: PlaceId | null }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lights = useSceneStore((s) => s.lights)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    drawMap(ctx, here, lights)
    const timer = setInterval(() => drawMap(ctx, here, lights), 100)
    return () => clearInterval(timer)
  }, [here, lights])
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4">
      <canvas ref={canvas} width={SIZE} height={SIZE} className="max-w-full min-h-0 aspect-square border border-terminal/50 rounded-lg shadow-lg" />
      {/* On a plate of its own, or it cannot be read against the snow; narrow on a phone, where the snowball button sits beside it */}
      <p className="max-w-[64%] sm:max-w-full px-3 py-1.5 font-mono text-xs text-center text-gray-300 bg-black/70 border border-neutral-800 rounded-sm">
        Animals and recordings by other people: type <span className="text-terminal">credits</span> in the terminal
      </p>
    </div>
  )
}
