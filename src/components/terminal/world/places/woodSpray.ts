import * as THREE from 'three'
import { HALVES, halfRect } from './woodNeedles'
import { MeshBuilder, lerp, revolve, rgb, type V3 } from './woodMesh'

/** One bough of a conifer: a spray of needles, ragged at the edges, with a drift of snow lying along its top */
export type Spray = {
  at: V3
  azimuth: number
  length: number
  /** Half width at the widest */
  width: number
  /** Slope near the trunk and how hard the tip falls away, as fractions of the length */
  rise: number
  droop: number
  roll: number
  /** 0 none, 1 heavy */
  snow: number
  /** How dark the green is, 1 as usual */
  shade?: number
}

const SNOW_TOP = rgb('#e8f0fa')
const SNOW_EDGE = rgb('#bccde4')

type Frame = { p: THREE.Vector3; t: THREE.Vector3; s: THREE.Vector3; n: THREE.Vector3 }

function frameAt(s: Spray, t: number): Frame {
  const dir = new THREE.Vector3(Math.cos(s.azimuth), 0, Math.sin(s.azimuth))
  const p = new THREE.Vector3(...s.at).addScaledVector(dir, s.length * t)
  p.y += s.length * (s.rise * t - s.droop * t * t)
  const tan = dir.clone().multiplyScalar(s.length)
  tan.y = s.length * (s.rise - 2 * s.droop * t)
  tan.normalize()
  const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize().applyAxisAngle(tan, s.roll)
  return { p, t: tan, s: side, n: new THREE.Vector3().crossVectors(side, tan).normalize() }
}

/** The card follows the outline of the bough in the picture: how far along, and how wide there as a share of the full width */
const OUTLINE: [number, number][] = [[0, 0.3], [0.3, 0.82], [0.66, 0.92], [1, 0.42]]
/** The same for a short bough, which bends too little to need as many folds */
const SHORT: [number, number][] = [[0, 0.3], [0.45, 0.9], [1, 0.42]]
/** And for one seen from far off, a single fold: the picture cuts its outline */
const FLAT: [number, number][] = [[0, 0.5], [1, 0.72]]

/** How much is made of a thing: all of it, a lighter one for the middle distance, the lightest for far off, and a sparser one yet for a slow device */
export type Detail = 0 | 1 | 2 | 3

const at3 = (f: Frame, across: number, along: number, up: number): V3 => [
  f.p.x + f.s.x * across + f.t.x * along + f.n.x * up,
  f.p.y + f.s.y * across + f.t.y * along + f.n.y * up,
  f.p.z + f.s.z * across + f.t.z * along + f.n.z * up,
]

const above = (f: Frame, up = 0.01): V3 => [f.p.x + f.n.x * up, f.p.y + f.n.y * up, f.p.z + f.n.z * up]

/**
 * A bough: a bent card showing scanned needles (see woodNeedles.ts), its sides hanging lower than its stem like a roof,
 * with a heavy pad of snow along the top. Each side of the stem takes its own half from the picture, so no two boughs
 * need be alike, and the card's outline is cut by the picture, so it is ragged all round.
 */
export function addSpray(b: MeshBuilder, s: Spray, random: () => number, detail: Detail = 0): void {
  const dark = s.shade ?? 1
  const sides = [halfRect(Math.floor(random() * HALVES)), halfRect(Math.floor(random() * HALVES))]
  const rows: number[][] = []
  const outline = detail >= 2 ? FLAT : detail === 1 || s.length < 1.1 ? SHORT : OUTLINE
  outline.forEach(([t, wide]) => {
    const f = frameAt(s, lerp(0.03, 1, t))
    const shade = dark * lerp(0.6, 1.1, t)
    // The scan is of a fir in daylight; spruce at night is cooler
    const c: V3 = [shade * 0.8, shade, shade * 0.93]
    const [left, right] = sides.map((half) => lerp(half.u0, half.u1, t))
    const [edgeL, edgeR] = sides.map((half) => lerp(half.stem, half.edge, wide))
    rows.push([
      b.vert(at3(f, -s.width * wide, 0, -0.44 * s.width * wide), c, undefined, [left, edgeL]),
      b.vert(at3(f, 0, 0, 0), c, undefined, [left, sides[0].stem]),
      b.vert(at3(f, 0, 0, 0), c, undefined, [right, sides[1].stem]),
      b.vert(at3(f, s.width * wide, 0, -0.44 * s.width * wide), c, undefined, [right, edgeR]),
    ])
  })
  // Wound so the front of the card is its upper side: the shader lays snow on what faces up
  for (let i = 0; i < rows.length - 1; i++) {
    const [a, c] = [rows[i], rows[i + 1]]
    b.quad(a[0], a[1], c[1], c[0])
    b.quad(a[2], a[3], c[3], c[2])
  }
  if (s.snow > 0) pad(b, s, random, detail)
}

/** Pillows of snow lying on the bough: low domes, longer than wide, the first where the bough is broadest and a smaller one further out */
function pad(b: MeshBuilder, s: Spray, random: () => number, detail: Detail) {
  const sides = detail ? 4 : 5
  for (const [t, size] of [[0.36, 1], [0.68, 0.62]]) {
    if (size < 1 && (detail > 0 || s.length < 1.5 || random() < 0.35)) continue
    const f = frameAt(s, t + (random() - 0.5) * 0.1)
    // One tent stands in for the pillows of the boughs that are left out beside it
    const wide = s.width * 0.42 * size * lerp(0.8, 1.2, random()) * (0.65 + 0.35 * s.snow) * (detail ? 1.25 : 1)
    const long = Math.max(wide, s.length * 0.2 * size * lerp(0.8, 1.2, random()) * [1, 1.8, 2.4, 2.6][detail])
    const high = wide * (0.32 + 0.2 * s.snow) * lerp(0.8, 1.25, random())
    const spine = above(f)
    const turn = random() * 6.28
    const ring = (k: number, up: number, c: V3) =>
      Array.from({ length: sides }, (_, i) => {
        const a = turn + (i / sides) * Math.PI * 2
        const lump = k * lerp(0.82, 1.15, random())
        return b.vert(at3(f, Math.sin(a) * wide * lump, Math.cos(a) * long * lump, up * high), c, spine)
      })
    const rim = ring(1, -0.3, SNOW_EDGE)
    // From far off a pillow is a low tent
    const shoulder = detail ? rim : ring(0.62, 0.62, SNOW_TOP)
    const top = b.vert(at3(f, 0, 0, high), SNOW_TOP, spine)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      if (!detail) b.quad(rim[j], rim[i], shoulder[i], shoulder[j])
      b.tri(shoulder[j], shoulder[i], top)
    }
  }
}

/** A drift or mound of snow: a squat dome with an uneven rim */
export function mound(b: MeshBuilder, at: V3, r: number, h: number, wobble = 0.18, seed = 0, sides = 9): void {
  const top = rgb('#e6eef9')
  const rim = rgb('#b9c9df')
  revolve(
    b,
    [
      { r: r * 1.0, y: -h * 0.2, c: rim },
      { r: r * 0.96, y: h * 0.18, c: rim },
      { r: r * 0.74, y: h * 0.62, c: top },
      { r: r * 0.36, y: h * 0.94, c: top },
      { r: 0, y: h, c: top },
    ],
    sides,
    at,
    (a, ring) => 1 + wobble * Math.sin(a * 3 + seed + ring) * Math.cos(a * 2 - seed)
  )
}
