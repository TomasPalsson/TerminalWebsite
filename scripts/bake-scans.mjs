// node scripts/bake-scans.mjs <folder with downloads> [name ...] : packs scanned surfaces for the world outside.
// Red and green hold the normal's lean, blue how light the surface is around its own average, so one picture does for both.
// Sources (CC0, polyhaven.com, 1k): <asset>-diffuse.jpg and <asset>-nor_gl.png
import { spawnSync } from 'node:child_process'

const SCANS = { snow: 'snow_02', rock: 'dark_rock_02', wood: 'rough_wood', bark: 'pine_bark', hay: 'reed_roof_04', turf: 'grass_ground', shore: 'low_tide_rocks' }
/**
 * The farm's own two are seen from close by only on small things, so they are packed smaller. Bark is laid on at
 * 0.55 m a copy (scans.ts), far finer than the others: half the size still gives a pixel for every millimetre.
 * The shore is the shingle of the beach (landShader.ts), a strip a few metres wide that nobody kneels on
 */
const SMALL = { hay: 640, turf: 512, bark: 512, shore: 512 }
const [folder, ...only] = process.argv.slice(2)

const read = (file, format, SIZE) => {
  const { stdout, status, stderr } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${SIZE}:${SIZE}`, '-f', 'rawvideo', '-pix_fmt', format, '-'], { maxBuffer: 1 << 28 })
  if (status !== 0) throw new Error(String(stderr))
  return stdout
}

for (const [name, asset] of Object.entries(SCANS).filter(([name]) => !only.length || only.includes(name))) {
  const SIZE = SMALL[name] ?? 1024
  const light = read(`${folder}/${asset}-diffuse.jpg`, 'gray', SIZE)
  const normal = read(`${folder}/${asset}-nor_gl.png`, 'rgb24', SIZE)
  const mean = light.reduce((sum, v) => sum + v, 0) / light.length
  const spread = Math.sqrt(light.reduce((sum, v) => sum + (v - mean) ** 2, 0) / light.length) || 1
  const out = Buffer.alloc(SIZE * SIZE * 3)
  for (let i = 0; i < light.length; i++) {
    out[i * 3] = normal[i * 3]
    out[i * 3 + 1] = normal[i * 3 + 1]
    out[i * 3 + 2] = Math.min(255, Math.max(0, 128 + ((light[i] - mean) / spread) * 42))
  }
  const path = new URL(`../public/textures/scan-${name}.webp`, import.meta.url).pathname
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${SIZE}x${SIZE}`, '-i', '-', '-c:v', 'libwebp', '-quality', '82', path], { input: out })
  if (status !== 0) throw new Error(String(stderr))
  console.log(name, asset, 'mean', mean.toFixed(0), 'spread', spread.toFixed(0))
}

// What was baked is asked for by an address that carries its bytes' version: bring the table up to date
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
