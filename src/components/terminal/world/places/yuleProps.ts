import * as THREE from 'three'
import { box, rod, type Part } from '../../room/geometry'
import { lump } from './cabinProps'
import { DOORWAY } from './churchBuild'
import type { Lad } from './yuleCalendar'
import { HAND, type Piece } from './yuleFigure'

/**
 * What the lads have in their hands and what stands about them. A thing in a hand is drawn as it should sit when
 * his forearm has swung `swing` radians forward from hanging (the middle of his mischief), with the hand as its
 * origin, and turned back from there to where the hand hangs when he stands, which is how his bones will carry it.
 */
type V3 = [number, number, number]
const [WOOD, DARK_WOOD, IRON, TALLOW, SKYR] = ['#8b6a45', '#4f3a27', '#1d1f23', '#e8dfc4', '#eef0ea']

function inHand(shape: THREE.BufferGeometry, color: string, swing: number, glow?: number): Piece {
  return { shape: shape.rotateX(swing).translate(...HAND), color, bone: 'foreR', glow }
}

/** A round stick from one point to another */
function stick(from: V3, to: V3, r: number, sides = 6): THREE.BufferGeometry {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
  const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), sides, 1)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
}
const blob = (r: number, s: V3, at: V3) => new THREE.SphereGeometry(r, 8, 6).scale(...s).translate(...at)

/** Horseshoes of smoked sausage on a string, hanging from his fist */
function sausages(swing: number): Piece[] {
  const links = [0, 1, 2].map((i) => new THREE.TorusGeometry(0.06, 0.022, 5, 9, Math.PI * 1.5).rotateZ(Math.PI * 1.25 + i * 0.4).rotateY(i * 1.1).translate(0.06 + i * 0.02, -0.1 - i * 0.1, 0.02))
  return [inHand(stick([0, 0.04, 0], [0.1, -0.36, 0.02], 0.006, 4), TALLOW, swing), ...links.map((link) => inHand(link, '#6b2f24', swing))]
}

/** A long pole with an iron hook, and the leg of smoked lamb he has already got on it */
function meatHook(swing: number): Piece[] {
  const tip: V3 = [0.1, 1.02, 0.86]
  const hook = new THREE.TorusGeometry(0.07, 0.012, 4, 8, Math.PI * 1.3).rotateZ(-Math.PI * 0.2).translate(tip[0], tip[1] - 0.07, tip[2])
  return [
    inHand(stick([-0.02, -0.34, -0.3], tip, 0.022), '#a88a5e', swing),
    inHand(hook, IRON, swing),
    inHand(blob(0.09, [0.8, 1.6, 0.8], [tip[0] + 0.02, tip[1] - 0.27, tip[2]]), '#5a2a22', swing),
    inHand(stick([tip[0] + 0.02, tip[1] - 0.42, tip[2]], [tip[0] + 0.02, tip[1] - 0.5, tip[2]], 0.018), TALLOW, swing),
  ]
}

/** What each lad has in his right hand, if anything */
export function heldBy(name: Lad): Piece[] {
  switch (name) {
    case 'Stekkjarstaur':
      return [inHand(stick([0, -0.4, 0.03], [0, 0.72, 0.03], 0.016), WOOD, 0.3), inHand(blob(0.03, [1, 1, 1], [0, 0.73, 0.03]), DARK_WOOD, 0.3)]
    case 'Stúfur':
      return [inHand(stick([0, 0, 0], [0.05, 0.01, 0.16], 0.013), IRON, 1.55), inHand(new THREE.CylinderGeometry(0.13, 0.11, 0.035, 12).translate(0.09, 0.005, 0.29), IRON, 1.55)]
    case 'Þvörusleikir':
      return [inHand(stick([-0.04, -0.03, 0.02], [0.19, 0.11, -0.09], 0.011), WOOD, 2.2), inHand(blob(0.04, [1.3, 0.45, 1], [0.215, 0.125, -0.1]), WOOD, 2.2)]
    case 'Askasleikir':
      return [
        inHand(new THREE.CylinderGeometry(0.095, 0.08, 0.1, 10).translate(0.2, 0.0, 0.0), WOOD, 2.5),
        inHand(new THREE.CylinderGeometry(0.06, 0.1, 0.035, 10).translate(0.2, 0.065, 0.0), DARK_WOOD, 2.5),
        inHand(blob(0.02, [1, 1, 1], [0.2, 0.095, 0]), DARK_WOOD, 2.5),
      ]
    case 'Bjúgnakrækir':
      return sausages(2.9)
    case 'Ketkrókur':
      return meatHook(1.9)
    case 'Kertasníkir':
      return [
        inHand(stick([0, -0.04, 0], [0, 0.17, 0], 0.014), TALLOW, 1.8),
        inHand(new THREE.ConeGeometry(0.02, 0.07, 6).translate(0, 0.215, 0), '#ffb040', 1.8, 14),
        // The rest of his haul hangs at his belt by their wicks
        ...[-0.03, 0.01, 0.05].map((x): Piece => ({ shape: stick([0.16 + x, 0.46, 0.13], [0.165 + x, 0.3, 0.14], 0.012), color: TALLOW, bone: 'hips' })),
      ]
    default:
      return []
  }
}

/** A coopered tub or pail: staves, two hoops, and what is in it up to the brim */
function tub(r: number, h: number, fill: string, heaped = 0): Part[] {
  return [
    { shape: new THREE.CylinderGeometry(r, r * 0.86, h, 12, 1), color: WOOD, at: [0, h / 2, 0] },
    ...[0.22, 0.8].map((k): Part => ({ shape: new THREE.TorusGeometry(r * (0.87 + 0.13 * k) + 0.004, 0.009, 4, 12).rotateX(Math.PI / 2), color: DARK_WOOD, at: [0, h * k, 0] })),
    { shape: new THREE.SphereGeometry(r * 0.94, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.12 + heaped, 1), color: fill, at: [0, h - 0.01, 0] },
  ]
}

/** A black three-legged pot, its stubby legs pushed down into the snow and its belly all but on it */
function pot(): Part[] {
  return [
    { shape: new THREE.SphereGeometry(0.21, 12, 8, 0, Math.PI * 2, Math.PI * 0.22, Math.PI * 0.78).scale(1, 0.85, 1), color: IRON, at: [0, 0.19, 0] },
    { shape: new THREE.TorusGeometry(0.15, 0.016, 5, 12).rotateX(Math.PI / 2), color: '#2b2e33', at: [0, 0.335, 0] },
    ...[0, 2.1, 4.2].map((a): Part => ({ shape: rod(0.015, 0.1, 5), color: IRON, at: [Math.sin(a) * 0.13, 0.02, Math.cos(a) * 0.13] })),
  ]
}

/** What stands on the ground about a lad, in his own frame: he is at the origin and faces +z */
export function standingBy(name: Lad): Part[] {
  const put = (parts: Part[], x: number, z: number): Part[] => parts.map((p) => ({ ...p, at: [(p.at?.[0] ?? 0) + x, p.at?.[1] ?? 0, (p.at?.[2] ?? 0) + z] }))
  if (name === 'Giljagaur') return put(tub(0.15, 0.25, '#f4f4ee', 0.3), -0.1, 0.4)
  if (name === 'Pottaskefill') return put(pot(), 0, 0.42)
  if (name === 'Skyrgámur') return [...put(tub(0.27, 0.52, SKYR, 0.1), -0.14, 0.46), { shape: new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12), color: DARK_WOOD, at: [0.3, 0.2, 0.6], turn: [0, 0, 1.2] }]
  if (name === 'Askasleikir') return [{ shape: new THREE.CylinderGeometry(0.09, 0.075, 0.09, 10), color: WOOD, at: [0.42, 0.045, 0.2] }, { shape: new THREE.CylinderGeometry(0.055, 0.095, 0.03, 10), color: DARK_WOOD, at: [0.42, 0.105, 0.2] }]
  return []
}

/** A drift of snow big enough for a lad to squat behind, lying at the origin */
export const drift = (seed: number): Part => lump(0, -0.05, 0, 1.7, 1.4, 0.72, seed)

/** The church door's leaf with its hinge at the origin, opening towards +z, and the dark of the doorway behind it */
export function churchLeaf(): { leaf: Part[]; dark: Part } {
  const { w, h } = DOORWAY
  const planks = [0, 1, 2, 3].map((i): Part => ({ shape: box(w / 4 - 0.004, h, 0.035), color: ['#5a211c', '#6b2a22', '#52201b', '#632620'][i], at: [((i + 0.5) * w) / 4, h / 2, 0] }))
  const straps = [0.35, h - 0.3].map((y): Part => ({ shape: box(w * 0.7, 0.05, 0.012, 0.001), color: IRON, at: [w * 0.38, y, 0.022] }))
  return { leaf: [...planks, ...straps], dark: { shape: box(w, h, 0.004, 0), color: '#030303', at: [w / 2, h / 2, 0] } }
}

/** A child's shoe for the window sill, toe to +x, with what a lad left in it */
export function shoe(holds: 'nothing' | 'gift' | 'potato'): Part[] {
  const leather = '#7a3b22'
  const parts: Part[] = [
    { shape: blob(0.06, [1.9, 0.62, 1], [0.03, 0.035, 0]), color: leather },
    { shape: new THREE.CylinderGeometry(0.05, 0.055, 0.1, 9, 1, true), color: leather, at: [-0.05, 0.085, 0] },
    { shape: new THREE.TorusGeometry(0.05, 0.009, 4, 9).rotateX(Math.PI / 2), color: '#e6dfcf', at: [-0.05, 0.135, 0] },
    { shape: box(0.22, 0.014, 0.1, 0.004), color: '#2a1c14', at: [0.02, 0.006, 0] },
  ]
  if (holds === 'gift') {
    parts.push({ shape: box(0.07, 0.08, 0.07, 0.004), color: '#d8cfae', at: [-0.05, 0.16, 0], turn: [0.1, 0.5, 0.12] })
    parts.push({ shape: box(0.076, 0.014, 0.076, 0.002), color: '#b3261e', at: [-0.05, 0.16, 0], turn: [0.1, 0.5, 0.12] })
    parts.push({ shape: new THREE.TorusGeometry(0.018, 0.006, 4, 8), color: '#b3261e', at: [-0.05, 0.212, 0], turn: [0, 0.5, 0] })
  }
  if (holds === 'potato') parts.push({ shape: blob(0.045, [1.25, 0.9, 0.95], [0, 0, 0]), color: '#9a7b52', at: [-0.045, 0.15, 0], turn: [0.2, 0.4, 0.3] })
  return parts
}

/** A candle in an iron holder; its flame is drawn apart, `FLAME` above its foot */
export const FLAME = 0.215
export const candle = (): Part[] => [
  { shape: new THREE.CylinderGeometry(0.05, 0.06, 0.012, 10), color: IRON, at: [0, 0.006, 0] },
  // Red wax, so that it shows dark against the lit room behind it
  { shape: new THREE.CylinderGeometry(0.019, 0.021, 0.17, 8), color: '#8e1f18', at: [0, 0.095, 0] },
  { shape: rod(0.002, 0.016, 4), color: '#111111', at: [0, 0.186, 0] },
]

/**
 * Laufabrauð, leaf bread: a thin round of fried dough with a pattern of little leaves cut and folded into it, hung
 * in the window by a ribbon. The pattern is a star of little bright cuts: what shows from outside against the light.
 */
export function leafBread(): Part[] {
  // From outside it is a dark round against the lit room, and the light comes through where the leaves are cut
  const round: Part = { shape: new THREE.CylinderGeometry(0.115, 0.115, 0.006, 20).rotateX(Math.PI / 2), color: '#5e3c1e' }
  const cuts: Part[] = []
  for (let ray = 0; ray < 8; ray++) {
    const a = (ray / 8) * Math.PI * 2
    for (const [r, long] of [[0.035, 0.022], [0.06, 0.028], [0.088, 0.024]]) {
      for (const side of [-1, 1]) cuts.push({ shape: box(long, 0.007, 0.004, 0), color: '#ffd896', at: [Math.cos(a) * r, Math.sin(a) * r, 0.004], turn: [0, 0, a + side * 0.75] })
    }
  }
  const ribbon: Part = { shape: box(0.012, 0.3, 0.003, 0), color: '#a3221b', at: [0, 0.26, 0] }
  return [round, ...cuts, ribbon]
}

/** A seven-pointed paper star for the church window, flat, a point up, `r` to its tips */
export function paperStar(r: number): THREE.BufferGeometry {
  const corners: number[] = []
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const [k0, k1] = [i % 2 ? 0.45 : 1, i % 2 ? 1 : 0.45]
    corners.push(0, 0, 0, Math.sin(a) * r * k0, Math.cos(a) * r * k0, 0, Math.sin(a + Math.PI / 7) * r * k1, Math.cos(a + Math.PI / 7) * r * k1, 0)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  g.computeVertexNormals()
  return g
}
