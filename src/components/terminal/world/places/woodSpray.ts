import * as THREE from 'three'
import { FRONDS, frondRect } from './woodFrond'
import { MeshBuilder, lerp, revolve, rgb, type V3 } from './woodMesh'

/** One bough of a conifer: a flat spray of needles, ragged at the edges, with a drift of snow lying along its top */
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

/** Half width of the spray a fraction t along it */
const lens = (width: number, t: number) => width * 2.1 * t ** 0.55 * (1 - t) ** 0.7

const at3 = (f: Frame, across: number, along: number, up: number): V3 => [
  f.p.x + f.s.x * across + f.t.x * along + f.n.x * up,
  f.p.y + f.s.y * across + f.t.y * along + f.n.y * up,
  f.p.z + f.s.z * across + f.t.z * along + f.n.z * up,
]

const above = (f: Frame, up = 0.01): V3 => [f.p.x + f.n.x * up, f.p.y + f.n.y * up, f.p.z + f.n.z * up]

/**
 * A bough: a bent card painted with a frond of needles (see woodFrond.ts), its sides hanging lower than its stem like
 * a roof, with a heavy roll of snow along the top. The card's outline is cut by the painting, so it is ragged all round.
 */
export function addSpray(b: MeshBuilder, s: Spray, random: () => number): void {
  const dark = s.shade ?? 1
  const [u0, v0, u1, v1] = frondRect(Math.floor(random() * FRONDS))
  const stations = s.snow > 0 ? 4 : 3
  const half = s.width * 1.25
  const rows: number[][] = []
  for (let j = 0; j < stations; j++) {
    const t = lerp(0.03, 1, j / (stations - 1))
    const f = frameAt(s, t)
    const shade = dark * lerp(0.9, 1.7, t)
    const c: V3 = [shade, shade, shade]
    const u = lerp(u0, u1, (j / (stations - 1)) * 0.97 + 0.015)
    rows.push([
      b.vert(at3(f, -half, 0, -0.34 * half), c, undefined, [u, v0]),
      b.vert(at3(f, 0, 0, 0), c, undefined, [u, (v0 + v1) / 2]),
      b.vert(at3(f, half, 0, -0.34 * half), c, undefined, [u, v1]),
    ])
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const [a, c] = [rows[i], rows[i + 1]]
    b.quad(a[0], c[0], c[1], a[1])
    b.quad(a[1], c[1], c[2], a[2])
  }
  if (s.snow > 0) roll(b, s, random)
}

/** A heavy roll of snow along the bough: round in section and lumpy along its length, narrower than the bough so green hangs round it */
function roll(b: MeshBuilder, s: Spray, random: () => number) {
  const rows: number[][] = []
  const count = 3
  // Ends taper to nothing, so a drift lies along the bough and does not stop like a board
  const taper = [0.5, 1, 0.45]
  const section: [number, number, V3][] = [[-1, -0.3, SNOW_EDGE], [-0.62, 0.62, SNOW_TOP], [0, 1, SNOW_TOP], [0.62, 0.62, SNOW_TOP], [1, -0.3, SNOW_EDGE]]
  for (let j = 0; j < count; j++) {
    const t = lerp(0.06, 0.92, j / (count - 1))
    const f = frameAt(s, t)
    const w = lens(s.width, t) * 0.3 * taper[j] * lerp(0.75, 1.3, random()) * (0.7 + 0.3 * s.snow)
    const pillow = (0.7 + 0.5 * s.snow) * lerp(0.8, 1.25, random())
    const spine = above(f)
    rows.push(section.map(([across, up, c]) => b.vert(at3(f, across * w, 0, up * w * pillow), c, spine)))
  }
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < section.length - 1; k++) b.quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1])
}

/** A drift or mound of snow: a squat dome with an uneven rim */
export function mound(b: MeshBuilder, at: V3, r: number, h: number, wobble = 0.18, seed = 0): void {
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
    9,
    at,
    (a, ring) => 1 + wobble * Math.sin(a * 3 + seed + ring) * Math.cos(a * 2 - seed)
  )
}
