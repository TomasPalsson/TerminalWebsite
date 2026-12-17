'use client'

import React from 'react'
import { ROOM } from '../exhibits'
import type { Painter } from '../roomTextures'
import { usePaintedTexture } from '../RoomExhibits'
import { grainTexture } from './geometry'

const WOOL = { cream: '#d9cfb8', charcoal: '#2b2d31', grey: '#7b7c7c', green: '#2c6a4b', rust: '#a4522d' } as const

/** One knitted motif, as rows of stitches from the outside in */
const MOTIFS: Record<string, string[]> = {
  diamond: ['...#...', '..###..', '.##.##.', '##...##', '.##.##.', '..###..', '...#...'],
  tree: ['...#...', '..###..', '.#####.', '#######', '..###..', '...#...', '...#...'],
  dots: ['.#.', '...'],
  zigzag: ['#...#', '##.##', '.###.', '..#..'],
}

type Band = { motif: keyof typeof MOTIFS; repeats: number; ink: string; ground: string; outer: number; inner: number }

/** Rings of an Icelandic jumper's yoke, laid flat */
const BANDS: Band[] = [
  { motif: 'dots', repeats: 96, ink: WOOL.cream, ground: WOOL.charcoal, outer: 1, inner: 0.95 },
  { motif: 'diamond', repeats: 36, ink: WOOL.cream, ground: WOOL.charcoal, outer: 0.93, inner: 0.78 },
  { motif: 'dots', repeats: 80, ink: WOOL.charcoal, ground: WOOL.cream, outer: 0.77, inner: 0.72 },
  { motif: 'tree', repeats: 26, ink: WOOL.green, ground: WOOL.cream, outer: 0.71, inner: 0.55 },
  { motif: 'zigzag', repeats: 30, ink: WOOL.rust, ground: WOOL.cream, outer: 0.53, inner: 0.44 },
  { motif: 'diamond', repeats: 14, ink: WOOL.cream, ground: WOOL.grey, outer: 0.42, inner: 0.26 },
  { motif: 'zigzag', repeats: 9, ink: WOOL.charcoal, ground: WOOL.grey, outer: 0.22, inner: 0.1 },
]

const paintRug: Painter = (ctx, w) => {
  const c = w / 2
  const disc = (r: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(c, c, r * c, 0, Math.PI * 2)
    ctx.fill()
  }
  disc(1, WOOL.charcoal)
  BANDS.forEach(({ motif, repeats, ink, ground, outer, inner }) => {
    disc(outer, ground)
    const rows = MOTIFS[motif]
    const columns = rows[0].length
    const step = (Math.PI * 2) / (repeats * columns)
    const rowHeight = (outer - inner) / rows.length
    ctx.fillStyle = ink
    rows.forEach((row, r) => {
      const far = (outer - r * rowHeight) * c
      const near = far - rowHeight * c * 0.94
      for (let i = 0; i < repeats * columns; i++) {
        if (row[i % columns] !== '#') continue
        ctx.beginPath()
        ctx.arc(c, c, far, i * step, (i + 0.94) * step)
        ctx.arc(c, c, near, (i + 0.94) * step, i * step, true)
        ctx.fill()
      }
    })
    if (inner === 0.1) disc(0.07, WOOL.charcoal)
  })
}

const RADIUS = 1.22

/** Knitted wool rug behind the desk */
export function Rug() {
  const texture = usePaintedTexture(1024, 1024, paintRug)
  return (
    <mesh position={[0.1, ROOM.floorY + 0.006, 2.35]} receiveShadow>
      <cylinderGeometry args={[RADIUS, RADIUS + 0.006, 0.012, 96]} />
      <meshStandardMaterial attach="material-0" color={WOOL.charcoal} roughness={1} />
      <meshStandardMaterial attach="material-1" map={texture} color="#a9a39a" roughness={1} bumpMap={grainTexture()} bumpScale={3} />
      <meshStandardMaterial attach="material-2" color={WOOL.charcoal} roughness={1} />
    </mesh>
  )
}
