import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { MeshBuilder, lerp, mixRgb, noise3, revolve, rgb, snowOnTop, sweep, type V3 } from './woodMesh'

const ROCKS = [rgb('#26282d'), rgb('#33353b'), rgb('#2c2e32'), rgb('#3a3a3c')]
const MOSS = rgb('#2c3a2c')
const BARK = rgb('#2d2119')
const BARK_LIGHT = rgb('#4b382a')
const GREY_WOOD = rgb('#6b655e')
const GREY_DARK = rgb('#3d3935')
const CUT = [rgb('#b08d62'), rgb('#8d6d49')]

/** A boulder: a lumpy ball squashed to size, sunk flat at the bottom, with a cap of snow on whatever faces up */
export function boulderGeometry(seed: number, w: number, h: number, d: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const ball = new THREE.IcosahedronGeometry(1, 3)
  ball.deleteAttribute('normal')
  ball.deleteAttribute('uv')
  const g = mergeVertices(ball)
  const { position } = g.attributes
  const tone = ROCKS[Math.floor(random() * ROCKS.length)]
  const colors = new Float32Array(position.count * 3)
  const off = random() * 50
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const lump = 1 + 0.32 * (noise3(x * 1.4 + off, y * 1.4, z * 1.4) - 0.5) + 0.12 * (noise3(x * 4 + off, y * 4, z * 4) - 0.5)
    position.setXYZ(i, x * lump * w, Math.max(y * lump, -0.5) * h, z * lump * d)
    const speck = noise3(x * 6 + off, y * 6, z * 6)
    colors.set(mixRgb(mixRgb(tone, MOSS, y < 0 ? 0.25 * speck : 0), ROCKS[1], speck * 0.3), i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return snowOnTop(g, 0.3, 0.05 + 0.04 * h, off)
}

/** End of a log: pale wood with the rings showing, turned to face along x */
function endGrain(b: MeshBuilder, x: number, cy: number, cz: number, r: number, facing: 1 | -1) {
  const fractions = [0.97, 0.74, 0.5, 0.26]
  const sides = 10
  const rings = fractions.map((f, i) =>
    Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2
      return b.vert([x, cy + Math.sin(a) * r * f, cz + Math.cos(a) * r * f], i === 0 ? BARK_LIGHT : CUT[i % 2])
    })
  )
  const middle = b.vert([x, cy, cz], CUT[0])
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides
      if (facing > 0) b.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2])
      else b.quad(rings[i][k2], rings[i + 1][k2], rings[i + 1][k], rings[i][k])
    }
  const last = rings[rings.length - 1]
  for (let k = 0; k < sides; k++) {
    const k2 = (k + 1) % sides
    if (facing > 0) b.tri(last[k], middle, last[k2])
    else b.tri(last[k2], middle, last[k])
  }
}

/** A fallen trunk lying along x, centred, its underside at y = 0; snow along its back */
export function logGeometry(seed: number, length: number, radius: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const b = new MeshBuilder()
  const n = 7
  const bow = (random() - 0.5) * 0.25
  const pts = Array.from({ length: n }, (_, i): V3 => {
    const t = i / (n - 1)
    return [(t - 0.5) * length, radius * 0.8 + Math.sin(t * Math.PI) * 0.04, bow * Math.sin(t * Math.PI)]
  })
  const radii = pts.map((_, i) => radius * lerp(0.96, 1.04, (i % 2) * 0.5 + random() * 0.3) * (1 + (i === 0 ? 0.05 : 0)))
  const tones = Array.from({ length: n * 10 }, () => random())
  sweep(b, pts, radii, 10, (i, k) => mixRgb(BARK, BARK_LIGHT, tones[i * 10 + k] * 0.8))
  endGrain(b, pts[0][0], pts[0][1], pts[0][2], radii[0], -1)
  endGrain(b, pts[n - 1][0], pts[n - 1][1], pts[n - 1][2], radii[n - 1], 1)
  for (let s = 0; s < 3; s++) {
    // Snapped-off branch stubs
    const at = pts[1 + Math.floor(random() * (n - 2))]
    const a = random() * Math.PI * 2
    const dir: V3 = [Math.cos(a) * 0.4, 0.8, Math.sin(a) * 0.4]
    sweep(b, [[at[0], at[1], at[2]], [at[0] + dir[0] * 0.2, at[1] + dir[1] * 0.2, at[2] + dir[2] * 0.2], [at[0] + dir[0] * 0.38, at[1] + dir[1] * 0.38, at[2] + dir[2] * 0.38]], [radius * 0.22, radius * 0.17, radius * 0.1], 5, () => BARK_LIGHT)
  }
  return snowOnTop(b.build(), 0.4, 0.045, seed)
}

/** A stump from a tree long gone: its top wears snow, with the cut wood showing here and there */
export function stumpGeometry(seed: number, radius: number, height: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const b = new MeshBuilder()
  const [a, c] = [random() * 6, random() * 6]
  const top = height
  revolve(
    b,
    [
      { r: radius * 1.4, y: -0.15, c: BARK },
      { r: radius * 1.18, y: top * 0.1, c: BARK_LIGHT },
      { r: radius, y: top * 0.5, c: BARK },
      { r: radius * 0.95, y: top * 0.97, c: BARK_LIGHT },
      { r: radius * 0.86, y: top, c: CUT[0] },
      { r: radius * 0.62, y: top + 0.012, c: CUT[1] },
      { r: radius * 0.38, y: top + 0.016, c: CUT[0] },
      { r: radius * 0.16, y: top + 0.02, c: CUT[1] },
      { r: 0, y: top + 0.02, c: CUT[0] },
    ],
    12,
    [0, 0, 0],
    (ang, ring) => 1 + 0.14 * Math.sin(ang * 3 + a) * (ring < 4 ? 1 : 0.4) + 0.06 * Math.sin(ang * 7 + c)
  )
  return snowOnTop(b.build(), 0.62, 0.06, seed)
}

/** Where a dead spruce's long limb leaves it, and where an owl sits on it (local space, limb along +x) */
const LIMB_Y = 3.6
const LIMB_LEN = 1.9
const limbAt = (t: number): V3 => [0.1 + LIMB_LEN * t, LIMB_Y + 0.5 * t - 0.35 * t * t, 0.06 * Math.sin(t * 4)]
export const SNAG_PERCH: V3 = [limbAt(0.7)[0], limbAt(0.7)[1] - 0.005, limbAt(0.7)[2]]
export const SNAG_HEIGHT = 5.4

/** A dead trunk with broken limbs and one long bare one to sit on, a woodpecker's hole in it */
export function snagGeometry(seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const b = new MeshBuilder()
  const ys = [-0.3, 0, 0.8, 1.8, 2.8, 3.8, 4.7, SNAG_HEIGHT - 0.1, SNAG_HEIGHT + 0.25]
  const radii = ys.map((y) => lerp(0.3, 0.07, Math.max(0, y / SNAG_HEIGHT) ** 0.85) * (y < 0.2 ? 1.3 : 1))
  const tones = Array.from({ length: ys.length * 8 }, () => random())
  sweep(b, ys.map((y): V3 => [0.04 * Math.sin(y * 0.9), y, 0.03 * Math.cos(y)]), radii, 8, (i, k) => mixRgb(GREY_WOOD, GREY_DARK, tones[i * 8 + k] * 0.9))
  const limb = Array.from({ length: 5 }, (_, i) => limbAt(i / 4))
  sweep(b, limb, limb.map((_, i) => lerp(0.075, 0.02, i / 4)), 6, (i, k) => mixRgb(GREY_WOOD, GREY_DARK, ((i * 3 + k * 5) % 7) / 9))
  for (let s = 0; s < 6; s++) {
    // Stubs of limbs that broke long ago
    const y = lerp(0.9, 5, (s + random() * 0.5) / 6)
    const a = random() * Math.PI * 2 + 1.2
    const len = lerp(0.3, 0.7, random())
    const dir: V3 = [Math.cos(a), lerp(0.2, 0.7, random()), Math.sin(a)]
    const from: V3 = [Math.cos(a) * 0.1, y, Math.sin(a) * 0.1]
    const to: V3 = [from[0] + dir[0] * len, from[1] + dir[1] * len, from[2] + dir[2] * len]
    sweep(b, [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], [0.05, 0.036, 0.022], 5, () => GREY_WOOD)
  }
  const hole = (a: number, dy: number) => b.vert([Math.cos(a) * 0.19, 2.35 + dy, Math.sin(a) * 0.19 + 0.0], rgb('#080706'))
  b.quad(hole(-0.5, 0), hole(-0.25, 0.1), hole(0, 0), hole(-0.25, -0.12))
  return snowOnTop(b.build(), 0.5, 0.05, seed)
}
