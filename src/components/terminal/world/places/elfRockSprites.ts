import * as THREE from 'three'
import { seededRandom } from '../../random'
import type { Vec3 } from './elfRockGeo'

/** Kinds, as the sprite shader reads them */
export const KIND = { firefly: 0, smoke: 1, pool: 2, drop: 3, glint: 4, spore: 5, halo: 6, shade: 7, blue: 8 } as const

export type Sprite = { kind: number; at: Vec3; seed: number; size: number; id?: number; corners?: Vec3[] }

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

/** One quad per sprite: billboards share their centre among four corners, flat ones carry their own */
export function spriteGeometry(sprites: Sprite[]): THREE.BufferGeometry {
  const position: number[] = []
  const uv: number[] = []
  const info: number[] = []
  const index: number[] = []
  sprites.forEach(({ kind, at, seed, size, id = 0, corners }, n) => {
    CORNERS.forEach(([u, v], i) => {
      position.push(...(corners ? corners[i] : at))
      uv.push(u, v)
      info.push(kind, seed, id, size)
    })
    index.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4))
  g.setIndex(index)
  // Everything moves in the shader, so the box the CPU would use is wrong
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 9)
  return g
}

/** Thirty-six fireflies, each with a home somewhere in the clearing; the shader does the rest */
export function fireflies(count = 36): Sprite[] {
  const random = seededRandom(11)
  return Array.from({ length: count }, (_, i) => {
    const a = random() * Math.PI * 2
    const r = 2.2 + random() * 3.2
    return { kind: KIND.firefly, at: [Math.sin(a) * r, 0.4 + random() * 1.8, Math.cos(a) * r] as Vec3, seed: (i + random()) / count, size: 0.015 }
  })
}

/** Frost catching the moon: glints scattered over the snow inside the ring of stones */
export function glints(count = 44): Sprite[] {
  const random = seededRandom(23)
  return Array.from({ length: count }, (_, i) => {
    const a = random() * Math.PI * 2
    const r = 1.8 + random() * 2.3
    return { kind: KIND.glint, at: [Math.sin(a) * r, 0.02 + random() * 0.05, Math.cos(a) * r] as Vec3, seed: i / count + random() * 0.01, size: 0.016 }
  })
}

/** Puffs of smoke rising from each chimney top, staggered through their climb */
export const smoke = (top: Vec3, puffs = 13): Sprite[] =>
  Array.from({ length: puffs }, (_, i) => ({ kind: KIND.smoke, at: top, seed: i / puffs + top[0] * 0.01, size: 0.05 }))

/** Meltwater drops along the flow path (set in the uniforms) */
export const drops = (count = 16): Sprite[] => Array.from({ length: count }, (_, i) => ({ kind: KIND.drop, at: [0, 0, 0] as Vec3, seed: i / count, size: 0.009 }))

export const halo = (at: Vec3, seed: number, size = 0.11): Sprite => ({ kind: KIND.halo, at, seed, size })

export const spores = (at: Vec3, id: number): Sprite[] => [0, 1, 2].map((i) => ({ kind: KIND.spore, at, seed: (i + id * 0.37) / 3, id, size: 0.007 }))

/** A light pool lying on a surface: four corners and the glow that lights it */
export function pool(centre: Vec3, right: Vec3, up: Vec3, size: number, win: number): Sprite {
  const corner = ([u, v]: number[]): Vec3 => [centre[0] + (right[0] * u + up[0] * v) * size, centre[1] + (right[1] * u + up[1] * v) * size, centre[2] + (right[2] * u + up[2] * v) * size]
  return { kind: KIND.pool, at: centre, seed: 0, size, id: win, corners: CORNERS.map(corner) }
}

/** The dark the rock throws on the snow around its foot, soft-edged; its own shadow would cost three times its triangles */
export const shade = (right: Vec3, up: Vec3, size: number): Sprite => ({ ...pool([0, 0.018, -0.1], right, up, size, 0), kind: KIND.shade })
