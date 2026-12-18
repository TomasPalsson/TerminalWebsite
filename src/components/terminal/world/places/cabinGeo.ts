import * as THREE from 'three'
import { noise2 } from '../terrain'

export type Vec3 = [number, number, number]

/** Flat-shaded prism over a footprint, from y0 up to a (possibly slanted) top plane. The underside is never seen. */
export function prism(foot: [number, number][], y0: number, top: (x: number, z: number) => number): THREE.BufferGeometry {
  const area = foot.reduce((sum, [x, z], i) => sum + x * foot[(i + 1) % foot.length][1] - foot[(i + 1) % foot.length][0] * z, 0)
  const ring = area > 0 ? [...foot].reverse() : foot
  const lo = ring.map(([x, z]): Vec3 => [x, y0, z])
  const hi = ring.map(([x, z]): Vec3 => [x, top(x, z), z])
  const out: number[] = []
  const tri = (a: Vec3, b: Vec3, c: Vec3) => out.push(...a, ...b, ...c)
  ring.forEach((_, i) => {
    const j = (i + 1) % ring.length
    tri(lo[i], lo[j], hi[j])
    tri(lo[i], hi[j], hi[i])
  })
  for (let i = 1; i < ring.length - 1; i++) tri(hi[0], hi[i], hi[i + 1])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  g.computeVertexNormals()
  return g
}

/** A board with its front edges planed off: the joints between them then catch the light */
export function board(w: number, h: number, t: number, slope = 0): THREE.BufferGeometry {
  const c = Math.min(0.014, w / 5)
  const foot: [number, number][] = [[-w / 2, -t], [w / 2, -t], [w / 2, -c], [w / 2 - c, 0], [-w / 2 + c, 0], [-w / 2, -c]]
  return prism(foot, -h / 2, (x) => h / 2 + slope * x)
}

/** A lump of snow lying on a surface: flat underneath, a rounded dome above, rim swelling like something that has settled */
export function pillow(w: number, d: number, h: number, seed = 0, edge = 3, steps = 14): THREE.BufferGeometry {
  const pos: number[] = []
  const index: number[] = []
  const row = steps + 1
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const [u, v] = [Math.sin((i / steps - 0.5) * Math.PI), Math.sin((j / steps - 0.5) * Math.PI)]
      const q = (Math.abs(u) ** edge + Math.abs(v) ** edge) ** (1 / edge)
      const k = Math.max(1, q)
      const [x, z] = [(u / k) * (w / 2), (v / k) * (d / 2)]
      const lumps = 0.8 + 0.4 * noise2(x * 3.1 + seed * 7.3, z * 3.1 - seed * 2.1)
      pos.push(x, h * Math.max(0, 1 - Math.min(1, q) ** 2) ** 0.55 * lumps, z)
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      const a = i * row + j
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/**
 * Snow the wind has packed against a wall: the wall runs along x at z = 0, the bank is highest there and runs out
 * thin towards +z, its crest wandering and its two ends tapering away
 */
export function drift(len: number, reach: number, h: number, seed = 0, along = 40, across = 9): THREE.BufferGeometry {
  const pos: number[] = []
  const index: number[] = []
  const row = across + 1
  for (let i = 0; i <= along; i++) {
    const x = (i / along - 0.5) * len
    const ends = Math.sin((i / along) * Math.PI) ** 0.55
    const crest = h * ends * (0.62 + 0.76 * noise2(x * 0.8 + seed * 3.7, seed * 1.3))
    const out = reach * (0.35 + 0.65 * ends) * (0.75 + 0.5 * noise2(x * 0.6 - seed, seed * 5.1 + 4))
    for (let j = 0; j <= across; j++) {
      const v = j / across
      // Scooped: steep under the wall, a long thin toe, and the wind's ripples across it
      const ripple = 1 + 0.16 * (noise2(x * 2.6 + seed, v * 4 + seed) - 0.5) * 2 * Math.sin(v * Math.PI)
      pos.push(x, crest * (1 - v) ** 1.7 * ripple, v * out)
    }
  }
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const k = i * row + j
      index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Roofing sheet with ridges running along z, from z = 0 to `dir * length` */
export function corrugated(width: number, length: number, dir: 1 | -1, pitch = 0.076, depth = 0.016): THREE.BufferGeometry {
  const cols = Math.round(width / pitch) * 3
  const pos: number[] = []
  const index: number[] = []
  for (let i = 0; i <= cols; i++) {
    const x = (i / cols - 0.5) * width
    const y = Math.sin((x / pitch) * Math.PI * 2) * depth
    pos.push(x, y, 0, x, y, dir * length)
  }
  for (let i = 0; i < cols; i++) {
    const a = i * 2
    const [b, c, d] = [a + 1, a + 2, a + 3]
    if (dir > 0) index.push(a, b, c, b, d, c)
    else index.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A cord hung between two points, sagging by `sag` in the middle */
export function sagging(a: Vec3, b: Vec3, sag: number, at: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at - sag * (1 - (2 * at - 1) ** 2), a[2] + (b[2] - a[2]) * at]
}
