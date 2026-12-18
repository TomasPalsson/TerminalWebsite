import * as THREE from 'three'
import { box, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { SEA_LEVEL, slopeAt } from '../terrain'
import { made } from './farmSurface'
import { atFoss } from './fossLayout'
import { boulder, icicle, put, stones, type Lump } from './lighthouseGeometry'
import { GROUND, NORTH, heightAt, toWorld } from './lighthouseLayout'
import { kind } from './stoneSurface'

type Circle = { x: number; z: number; r: number }

/** A drystone wall round the seaward side of the headland, between the hut and the horn */
const WALL_FROM = 1.95
const WALL_TO = 4.9
const WALL_R = 6.9
const ROCKS = ['#2a2c31', '#34363c', '#3b3d42', '#26282d']

/** Where the wall's stones lie, the snow heaped on top of it, and what of it stops a walker */
export function wallLayout(): { laid: Lump[]; snow: Part[]; solids: Circle[] } {
  const random = seededRandom(31)
  const laid: Lump[] = []
  const solids: Circle[] = []
  const top: [number, number, number][] = []
  const count = 26
  for (let i = 0; i < count; i++) {
    const a = WALL_FROM + ((WALL_TO - WALL_FROM) * i) / (count - 1)
    const [lx, lz] = [Math.sin(a) * WALL_R, Math.cos(a) * WALL_R]
    const y = heightAt(lx, lz)
    // Long flat stones laid along the wall, two courses, joints never over joints
    for (const course of [0, 1]) {
      const size = 0.52 + random() * 0.22 - course * 0.08
      const squash: [number, number, number] = [1.5 + random() * 0.4, 0.5 + random() * 0.2, 0.8 + random() * 0.2]
      const jitter = course ? 0.4 : 0
      laid.push({ size, seed: i * 3 + course, squash, color: ROCKS[(i + course) % 4], at: [lx + Math.cos(a) * jitter + (random() - 0.5) * 0.2, y + 0.1 + course * 0.4, lz - Math.sin(a) * jitter + (random() - 0.5) * 0.2], yaw: a + Math.PI / 2 + (random() - 0.5) * 0.4 })
    }
    top.push([lx, y + 0.86, lz])
    if (i % 3 === 0) {
      const [wx, wz] = toWorld(lx, lz)
      solids.push({ x: wx, z: wz, r: 0.55 })
    }
  }
  // Snow heaped on the top of it, lumpy, not rolled
  const snow = top.flatMap(([x, y, z], i) => (i % 2 ? [put(boulder(0.55 + random() * 0.15, i + 90, [1.6, 0.5, 0.9], 1), '#dfe9f5', [x, y - 0.12, z], [0, random() * 3, 0])] : []))
  return { laid, snow, solids }
}

/** A few boulders on the level, away from the edge, with a drift against each */
export function strewnParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(7)
  const laid: Lump[] = []
  for (let n = 0, rocks = 0; n < 300 && rocks < 8; n++) {
    const a = random() * Math.PI * 2
    const r = 9 + random() * 9
    const [lx, lz] = [Math.sin(a) * r, Math.cos(a) * r]
    const [x, z] = toWorld(lx, lz)
    const [gx, gz] = slopeAt(x, z)
    if (Math.hypot(gx, gz) > 0.35 || (lz > 4 && random() < 0.6)) continue
    const size = 0.5 + random() * random() * 1.5
    rocks++
    const squash: [number, number, number] = [1 + random() * 0.4, 0.45 + random() * 0.3, 0.7 + random() * 0.4]
    laid.push({ size, seed: n, squash, color: ROCKS[n % 4], at: [lx, heightAt(lx, lz) + size * 0.04, lz], yaw: random() * 6 })
  }
  // These lie where people walk, so the big ones are made finer; those down at the water are only seen from afar
  return stones(shapes, laid, 1.2)
}

/** Where the headland meets the water, all the way round: big dark rocks and the sea frozen to them where it breaks */
export function rimParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(19)
  const parts: Part[] = []
  for (let k = 0; k < 14; k++) {
    const a = ((k + random() * 0.8) / 14) * Math.PI * 2
    let r = 9
    while (r < 44 && GROUND + heightAt(Math.sin(a) * r, Math.cos(a) * r) > SEA_LEVEL + 0.7) r += 0.5
    const [dx, dz] = [Math.sin(a), Math.cos(a)]
    for (let j = 0; j < 2; j++) {
      const rr = r + (j ? 2.2 + random() * 2.5 : -0.4)
      const size = 0.9 + random() * 1.3
      const [x, z] = [dx * rr, dz * rr]
      const y = Math.max(heightAt(x, z), SEA_LEVEL - GROUND) - size * 0.12
      const squash: [number, number, number] = [1.1 + random() * 0.4, 0.6 + random() * 0.3, 0.8 + random() * 0.3]
      const rock = [...stones(shapes, [{ size, seed: k * 5 + j, squash, color: ROCKS[(k + j) % 4], at: [x, y + size * 0.3, z], yaw: random() * 6 }])]
      if (random() < 0.8) rock.push(...spray(x, y + size * 0.3, z, size, k * 5 + j, random, [dx, dz]))
      // None in the waterfall's hollow, which lies below the beach to the west: it would hide the pool from the sea
      if (!atFoss(...toWorld(x, z))) parts.push(...rock)
    }
  }
  return parts
}

/** Ice laid over a rock by waves that froze where they fell, with icicles hanging off its lower rim */
function spray(x: number, y: number, z: number, size: number, seed: number, random: () => number, [dx, dz]: [number, number]): Part[] {
  // A frozen apron on the side the waves come from, thicker low down
  const apron = put(boulder(size * 1.15, seed + 3, [1.3, 0.5, 1.0], 1), '#a9d8ee', [x + dx * size * 0.45, y - size * 0.4, z + dz * size * 0.45], [0, Math.atan2(dx, dz), 0])
  const out: Part[] = [apron]
  for (let i = 0; i < 5 + Math.floor(size * 3); i++) {
    const a = Math.atan2(dx, dz) + (random() - 0.5) * 2.6
    const len = 0.2 + random() * 0.7 * Math.min(1.6, size)
    out.push(put(icicle(len, 0.035 + random() * 0.03), '#d6eefb', [x + Math.sin(a) * size * 0.9, y - size * 0.12 - len / 2, z + Math.cos(a) * size * 0.9]))
  }
  return made('smooth', out)
}

/** A squared quay stone with an iron ring let into it, a coil of rope on top and a line trailing down to the water */
export function mooringParts(): Part[] {
  const a = NORTH + 0.9
  let r = 7
  while (r < 40 && GROUND + heightAt(Math.sin(a) * r, Math.cos(a) * r) > SEA_LEVEL + 1.6) r += 0.4
  const [lx, lz] = [Math.sin(a) * (r - 0.5), Math.cos(a) * (r - 0.5)]
  const y = heightAt(lx, lz)
  const [dx, dz] = [Math.sin(a), Math.cos(a)]
  const iron = '#3b2c1c'
  const coil = (k: number) => put(new THREE.TorusGeometry(0.2 - k * 0.012, 0.035, 5, 16).rotateX(Math.PI / 2), '#8a7650', [lx - dx * 0.05, y + 0.78 + k * 0.05, lz - dz * 0.05], [0, k, 0])
  return [
    put(box(1.0, 0.72, 0.9, 0.09), '#6a6d75', [lx, y + 0.3, lz], [0, a, 0]),
    put(box(1.06, 0.12, 0.95, 0.05), '#dfe9f5', [lx, y + 0.69, lz], [0, a, 0]),
    // The ring hangs from a staple on the sea face, big enough to put a hand through
    ...kind('iron', [
      put(new THREE.TorusGeometry(0.2, 0.045, 8, 24).rotateY(Math.PI / 2), iron, [lx + dx * 0.5, y + 0.34, lz + dz * 0.5], [0, a, 0]),
      put(box(0.14, 0.14, 0.08, 0.02), iron, [lx + dx * 0.47, y + 0.58, lz + dz * 0.47], [0, a, 0]),
    ]),
    coil(0),
    coil(1),
    coil(2),
    // The rope sags from the ring and goes down into the water
    put(tube([[lx + dx * 0.55, y + 0.16, lz + dz * 0.55], [lx + dx * 0.9, y - 0.05, lz + dz * 0.9], [lx + dx * 1.2, y - 0.6, lz + dz * 1.2], [lx + dx * 1.4, y - 1.4, lz + dz * 1.4]], 0.04, 6), '#8a7650', [0, 0, 0]),
  ]
}

/** Drifts leant against the tower, the wall and the hut */
export function driftParts(): Part[] {
  const random = seededRandom(12)
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + random() * 0.3
    const r = 2.5 + random() * 0.6
    return put(boulder(0.9 + random() * 0.8, i + 40, [1.5, 0.3, 1.0], 1), '#dfe9f5', [Math.sin(a) * r, -0.15, Math.cos(a) * r], [0, a, 0])
  })
}
