import * as THREE from 'three'
import type { Solid } from '../colliders'
import { groundAt } from '../terrain'
import { BIRCH_SHAPES, birchGeometry } from './woodBirch'
import { layoutWood, type Tree, type WoodLayout } from './woodLayout'
import { Loads, REACH, Stand, type Level, type Passing } from './woodLod'
import { MeshBuilder, placed } from './woodMesh'
import { logGeometry, snagGeometry } from './woodDeadwood'
import { swayMaterial } from './woodShader'
import type { Crown, ShakeTarget } from './woodShake'
import type { Detail } from './woodSpray'
import { SPRUCE_H, SPRUCE_SHAPES, bushGeometry, spruceGeometry } from './woodSpruce'
import { addTrail } from './woodTracks'

/** Where the trees are dealt out for before anybody has taken a step: by the cabin door */
export const START = [-1.35, 6.5]

export type Planted = {
  meshes: THREE.InstancedMesh[]
  stands: Stand[]
  targets: ShakeTarget[]
  crowns: Crown[]
  /** For each shakeable tree: where its trunk stands */
  shakeAt: { x: number; y: number; z: number; height: number }[]
}

type Kin = { kind: Tree['kind']; variant: number; trees: Tree[] }

type Skin = { material: THREE.MeshStandardMaterial; span: { value: THREE.Vector3 } }
const SKINS = new Map<string, Skin>()
const SWAYS = {
  spruce: { height: SPRUCE_H, amp: 0.13, flutter: 0.012, shake: true, leafy: true },
  birch: { height: 5, amp: 0.11, flutter: 0.022, shake: false, leafy: false },
  bush: { height: 1, amp: 0.02, flutter: 0.012, shake: false, leafy: true },
  prop: { height: 1, amp: 0, flutter: 0, shake: false, leafy: false },
  prints: { height: 1, amp: 0, flutter: 0, shake: false, leafy: false },
}

/** The skin of one kind of thing at one level of detail: made on first use, when the picture of the needles has come */
function skin(needles: THREE.Texture, kind: keyof typeof SWAYS, level = 0): Skin {
  const key = `${kind}-${level}`
  let made = SKINS.get(key)
  if (!made) {
    const { leafy, ...sway } = SWAYS[kind]
    const span = { value: new THREE.Vector3(-1e6, 1e6, 1) }
    made = { span, material: swayMaterial({ ...sway, key: kind === 'prints' ? 'prop' : kind, needles: leafy ? needles : undefined, span: kind === 'prop' ? undefined : span }) }
    SKINS.set(key, made)
  }
  return made
}

/** Trees that share a model: one kind of one shape */
function kinOf(trees: Tree[]): Kin[] {
  const kin = new Map<string, Kin>()
  trees.forEach((t) => {
    const key = `${t.kind}-${t.variant}`
    if (!kin.has(key)) kin.set(key, { kind: t.kind, variant: t.variant, trees: [] })
    kin.get(key)?.trees.push(t)
  })
  return [...kin.values()]
}

const MODELS = new Map<string, THREE.BufferGeometry>()
function modelOf(kind: Tree['kind'], variant: number, detail: Detail): THREE.BufferGeometry {
  const key = `${kind}-${variant}-${detail}`
  let g = MODELS.get(key)
  if (!g) {
    g = kind === 'spruce' ? spruceGeometry(SPRUCE_SHAPES[variant], 100 + variant, detail) : kind === 'birch' ? birchGeometry(BIRCH_SHAPES[variant], 200 + variant, detail) : bushGeometry(300, detail)
    MODELS.set(key, g)
  }
  return g
}

const DETAILS: Detail[] = [0, 1, 2, 3]
const SCRATCH = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), p: new THREE.Vector3(), s: new THREE.Vector3() }

/** Where every tree of a list stands, as the sixteen numbers an instance is placed by */
export function treeMatrices(trees: Tree[]): Float32Array {
  const { m, q, e, p, s } = SCRATCH
  const out = new Float32Array(trees.length * 16)
  trees.forEach((t, i) => {
    q.setFromEuler(e.set(t.tiltX, t.yaw, t.tiltZ))
    m.compose(p.set(t.x, groundAt(t.x, t.z) - 0.04, t.z), q, s.set(t.sxz, t.sy, t.sxz)).toArray(out, i * 16)
  })
  return out
}

/** One level of one kind of tree: room for `count` of them, none drawn yet */
function levelMesh(needles: THREE.Texture, { kind, variant }: Kin, detail: Detail, count: number): Level {
  const geometry = modelOf(kind, variant, detail).clone()
  const { material, span } = skin(needles, kind, detail)
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.count = 0
  if (kind !== 'spruce') return { mesh, span }
  const load = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('aLoad', load)
  return { mesh, span, load }
}

/** The two halves of the wood (woodLayout's groups 0 and 1) lie the same way from anywhere outside it */
const WOOD_HALVES = 2

/**
 * One kind of tree as a stand: each of its shapes in a mesh for each part of the world it grows in, so that
 * what is behind the walker is not drawn. The lightest trees are not kept apart by the halves of the wood: whoever
 * sees those is far enough off to have both halves in front of them or both behind, and one go draws both. (The
 * lighter ones are: from the farm one half is ahead and the other behind, 36k triangles of it.)
 */
function standOf(needles: THREE.Texture, kin: Kin): { stand: Stand; meshes: THREE.InstancedMesh[] } {
  const partOf = (group: number, detail: Detail) => (detail > 1 && group < WOOD_HALVES ? 0 : group)
  const parts = DETAILS.map((detail) => [...new Set(kin.trees.map((t) => partOf(t.group, detail)))])
  const levels = DETAILS.map((detail) => parts[detail].map((part) => levelMesh(needles, kin, detail, kin.trees.filter((t) => partOf(t.group, detail) === part).length)))
  const slot = DETAILS.map((detail) => kin.trees.map((t) => parts[detail].indexOf(partOf(t.group, detail))))
  const stand = new Stand(kin.trees, treeMatrices(kin.trees), levels, (tree, level) => slot[level][tree], kin.kind === 'spruce' ? new Loads(kin.trees.length) : null)
  return { stand, meshes: levels.flat().map((l) => l.mesh) }
}

/** Every tree as instances, each drawn in the shape its distance asks for (woodLod.ts) */
export function plant(needles: THREE.Texture, layout: WoodLayout = layoutWood()): Planted {
  const planted: Planted = { meshes: [], stands: [], targets: [], crowns: [], shakeAt: [] }
  kinOf(layout.trees).forEach((kin) => {
    const { stand, meshes } = standOf(needles, kin)
    planted.stands.push(stand)
    planted.meshes.push(...meshes)
    if (kin.kind !== 'spruce' || !stand.loads) return
    const loads = stand.loads
    kin.trees.forEach((t, i) => {
      const reach = SPRUCE_SHAPES[kin.variant].reach * t.sxz
      planted.crowns.push({ x: t.x, z: t.z, height: SPRUCE_H * t.sy, reach })
      if (!t.shake) return
      planted.targets.push({ attr: loads, index: i, x: t.x, z: t.z, height: SPRUCE_H * t.sy, reach })
      planted.shakeAt.push({ x: t.x, y: groundAt(t.x, t.z), z: t.z, height: SPRUCE_H * t.sy })
    })
  })
  planted.stands.forEach((stand) => stand.deal(START[0], START[1], REACH.high))
  return planted
}

/** Logs and dead trees of the wood, as a single mesh */
export function furnish(needles: THREE.Texture, layout: WoodLayout): THREE.Mesh {
  const b = new MeshBuilder()
  layout.logs.forEach((l) => {
    const [cx, cz] = [Math.cos(l.yaw) * l.length * 0.5, -Math.sin(l.yaw) * l.length * 0.5]
    const [y0, y1] = [groundAt(l.x - cx, l.z - cz), groundAt(l.x + cx, l.z + cz)]
    b.append(placed(logGeometry(l.seed, l.length, l.radius), [l.x, Math.min(y0, y1) + Math.abs(y1 - y0) / 2 - l.radius * 0.35, l.z], l.yaw, Math.atan2(y1 - y0, l.length)))
  })
  layout.snags.forEach((s) => b.append(placed(snagGeometry(s.seed), [s.x, groundAt(s.x, s.z) - 0.05, s.z], s.yaw)))
  const mesh = new THREE.Mesh(b.build(), skin(needles, 'prop').material)
  mesh.receiveShadow = true
  mesh.castShadow = true
  return mesh
}

/** The tracks animals left in the snow, a mesh a trail: too small to throw a shadow, or to be seen from further off than a full tree is */
export function tracks(needles: THREE.Texture, layout: WoodLayout): Passing[] {
  const { material, span } = skin(needles, 'prints')
  return layout.trails.map((trail) => {
    const b = new MeshBuilder()
    addTrail(b, trail)
    const mesh = new THREE.Mesh(b.build(), material)
    mesh.receiveShadow = true
    mesh.geometry.computeBoundingSphere()
    return { mesh, span, to: (reach) => reach.near }
  })
}

/** What stops a walker: trunks, rocks, stumps, logs and dead trees */
export function solidsOf(layout: WoodLayout): Solid[] {
  return [
    ...layout.trees.filter((t) => t.kind !== 'bush').map((t) => ({ x: t.x, z: t.z, r: t.r })),
    ...layout.rocks.map((r) => ({ x: r.x, z: r.z, r: r.r * 0.72 })),
    ...layout.stumps.map((s) => ({ x: s.x, z: s.z, r: s.radius * 1.15 })),
    ...layout.logs.map((l) => ({ x: l.x, z: l.z, w: l.length, d: l.radius * 2 + 0.1, turn: l.yaw })),
    ...layout.snags.map((s) => ({ x: s.x, z: s.z, r: 0.32 })),
  ]
}
