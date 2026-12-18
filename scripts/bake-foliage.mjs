// node scripts/bake-foliage.mjs <folder with downloads> : builds the needles of the wood's conifers from scanned twigs.
// Source (CC0, polyhaven.com): the twig atlas of fir_tree_01 at 2k, as <folder>/fir_tree_01/textures/twig_diff_2k.jpg
// and twig_alpha_2k.png (api.polyhaven.com/files/fir_tree_01 lists them as twig_diff and twig_alpha).
// A scanned twig is a hand long and a bough is two metres, so each half of a bough is laid out here from a few hundred
// twigs: a stem, branchlets leaving it, twigs along those. The picture holds two such halves, stems back to back along
// its middle, and a white patch in the bottom right corner for everything on a tree that is not needles.
import sharp from 'sharp'

const SIZE = 1024
const HALF = SIZE / 2
/** Where the twigs are in the source atlas, as fractions: left, top, right, bottom */
const TWIGS = [[0.19, 0.04, 0.435, 0.32], [0.65, 0.03, 0.95, 0.38], [0.3, 0.4, 0.648, 0.785], [0.632, 0.45, 0.96, 0.84], [0.485, 0.25, 0.64, 0.4]]
const folder = process.argv[2]

function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const raw = async (file, channels) => {
  const { data, info } = await sharp(file).toColourspace(channels === 1 ? 'b-w' : 'srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

/** The largest joined-up patch of a box of the alpha picture: the twig itself, without its neighbours' tips */
function patchOf(alpha, [l, t, r, b]) {
  const [x0, y0, x1, y1] = [l * alpha.width, t * alpha.height, r * alpha.width, b * alpha.height].map(Math.round)
  const [w, h] = [x1 - x0, y1 - y0]
  const label = new Int32Array(w * h)
  const sizes = [0]
  for (let start = 0; start < w * h; start++) {
    if (label[start] || alpha.data[(y0 + Math.floor(start / w)) * alpha.width + x0 + (start % w)] < 60) continue
    const id = sizes.length
    const stack = [start]
    label[start] = id
    let size = 0
    while (stack.length) {
      const at = stack.pop()
      size++
      const [x, y] = [at % w, Math.floor(at / w)]
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const [nx, ny] = [x + dx, y + dy]
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || label[ny * w + nx]) continue
        if (alpha.data[(y0 + ny) * alpha.width + x0 + nx] < 60) continue
        label[ny * w + nx] = id
        stack.push(ny * w + nx)
      }
    }
    sizes.push(size)
  }
  const best = sizes.indexOf(Math.max(...sizes))
  return { x0, y0, w, h, inside: (x, y) => label[y * w + x] === best }
}

/** A twig cut out, colour times alpha, with smaller copies of itself for drawing it small. Its foot is at `base`. */
function twigOf(colour, alpha, box) {
  const patch = patchOf(alpha, box)
  let [top, bottom] = [patch.h, 0]
  for (let y = 0; y < patch.h; y++) for (let x = 0; x < patch.w; x++) if (patch.inside(x, y)) [top, bottom] = [Math.min(top, y), Math.max(bottom, y)]
  const h = bottom - top + 1
  const first = new Float32Array(patch.w * h * 4)
  let [footX, footN] = [0, 0]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < patch.w; x++) {
      if (!patch.inside(x, y + top)) continue
      const from = (patch.y0 + top + y) * alpha.width + patch.x0 + x
      const a = alpha.data[from] / 255
      first.set([colour.data[from * 3] * a, colour.data[from * 3 + 1] * a, colour.data[from * 3 + 2] * a, a], (y * patch.w + x) * 4)
      if (y > h * 0.97) [footX, footN] = [footX + x * a, footN + a]
    }
  const levels = [{ data: first, w: patch.w, h }]
  while (levels.at(-1).w > 8 && levels.at(-1).h > 8) levels.push(halved(levels.at(-1)))
  return { levels, base: footX / footN / patch.w }
}

function halved({ data, w, h }) {
  const [w2, h2] = [w >> 1, h >> 1]
  const out = new Float32Array(w2 * h2 * 4)
  for (let y = 0; y < h2; y++)
    for (let x = 0; x < w2; x++)
      for (let c = 0; c < 4; c++) out[(y * w2 + x) * 4 + c] = (data[(y * 2 * w + x * 2) * 4 + c] + data[(y * 2 * w + x * 2 + 1) * 4 + c] + data[((y * 2 + 1) * w + x * 2) * 4 + c] + data[((y * 2 + 1) * w + x * 2 + 1) * 4 + c]) / 4
  return { data: out, w: w2, h: h2 }
}

/** One half of a bough being painted: x along the stem, y out from it, colour times alpha */
class Canvas {
  data = new Float32Array(SIZE * HALF * 4)

  over(x, y, r, g, b, a) {
    if (x < 0 || y < 0 || x >= SIZE || y >= HALF || a <= 0) return
    const i = (y * SIZE + x) * 4
    const keep = 1 - a
    this.data[i] = r + this.data[i] * keep
    this.data[i + 1] = g + this.data[i + 1] * keep
    this.data[i + 2] = b + this.data[i + 2] * keep
    this.data[i + 3] = a + this.data[i + 3] * keep
  }

  /** A twig with its foot at (x, y), reaching `length` pixels towards `angle` */
  twig(twig, x, y, angle, length, tint) {
    const level = twig.levels[Math.min(twig.levels.length - 1, Math.max(0, Math.round(Math.log2(twig.levels[0].h / length))))]
    const scale = level.h / length
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const reach = length * 1.1
    for (let py = Math.floor(y - reach); py <= y + reach; py++)
      for (let px = Math.floor(x - reach); px <= x + reach; px++) {
        const [dx, dy] = [px + 0.5 - x, py + 0.5 - y]
        const [along, across] = [dx * c + dy * s, -dx * s + dy * c]
        const [u, v] = [twig.base * level.w + across * scale - 0.5, level.h - along * scale - 0.5]
        const [iu, iv] = [Math.floor(u), Math.floor(v)]
        if (iu < 0 || iv < 0 || iu >= level.w - 1 || iv >= level.h - 1) continue
        const [fu, fv] = [u - iu, v - iv]
        const at = (iv * level.w + iu) * 4
        const mix = (k) => (level.data[at + k] * (1 - fu) + level.data[at + 4 + k] * fu) * (1 - fv) + (level.data[at + level.w * 4 + k] * (1 - fu) + level.data[at + level.w * 4 + 4 + k] * fu) * fv
        // Needles are thinner than a pixel at this size: thickened, or the alpha test would eat them
        const a = Math.min(1, mix(3) * 1.9)
        const gain = (a / Math.max(mix(3), 1e-4)) * tint
        this.over(px, py, mix(0) * gain, mix(1) * gain, mix(2) * gain, a)
      }
  }

  /** Bare wood from one point to another */
  stick(x0, y0, x1, y1, w0, w1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0))
    for (let i = 0; i <= steps; i++) {
      const k = i / steps
      const [x, y, w] = [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, w0 + (w1 - w0) * k]
      for (let py = Math.floor(y - w); py <= y + w; py++) for (let px = Math.floor(x - w); px <= x + w; px++) if (Math.hypot(px + 0.5 - x, py + 0.5 - y) <= w) this.over(px, py, 46, 34, 26, 1)
    }
  }
}

/** Half a bough: branchlets leave the stem leaning forward, long in the middle and short at both ends, twigs all along them */
function halfBough(twigs, seed) {
  const random = seeded(seed)
  const between = (lo, hi) => lo + (hi - lo) * random()
  const canvas = new Canvas()
  const jobs = []
  const put = (x, y, angle, length) => jobs.push({ x, y, angle, length, twig: twigs[Math.floor(random() * twigs.length)], tint: between(0.62, 1.05), order: random() })
  const count = 14
  canvas.stick(0, 0, SIZE - 60, 0, 6, 2)
  for (let i = 0; i < count; i++) {
    const t = ((i + between(0.25, 0.75)) / count) * 0.92
    const x = t * SIZE
    const lean = between(0.72, 0.98) - 0.25 * t
    const length = Math.min(1250 * t ** 0.55 * (1 - t) ** 0.85 * between(0.8, 1.05), (SIZE - 120 - x) / Math.cos(lean), (HALF - 95) / Math.sin(lean))
    const [c, s] = [Math.cos(lean), Math.sin(lean)]
    canvas.stick(x, 0, x + c * length, s * length, 3, 1.2)
    for (let d = length * 0.12 + 12; d < length; d += between(26, 40))
      for (const side of [-1, 1]) put(x + c * d, s * d, lean + side * between(0.55, 1.0), between(70, 120) * (1 - 0.35 * (d / length)))
    put(x + c * (length - 20), s * (length - 20), lean + between(-0.15, 0.15), between(95, 125))
  }
  for (let x = 90; x < SIZE - 150; x += between(30, 55)) put(x, 0, between(0.7, 1.1), between(60, 95))
  put(SIZE - 140, 0, 0.1, 125)
  jobs.sort((a, b) => a.order - b.order).forEach((j) => canvas.twig(j.twig, j.x, j.y, j.angle, j.length, j.tint))
  return canvas.data
}

const colour = await raw(`${folder}/fir_tree_01/textures/twig_diff_2k.jpg`, 3)
const alpha = await raw(`${folder}/fir_tree_01/textures/twig_alpha_2k.png`, 1)
const twigs = TWIGS.map((box) => twigOf(colour, alpha, box))
const halves = [halfBough(twigs, 7), halfBough(twigs, 19)]

// Clear pixels keep the needles' own average colour, so nothing dark or light creeps in at the edges when seen small
const mean = [0, 0, 0, 0]
halves.forEach((half) => half.forEach((v, i) => (mean[i % 4] += v)))
const out = Buffer.alloc(SIZE * SIZE * 4)
let covered = 0
for (let y = 0; y < SIZE; y++)
  for (let x = 0; x < SIZE; x++) {
    // The upper half has its stem along its bottom row, the lower half along its top row
    const [half, row] = y < HALF ? [halves[0], HALF - 1 - y] : [halves[1], y - HALF]
    const a = half[(row * SIZE + x) * 4 + 3]
    for (let c = 0; c < 3; c++) out[(y * SIZE + x) * 4 + c] = Math.min(255, a > 0.004 ? half[(row * SIZE + x) * 4 + c] / a : mean[c] / mean[3])
    out[(y * SIZE + x) * 4 + 3] = Math.round(a * 255)
    covered += a
  }
for (let y = SIZE - 16; y < SIZE; y++) for (let x = SIZE - 16; x < SIZE; x++) out.fill(255, (y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4)

const path = new URL('../public/textures/scan-needles.webp', import.meta.url).pathname
const info = await sharp(out, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ quality: 80, alphaQuality: 70, effort: 6 }).toFile(path)
console.log('needles', `${(info.size / 1024).toFixed(0)} kB`, 'covered', (covered / SIZE / SIZE).toFixed(2), 'mean colour', mean.slice(0, 3).map((v) => (v / mean[3]).toFixed(0)).join(' '))

// What was baked is asked for by an address that carries its bytes' version: bring the table up to date
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
