import * as THREE from 'three'

type Bounds = { min: [number, number, number]; max: [number, number, number] }

/** Distance to a surface: negative inside, positive outside */
export type Sdf = (x: number, y: number, z: number) => number

const CORNERS = Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1])
const EDGES = CORNERS.flatMap((_, a) => [1, 2, 4].filter((bit) => !(a & bit)).map((bit) => [a, a | bit]))

const BLOCK = 4
/** How far past a block's corner the surface must be before the block is skipped. ponytail: assumes the field
 * never changes faster than twice the true distance; the test checks every field that is skinned today. */
const MARGIN = 2

/**
 * Distance at every grid point, x running fastest. Asked once at the middle of each 4x4x4 block first: a block far
 * from the surface takes that one answer everywhere (right side, wrong size, and only the side is ever read there).
 */
export function sample(sdf: Sdf, { min }: Bounds, [nx, ny, nz]: number[], cell: number): Float32Array {
  const field = new Float32Array(nx * ny * nz)
  const reach = MARGIN * Math.sqrt(3) * ((BLOCK - 1) / 2) * cell
  const at = (x: number, y: number, z: number) => sdf(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell)
  for (let bz = 0; bz < nz; bz += BLOCK)
    for (let by = 0; by < ny; by += BLOCK)
      for (let bx = 0; bx < nx; bx += BLOCK) {
        const [ex, ey, ez] = [Math.min(bx + BLOCK, nx), Math.min(by + BLOCK, ny), Math.min(bz + BLOCK, nz)]
        const middle = at((bx + ex - 1) / 2, (by + ey - 1) / 2, (bz + ez - 1) / 2)
        const far = Math.abs(middle) > reach
        for (let z = bz; z < ez; z++)
          for (let y = by; y < ey; y++)
            for (let x = bx; x < ex; x++) field[x + nx * (y + ny * z)] = far ? middle : at(x, y, z)
      }
  return field
}

/** Average of where the surface crosses this cell's edges, or null when it does not */
function cellVertex(values: number[]): [number, number, number] | null {
  const sum = [0, 0, 0]
  let count = 0
  for (const [a, b] of EDGES) {
    if (values[a] < 0 === values[b] < 0) continue
    const t = values[a] / (values[a] - values[b])
    for (let k = 0; k < 3; k++) sum[k] += CORNERS[a][k] + (CORNERS[b][k] - CORNERS[a][k]) * t
    count++
  }
  return count ? [sum[0] / count, sum[1] / count, sum[2] / count] : null
}

/** Smooth normals straight from the distance field's slope */
function addNormals(geometry: THREE.BufferGeometry, sdf: Sdf) {
  const p = geometry.attributes.position
  const normals = new Float32Array(p.count * 3)
  const e = 0.002
  const n = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    n.set(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)).normalize()
    n.toArray(normals, i * 3)
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
}

/** Skins a distance field with one vertex per crossed cell (naive surface nets) */
export function skin(sdf: Sdf, bounds: Bounds, cell: number): THREE.BufferGeometry {
  const size = bounds.min.map((lo, k) => Math.ceil((bounds.max[k] - lo) / cell) + 1)
  const [nx, ny, nz] = size
  const step = [1, nx, nx * ny]
  const field = sample(sdf, bounds, size, cell)
  const vertexOf = new Int32Array(field.length).fill(-1)
  const positions: number[] = []
  const index: number[] = []
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        const at = x + y * step[1] + z * step[2]
        const v = cellVertex(CORNERS.map(([i, j, k]) => field[at + i + j * step[1] + k * step[2]]))
        if (!v) continue
        vertexOf[at] = positions.length / 3
        positions.push(bounds.min[0] + (x + v[0]) * cell, bounds.min[1] + (y + v[1]) * cell, bounds.min[2] + (z + v[2]) * cell)
        const here = [x, y, z]
        // A quad around each edge leaving this corner that crosses the surface
        for (let k = 0; k < 3; k++) {
          const [u, w] = [(k + 1) % 3, (k + 2) % 3]
          const inside = field[at] < 0
          if (here[u] === 0 || here[w] === 0 || inside === field[at + step[k]] < 0) continue
          const [a, b, c, d] = [at, at - step[u], at - step[u] - step[w], at - step[w]].map((i) => vertexOf[i])
          index.push(...(inside ? [a, b, c, a, c, d] : [a, c, b, a, d, c]))
        }
      }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  addNormals(geometry, sdf)
  return geometry
}
