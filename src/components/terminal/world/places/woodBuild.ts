import * as THREE from 'three'
import { seededRandom } from '../../random'
import type { Solid } from '../colliders'
import { groundAt } from '../terrain'
import { BIRCH_SHAPES, birchGeometry } from './woodBirch'
import { layoutWood, type Tree, type WoodLayout } from './woodLayout'
import { frondTexture } from './woodFrond'
import { MeshBuilder, placed } from './woodMesh'
import { boulderGeometry, logGeometry, snagGeometry, stumpGeometry } from './woodRocks'
import { swayMaterial } from './woodShader'
import type { Crown, ShakeTarget } from './woodShake'
import { SPRUCE_H, SPRUCE_SHAPES, bushGeometry, spruceGeometry } from './woodSpruce'
import { addTrail } from './woodTracks'

export type Planted = {
  meshes: THREE.InstancedMesh[]
  targets: ShakeTarget[]
  crowns: Crown[]
  /** For each shakeable tree: where its trunk stands */
  shakeAt: { x: number; y: number; z: number; height: number }[]
}

type Bucket = { kind: Tree['kind']; variant: number; group: number; trees: Tree[] }

type Skins = Record<'spruce' | 'birch' | 'bush' | 'prop', THREE.MeshStandardMaterial>
let skins: Skins | null = null

/** Made on first use: painting the needles wants a browser */
function materials(): Skins {
  if (skins) return skins
  const needles = frondTexture()
  skins = {
    spruce: swayMaterial({ height: SPRUCE_H, amp: 0.13, flutter: 0.012, shake: true, key: 'spruce', needles }),
    birch: swayMaterial({ height: 5, amp: 0.11, flutter: 0.022, shake: false, key: 'birch' }),
    bush: swayMaterial({ height: 1, amp: 0.02, flutter: 0.012, shake: false, key: 'bush', needles }),
    prop: swayMaterial({ height: 1, amp: 0, flutter: 0, shake: false, key: 'prop' }),
  }
  return skins
}

function bucketsOf(trees: Tree[]): Bucket[] {
  const buckets = new Map<string, Bucket>()
  trees.forEach((t) => {
    const key = `${t.kind}-${t.variant}-${t.group}`
    if (!buckets.has(key)) buckets.set(key, { kind: t.kind, variant: t.variant, group: t.group, trees: [] })
    buckets.get(key)?.trees.push(t)
  })
  return [...buckets.values()]
}

const MODELS = new Map<string, THREE.BufferGeometry>()
function modelOf(kind: Tree['kind'], variant: number): THREE.BufferGeometry {
  const key = `${kind}-${variant}`
  let g = MODELS.get(key)
  if (!g) {
    g = kind === 'spruce' ? spruceGeometry(SPRUCE_SHAPES[variant], 100 + variant) : kind === 'birch' ? birchGeometry(BIRCH_SHAPES[variant], 200 + variant) : bushGeometry(300)
    MODELS.set(key, g)
  }
  return g
}

const SCRATCH = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), p: new THREE.Vector3(), s: new THREE.Vector3() }

function setTree(mesh: THREE.InstancedMesh, i: number, t: Tree) {
  const { m, q, e, p, s } = SCRATCH
  q.setFromEuler(e.set(t.tiltX, t.yaw, t.tiltZ))
  mesh.setMatrixAt(i, m.compose(p.set(t.x, groundAt(t.x, t.z) - 0.04, t.z), q, s.set(t.sxz, t.sy, t.sxz)))
}

/** Every tree as instances, a mesh for each kind of tree in each part of the world, so what is behind you is not drawn */
export function plant(layout: WoodLayout = layoutWood()): Planted {
  const planted: Planted = { meshes: [], targets: [], crowns: [], shakeAt: [] }
  bucketsOf(layout.trees).forEach(({ kind, variant, trees }) => {
    const geometry = modelOf(kind, variant).clone()
    const mesh = new THREE.InstancedMesh(geometry, materials()[kind], trees.length)
    const load = new THREE.InstancedBufferAttribute(new Float32Array(trees.length * 2), 2).setUsage(THREE.DynamicDrawUsage)
    if (kind === 'spruce') geometry.setAttribute('aLoad', load)
    trees.forEach((t, i) => {
      setTree(mesh, i, t)
      if (kind !== 'spruce') return
      const reach = SPRUCE_SHAPES[variant].reach * t.sxz
      planted.crowns.push({ x: t.x, z: t.z, height: SPRUCE_H * t.sy, reach })
      if (t.shake) {
        planted.targets.push({ attr: load, index: i, x: t.x, z: t.z, height: SPRUCE_H * t.sy, reach })
        planted.shakeAt.push({ x: t.x, y: groundAt(t.x, t.z), z: t.z, height: SPRUCE_H * t.sy })
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    planted.meshes.push(mesh)
  })
  return planted
}

/** Boulders, stumps, logs, dead trees and tracks of one part of the land, as a single mesh */
export function furnish(layout: WoodLayout, lone: boolean): THREE.Mesh {
  const b = new MeshBuilder()
  const random = seededRandom(lone ? 77 : 78)
  layout.boulders.filter((r) => r.lone === lone).forEach((r) => {
    b.append(placed(boulderGeometry(r.seed, r.w, r.h, r.d), [r.x, groundAt(r.x, r.z) + r.h * 0.12, r.z], random() * 6.28))
  })
  layout.stumps.filter((s) => s.lone === lone).forEach((s) => b.append(placed(stumpGeometry(s.seed, s.radius, s.height), [s.x, groundAt(s.x, s.z), s.z], random() * 6.28)))
  if (!lone) {
    layout.logs.forEach((l) => {
      const [cx, cz] = [Math.cos(l.yaw) * l.length * 0.5, -Math.sin(l.yaw) * l.length * 0.5]
      const [y0, y1] = [groundAt(l.x - cx, l.z - cz), groundAt(l.x + cx, l.z + cz)]
      b.append(placed(logGeometry(l.seed, l.length, l.radius), [l.x, Math.min(y0, y1) + Math.abs(y1 - y0) / 2 - l.radius * 0.35, l.z], l.yaw, Math.atan2(y1 - y0, l.length)))
    })
    layout.snags.forEach((s) => b.append(placed(snagGeometry(s.seed), [s.x, groundAt(s.x, s.z) - 0.05, s.z], s.yaw)))
    layout.trails.forEach((t) => addTrail(b, t))
  }
  const mesh = new THREE.Mesh(b.build(), materials().prop)
  mesh.receiveShadow = true
  mesh.castShadow = !lone
  return mesh
}

/** What stops a walker: trunks, rocks, stumps, logs and dead trees */
export function solidsOf(layout: WoodLayout): Solid[] {
  return [
    ...layout.trees.filter((t) => t.kind !== 'bush').map((t) => ({ x: t.x, z: t.z, r: t.r })),
    ...layout.boulders.map((r) => ({ x: r.x, z: r.z, r: Math.max(r.w, r.d) * 0.78 })),
    ...layout.stumps.map((s) => ({ x: s.x, z: s.z, r: s.radius * 1.15 })),
    ...layout.logs.map((l) => ({ x: l.x, z: l.z, w: l.length, d: l.radius * 2 + 0.1, turn: l.yaw })),
    ...layout.snags.map((s) => ({ x: s.x, z: s.z, r: 0.32 })),
  ]
}
