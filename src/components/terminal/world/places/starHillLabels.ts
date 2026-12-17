import * as THREE from 'three'
import { MAX_GROUPS, basisOf, figureStart, place, type SkyLayout } from './starHillSky'
import { outward } from './starHillShapes'
import type { Constellation } from './starHillSkills'

/** What a label is, which decides its tint in the shader */
export const KIND = { name: 0, category: 1, star: 2 } as const

const FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
/** Pixel height of a cell, glyph size, and the cell's height in figure units, for each kind */
const STYLE = {
  [KIND.name]: { cell: 72, font: 46, units: 0.2, weight: 700 },
  [KIND.category]: { cell: 48, font: 30, units: 0.12, weight: 500 },
  [KIND.star]: { cell: 44, font: 29, units: 0.105, weight: 500 },
} as const
const ATLAS = 2048
const PAD = 10

type Spec = { text: string; kind: number; group: number; u: number; v: number; align: -1 | 0 | 1; delay: number }

/** Every piece of writing the sky carries, with where it goes in its figure's own coordinates */
function specsOf(list: readonly Constellation[], layout: SkyLayout): Spec[] {
  const out: Spec[] = []
  let first = 0
  list.slice(0, MAX_GROUPS).forEach((c, g) => {
    const start = figureStart(g) + 0.4
    out.push({ text: c.shape.name.toUpperCase(), kind: KIND.name, group: g, u: 0, v: -1.32, align: 0, delay: start })
    out.push({ text: c.category.toLowerCase(), kind: KIND.category, group: g, u: 0, v: -1.58, align: 0, delay: start + 0.2 })
    c.skills.forEach((text, i) => {
      const [u, v] = c.shape.stars[i]
      const [ox, oy] = outward(c.shape, i)
      // To one side, and a little up or down; the text hangs from its star's edge
      out.push({ text, kind: KIND.star, group: g, u: u + (ox < 0 ? -0.1 : 0.1), v: v + oy * 0.07, align: ox < 0 ? -1 : 1, delay: layout.starDelay[first + i] + 0.35 })
    })
    first += c.shape.stars.length + 16
  })
  return out
}

/** Writes each label in a cell of one canvas; returns the cells' pixel boxes in the same order */
function paint(specs: Spec[]): { canvas: HTMLCanvasElement; cells: { x: number; y: number; w: number; h: number }[] } {
  const canvas = document.createElement('canvas')
  canvas.width = ATLAS
  canvas.height = ATLAS
  const ctx = canvas.getContext('2d')
  const cells: { x: number; y: number; w: number; h: number }[] = []
  if (!ctx) return { canvas, cells: specs.map(() => ({ x: 0, y: 0, w: 1, h: 1 })) }
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  let [x, y, row] = [0, 0, 0]
  specs.forEach((spec) => {
    const s = STYLE[spec.kind as keyof typeof STYLE]
    ctx.font = `${s.weight} ${s.font}px ${FONT}`
    // Letter-spaced a little: it reads as a chart, and holds up when small
    ctx.letterSpacing = spec.kind === KIND.name ? '4px' : '1px'
    const w = Math.ceil(ctx.measureText(spec.text).width) + PAD * 2
    if (x + w > ATLAS) [x, y, row] = [0, y + row, 0]
    ctx.fillText(spec.text, x + PAD, y + s.cell / 2)
    cells.push({ x, y, w, h: s.cell })
    x += w
    row = Math.max(row, s.cell)
  })
  return { canvas, cells }
}

/** One quad per label, following the sphere, with the atlas that holds all the writing */
export function buildLabels(list: readonly Constellation[], layout: SkyLayout): { geometry: THREE.BufferGeometry; texture: THREE.CanvasTexture } {
  const specs = specsOf(list, layout)
  const { canvas, cells } = paint(specs)
  const n = specs.length
  const [pos, uv] = [new Float32Array(n * 12), new Float32Array(n * 8)]
  const [group, kind, delay] = [new Float32Array(n * 4), new Float32Array(n * 4), new Float32Array(n * 4)]
  const index = new Uint16Array(n * 6)
  const corner = new Float32Array(3)
  specs.forEach((spec, i) => {
    const s = STYLE[spec.kind as keyof typeof STYLE]
    const cell = cells[i]
    const width = (cell.w / cell.h) * s.units
    // Where the text itself starts inside the padding, so the label hugs its star
    const centre = spec.u + (spec.align * (width - (PAD * 2 * s.units) / cell.h)) / 2
    const [left, right] = [centre - width / 2, centre + width / 2]
    const [bottom, top] = [spec.v - s.units / 2, spec.v + s.units / 2]
    ;[[left, bottom, cell.x, cell.y + cell.h], [right, bottom, cell.x + cell.w, cell.y + cell.h], [right, top, cell.x + cell.w, cell.y], [left, top, cell.x, cell.y]].forEach(([u, v, px, py], k) => {
      place(basisOf(spec.group), u, v, corner, 0)
      pos.set(corner, (i * 4 + k) * 3)
      uv.set([px / ATLAS, 1 - py / ATLAS], (i * 4 + k) * 2)
      group[i * 4 + k] = spec.group
      kind[i * 4 + k] = spec.kind
      delay[i * 4 + k] = spec.delay
    })
    index.set([0, 1, 2, 0, 2, 3].map((q) => i * 4 + q), i * 6)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('aGroup', new THREE.BufferAttribute(group, 1))
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kind, 1))
  geometry.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { geometry, texture }
}
