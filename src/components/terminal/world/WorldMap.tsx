'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useSceneStore } from '../sceneStore'
import { useTouchDevice } from '../useTouchDevice'
import { HIDDEN_LIGHTS, startOver } from './lightHunt'
import { MapNotes } from './MapNotes'
import { SIGHTS } from './sights'
import { PLACES, SEA_LEVEL, groundAt, slopeAt, type PlaceId } from './terrain'
import { placeLabels } from './mapLabels'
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

/** The smallest a name may look on the screen, in CSS pixels, whatever size the map is shown at: places, then sights */
const LEAST_SHOWN = [12, 10] as const

/** Every place and sight as a dot with its name, the names kept off each other and on the paper */
function drawNames(ctx: CanvasRenderingContext2D, here: PlaceId | null, shown: number) {
  // Shown smaller than half size the names could not all stay apart at that size: they shrink with the map from there
  const [place, sight] = LEAST_SHOWN.map((least, i) => Math.round(Math.max(i ? 11 : 13, least / Math.max(shown, 0.5))))
  const ids = Object.keys(PLACES) as PlaceId[]
  const names = [
    ...ids.map((id) => ({ at: toMap(PLACES[id].x, PLACES[id].z), text: PLACES[id].name, size: place, clear: 6, font: `500 ${place}px "JetBrains Mono", monospace` })),
    ...SIGHTS.map((s) => ({ at: toMap(s.x, s.z), text: s.name, size: sight, clear: 4, font: `400 ${sight}px "JetBrains Mono", monospace` })),
  ]
  const spots = placeLabels(
    names.map(({ at: [x, y], text, size, clear, font }) => {
      ctx.font = font
      return { x, y, width: ctx.measureText(text).width, height: size * 0.8, gap: size * 0.3 + clear }
    }),
    SIZE
  )
  names.forEach(({ at: [x, y], text, font }, i) => {
    const isPlace = i < ids.length
    if (isPlace) dot(ctx, x, y, ids[i] === here ? 6 : 4, ids[i] === here ? '#ffffff' : '#ffb566')
    else dot(ctx, x, y, 2.5, '#9fb4bd')
    ctx.font = font
    ctx.textAlign = spots[i].align
    ctx.fillStyle = isPlace ? '#e9f3f5' : '#b8c9cf'
    ctx.fillText(text, spots[i].x, spots[i].y)
  })
}

/** `shown` is how many CSS pixels a pixel of the map takes up on the screen */
function drawMap(ctx: CanvasRenderingContext2D, here: PlaceId | null, lights: string[], shown: number) {
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(drawPaper(), 0, 0, SIZE, SIZE)
  // What is worth a walk and is no place has a smaller dot and a smaller name
  drawNames(ctx, here, shown)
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

/** A fresh hunt: asked twice, so a stray tap does not throw away an evening's finds */
function StartOver() {
  const [sure, setSure] = useState(false)
  const touch = useTouchDevice()
  const go = useCallback(() => {
    if (!sure) return setSure(true)
    setSure(false)
    startOver()
  }, [sure])
  // With the mouse held for looking there is no pointer to press it with: R does
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.code === 'KeyR' && !e.repeat && go()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go])
  return (
    <button onClick={go} className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 font-mono text-xs sm:text-sm bg-black/70 transition rounded-sm text-terminal hover:bg-terminal hover:text-black">
      {sure ? 'scatter them all again?' : 'start the hunt over'}
      {!touch && ' (R)'}
    </button>
  )
}

export function WorldMap({ here }: { here: PlaceId | null }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lights = useSceneStore((s) => s.lights)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const draw = () => drawMap(ctx, here, lights, (canvas.current?.clientWidth || SIZE) / SIZE)
    draw()
    const timer = setInterval(draw, 100)
    return () => clearInterval(timer)
  }, [here, lights])
  return (
    // A phone on its side is short: the note goes beside the map rather than under it, so the map can be taller, and
    // the map stays under the top row, whose Map button closes it
    <div className="absolute inset-0 flex flex-col [@media(max-height:500px)]:flex-row items-center justify-center gap-2 p-4 [@media(max-height:500px)]:pt-14">
      <canvas ref={canvas} width={SIZE} height={SIZE} className="max-w-full min-h-0 max-h-full aspect-square border border-terminal/50 rounded-lg shadow-lg" />
      {/* On a plate of its own, or it cannot be read against the snow; narrow on a phone, where the snowball button sits beside it */}
      <p className="max-w-[64%] sm:max-w-md px-3 py-1.5 font-mono text-xs text-center text-gray-300 bg-black/70 border border-neutral-800 rounded-sm">
        Animals and recordings by other people: type <span className="text-terminal">credits</span> in the terminal
      </p>
      <MapNotes />
      {lights.length > 0 && <StartOver />}
    </div>
  )
}
