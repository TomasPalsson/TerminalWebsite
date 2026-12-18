import * as THREE from 'three'
import { smoothstep } from './terrain'
import { keep } from './strike'

/**
 * Wind-packed snow (sastrugi) as one picture that repeats without a seam, worked out once instead of in every pixel:
 * long hard backs that run downwind (along x), each rising gently to a crest and falling away at its nose.
 * Red and green hold the lean of the surface along and across the wind, blue how high it stands.
 */
export const SNOW_TILE = 256

const hash = (i: number, j: number) => {
  const h = Math.imul(Math.imul(i, 374761393) ^ Math.imul(j, 668265263), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const wrap = (v: number, n: number) => ((v % n) + n) % n
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Smooth noise, 0..1, that comes round again after `nx` bumps one way and `nz` the other */
function round(x: number, z: number, nx: number, nz: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(z)]
  const [u, v] = [smoothstep(0, 1, x - i), smoothstep(0, 1, z - j)]
  const at = (a: number, b: number) => hash(wrap(a, nx) + seed * 131, wrap(b, nz) + seed * 57)
  return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v)
}
/** The same, laid over a tile that is 1 wide: so many bumps along the wind and across it */
const bumps = (u: number, v: number, along: number, across: number, seed: number) => round(u * along, v * across, along, across, seed)

/** How high the packed snow stands at a point of the tile (both 0..1, and it repeats), 0..1 */
export function sastrugi(u: number, v: number): number {
  // Nothing in a drift is straight
  const a = u + 0.05 * (bumps(u, v, 4, 4, 1) - 0.5)
  const b = v + 0.04 * (bumps(u, v, 5, 5, 2) - 0.5)
  // Long backs with a sharp crest, a finer set riding on them
  const back = (1 - Math.abs(2 * bumps(a, b, 3, 11, 3) - 1)) ** 1.6
  const rib = (1 - Math.abs(2 * bumps(a, b, 7, 27, 4) - 1)) ** 2
  // Each back climbs downwind and falls away at its nose
  const climb = wrap(a * 5 + 1.8 * bumps(a, b, 3, 9, 5), 1)
  const nose = (0.35 + 0.65 * climb) * smoothstep(1, 0.72, climb) * smoothstep(0, 0.2, climb)
  const ripple = bumps(u, v, 14, 56, 6) * 0.1 + bumps(u, v, 64, 64, 7) * 0.03
  return Math.min(1, back * (0.3 + 0.5 * nose) + rib * 0.2 + ripple)
}

/** The tile's numbers: lean along the wind, lean across it, height, and nothing */
export function snowTilePixels(n = SNOW_TILE): Uint8Array {
  const high = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) high[j * n + i] = sastrugi(i / n, j / n)
  const at = (i: number, j: number) => high[wrap(j, n) * n + wrap(i, n)]
  const data = new Uint8Array(n * n * 4)
  // The steepest step the picture can say is a fifth of the whole height in a 256th of the tile
  const lean = (d: number) => Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, d * 5 * (n / 512))))
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    data.set([lean(at(i + 1, j) - at(i - 1, j)), lean(at(i, j + 1) - at(i, j - 1)), Math.round(at(i, j) * 255), 255], (j * n + i) * 4)
  }
  return data
}

let tile: THREE.DataTexture | null = null

/** Made the first time somebody is about to go out, and kept for every visit after */
export function snowTile(): THREE.DataTexture {
  if (tile) return tile
  tile = new THREE.DataTexture(snowTilePixels(), SNOW_TILE, SNOW_TILE, THREE.RGBAFormat)
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping
  tile.minFilter = THREE.LinearMipmapLinearFilter
  tile.magFilter = THREE.LinearFilter
  tile.generateMipmaps = true
  tile.anisotropy = 8
  tile.needsUpdate = true
  return keep(tile)
}
