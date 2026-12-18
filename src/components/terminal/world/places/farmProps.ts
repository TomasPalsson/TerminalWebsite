import * as THREE from 'three'
import { lathe, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import type { Solid } from '../colliders'
import { FX, FZ, HOUSE, ground } from './farmLayout'
import { COLORS, cut, part, shade, type Vec3 } from './farmParts'
import { noise3 } from './farmSdf'
import { made } from './farmSurface'

const [M, Q, E, S] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(1, 1, 1)]

/** Moves a whole built thing: turned about its own origin, then set down where `to` says */
function placed(parts: Part[], to: Vec3, yaw: number, tilt: [number, number] = [0, 0]): Part[] {
  const group = new THREE.Matrix4().compose(new THREE.Vector3(...to), Q.setFromEuler(E.set(tilt[0], yaw, tilt[1])).clone(), S)
  return parts.map((p) => {
    M.compose(new THREE.Vector3(...(p.at ?? [0, 0, 0])), Q.setFromEuler(E.set(...(p.turn ?? [0, 0, 0]))), S).premultiply(group)
    const [pos, rot] = [new THREE.Vector3(), new THREE.Quaternion()]
    M.decompose(pos, rot, new THREE.Vector3())
    return { ...p, at: pos.toArray() as Vec3, turn: E.setFromQuaternion(rot).toArray().slice(0, 3) as Vec3 }
  })
}

const onGround = (lx: number, lz: number): Vec3 => [FX + lx, ground(lx, lz), FZ + lz]

/** Two-wheeled cart on its shafts, nose in the snow, a drift in the bed */
function cart(): Part[] {
  const wood = COLORS.driftwoodDark
  const wheel = (z: number): Part[] => {
    const spokes = Array.from({ length: 8 }, (_, k) => part(cut(0.04, 0.4, 0.035, 0.004), wood, [0, 0, z], [0, 0, (k * Math.PI) / 4]))
    return [part(new THREE.TorusGeometry(0.43, 0.035, 5, 20), COLORS.iron, [0, 0.45, z]), part(rod(0.06, 0.12, 8), wood, [0, 0.45, z], [Math.PI / 2, 0, 0]), ...spokes.map((s) => ({ ...s, at: [0, 0.45, z] as Vec3 }))]
  }
  const [bed, side] = [0.62, 0.34]
  return [
    ...wheel(0.5),
    ...wheel(-0.5),
    part(rod(0.025, 1.2, 8), COLORS.iron, [0, 0.45, 0], [Math.PI / 2, 0, 0]),
    part(cut(1.5, 0.05, 0.9, 0.01), shade(wood, 1.1), [0, bed, 0]),
    part(cut(1.5, side, 0.045, 0.008), wood, [0, bed + side / 2, 0.44]),
    part(cut(1.5, side, 0.045, 0.008), wood, [0, bed + side / 2, -0.44]),
    part(cut(0.045, side, 0.9, 0.008), wood, [0.73, bed + side / 2, 0]),
    part(cut(0.045, side * 0.8, 0.9, 0.008), wood, [-0.73, bed + side * 0.4, 0]),
    part(cut(1.4, 0.09, 0.8, 0.04), COLORS.snow, [0, bed + 0.12, 0]),
    part(cut(1.5, 0.03, 0.1, 0.01), COLORS.snow, [0, bed + side + 0.02, 0.44]),
    part(cut(1.5, 0.03, 0.1, 0.01), COLORS.snow, [0, bed + side + 0.02, -0.44]),
    part(rod(0.03, 2.2, 7), wood, [-1.55, 0.3, 0.3], [0, 0, Math.PI / 2 + 0.2]),
    part(rod(0.03, 2.2, 7), wood, [-1.55, 0.3, -0.3], [0, 0, Math.PI / 2 + 0.2]),
  ]
}

/** A hollowed log trough on blocks: ice in it, snow on the rim */
function trough(): Part[] {
  const wood = COLORS.driftwood
  return [
    part(cut(1.7, 0.1, 0.55, 0.03), wood, [0, 0.3, 0]),
    part(rod(0.2, 1.76, 9, 0.17), shade(wood, 0.8), [0, 0.28, 0], [0, 0, Math.PI / 2]),
    part(cut(1.7, 0.3, 0.07, 0.03), wood, [0, 0.43, 0.25], [0.16, 0, 0]),
    part(cut(1.7, 0.3, 0.07, 0.03), wood, [0, 0.43, -0.25], [-0.16, 0, 0]),
    part(cut(0.07, 0.3, 0.55, 0.03), wood, [0.82, 0.42, 0]),
    part(cut(0.07, 0.3, 0.55, 0.03), wood, [-0.82, 0.42, 0]),
    ...made('smooth', [
      part(cut(1.6, 0.03, 0.42, 0.01), COLORS.ice, [0, 0.52, 0]),
      part(cut(0.5, 0.012, 0.012, 0.002), '#5b8197', [0.2, 0.538, 0.04], [0, 0.4, 0]),
      part(cut(0.3, 0.012, 0.012, 0.002), '#5b8197', [-0.3, 0.538, -0.06], [0, -0.5, 0]),
    ]),
    part(cut(1.74, 0.07, 0.13, 0.03), COLORS.snow, [0, 0.6, 0.27], [0.16, 0, 0]),
    part(cut(1.74, 0.07, 0.13, 0.03), COLORS.snow, [0, 0.6, -0.27], [-0.16, 0, 0]),
    part(cut(0.3, 0.2, 0.3, 0.05), '#3a3b40', [0.6, 0.1, 0.0]),
    part(cut(0.3, 0.2, 0.3, 0.05), '#3a3b40', [-0.6, 0.1, 0.0]),
  ]
}

/**
 * Snow lying over the top of a roll of hay that lies along z: thick on the crown, thinning to nothing down the sides.
 * `from` and `to` are how far round from the top it reaches, towards -x and +x.
 */
export function snowBlanket(radius: number, from: number, to: number, seed: number): THREE.BufferGeometry {
  const [across, along] = [12, 8]
  const g = new THREE.PlaneGeometry(1, 1, across, along)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const [u, v] = [pos.getX(i) + 0.5, pos.getY(i) + 0.5]
    // Its hem hangs lower in some places than in others
    const hem = 0.82 + 0.3 * noise3(v * 4, seed, u)
    const angle = (from + (to - from) * u) * hem
    const edge = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) * Math.min(1, (0.5 - Math.abs(v - 0.5)) * 9)
    const thick = edge * (0.07 + 0.07 * noise3(u * 3 + seed, v * 3, seed)) - 0.01
    pos.setXYZ(i, Math.sin(angle) * (radius + thick), Math.cos(angle) * (radius + thick), (0.5 - v) * 1.06)
  }
  g.computeVertexNormals()
  return g
}

/** Round bales lying against the end of the row, wound tight, stalks sticking out, snow lying over them */
function bales(random: () => number): Part[] {
  const gold = '#b39a62'
  const bale = (x: number, y: number, z: number, radius: number, snow: [number, number]): Part[] => {
    const roll = lathe([[0.001, -0.5], [radius * 0.88, -0.5], [radius * 0.98, -0.46], [radius, -0.38], [radius, 0.38], [radius * 0.98, 0.46], [radius * 0.88, 0.5], [0.001, 0.5]], 24)
    const out = [made('hay', part(roll, shade(gold, 0.9 + random() * 0.15), [x, y, z], [Math.PI / 2, 0, 0])), part(snowBlanket(radius, snow[0], snow[1], x * 7 + y), COLORS.snow, [x, y, z])]
    for (let k = 0; k < 12; k++) {
      const a = random() * Math.PI * 2
      out.push(part(rod(0.007, 0.16 + random() * 0.16, 4, 0.002), shade(gold, 0.85 + random() * 0.3), [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + (random() - 0.5) * 0.9], [0, 0, a - Math.PI / 2 + (random() - 0.5) * 0.8]))
    }
    return out
  }
  return [
    // The two underneath are sheltered where the third lies on them
    ...bale(-0.55, 0.5, 0, 0.5, [-1.25, 0.3]),
    ...bale(0.55, 0.5, 0.1, 0.5, [-0.3, 1.25]),
    ...bale(0, 1.25, 0.05, 0.5, [-1.2, 1.2]),
  ]
}

/** Cut turves stacked to dry, and a snow shovel left in a drift, a fork standing in the snow */
function yardThings(random: () => number): Part[] {
  const out: Part[] = []
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 4 - row; k++) out.push(made('plain', part(cut(0.42, 0.14, 0.26, 0.03), shade(row === 2 || k % 2 ? '#3d4a2c' : '#3a2f24', 0.8 + random() * 0.3), [k * 0.45 + row * 0.22, 0.07 + row * 0.15, (random() - 0.5) * 0.03], [0, (random() - 0.5) * 0.1, 0])))
  // Snow on the top row and on each step the rows leave at their ends
  out.push(part(cut(0.95, 0.09, 0.32, 0.04), COLORS.snow, [0.665, 0.47, 0], [0, 0.03, 0]))
  for (const [x, y] of [[0.12, 0.31], [1.21, 0.31], [-0.1, 0.165], [1.44, 0.165]]) out.push(part(cut(0.25, 0.06, 0.3, 0.03), COLORS.snow, [x, y, 0]))
  return out
}

function tools(): Part[] {
  const iron = COLORS.iron
  // Leaning on the wall, tines up, the way it is left at the end of a day's mucking out
  const fork = [
    part(rod(0.016, 1.5, 6), COLORS.driftwood, [0, 0.75, 0]),
    part(rod(0.022, 0.1, 6), iron, [0, 1.52, 0]),
    part(cut(0.04, 0.035, 0.2), iron, [0, 1.58, 0]),
    ...[-0.08, 0, 0.08].map((z) => part(rod(0.007, 0.3, 4, 0.002), iron, [0, 1.74, z])),
  ]
  const shovel = [part(rod(0.015, 1.15, 6), COLORS.driftwood, [0, 0.6, 0]), part(cut(0.34, 0.03, 0.3, 0.01), iron, [0, 0.06, 0]), part(cut(0.38, 0.03, 0.34, 0.01), COLORS.snow, [0, 0.14, 0])]
  return [...placed(fork, onGround(HOUSE.front - 0.3, 2.0), 0, [0, -0.13]), ...placed(shovel, onGround(2.6, -2.2), 1.1, [0.1, 0.25])]
}

/** A bucket with a rope handle, frozen at the rim */
function bucket(): Part[] {
  const body = lathe([[0.001, 0], [0.13, 0], [0.16, 0.28], [0.15, 0.3]], 12)
  return [part(body, COLORS.driftwoodDark, [0, 0.01, 0]), part(new THREE.TorusGeometry(0.15, 0.008, 4, 10, Math.PI), COLORS.iron, [0, 0.3, 0], [0, 0.6, 0]), made('smooth', part(cut(0.28, 0.02, 0.28, 0.01), COLORS.ice, [0, 0.27, 0]))]
}

/** Everything standing about the yard and in the fold, and what blocks the way */
export function props(): { parts: Part[]; solids: Solid[] } {
  const random = seededRandom(23)
  const [cartAt, troughAt, baleAt, turfAt] = [onGround(2.5, -7.4), onGround(-2.6, 3.65), onGround(3.1, 6.0), onGround(2.9, -5.6)]
  const parts = [
    ...placed(cart(), [cartAt[0], cartAt[1] + 0.02, cartAt[2]], 0.35),
    ...placed(trough(), troughAt, 0.04),
    ...placed(bales(random), baleAt, 0.15),
    ...placed(yardThings(random), turfAt, 1.57),
    ...tools(),
    ...placed(bucket(), onGround(-1.5, 3.7), 0),
  ]
  const solids: Solid[] = [
    { x: cartAt[0], z: cartAt[2], w: 1.9, d: 1.9, turn: -0.35 },
    { x: troughAt[0], z: troughAt[2], w: 1.8, d: 0.6, turn: -0.04 },
    { x: baleAt[0], z: baleAt[2], w: 2.1, d: 1.2, turn: -0.15 },
    { x: turfAt[0], z: turfAt[2] + 0.4, w: 0.5, d: 1.7 },
  ]
  return { parts, solids }
}
