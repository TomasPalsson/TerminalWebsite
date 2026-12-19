import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { pilot } from './pilot'
import { type Blast, ZAP_CAP, ZAP_POINTS, SHARD_CAP, shards, zaps } from './fxPool'

/** Pool -> GPU buffers. Shared scratch objects only: nothing here allocates. */

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const S = new THREE.Vector3()

const SHRINK = 0.3
const SUB = 6
const WOBBLE = 0.35
const STRANDS = 2

/** Vertices a line buffer for every zap needs at most */
export const ZAP_VERTS = ZAP_CAP * STRANDS * (ZAP_POINTS - 1) * SUB * 2

export function writeShards(mesh: THREE.InstancedMesh) {
  const { pos, life, size, spin, color } = shards
  const hues = (mesh.instanceColor as THREE.InstancedBufferAttribute).array as Float32Array
  const mats = mesh.instanceMatrix.array as Float32Array
  let n = 0
  for (let i = 0; i < SHARD_CAP; i++) {
    if (life[i] <= 0) continue
    const f = Math.min(1, life[i] / SHRINK)
    const k = f * size[i]
    E.set(spin[i] * 1.3, spin[i], 0)
    M.compose(P.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), Q.setFromEuler(E), S.set(k, k * 2.2, k * 0.5))
    M.toArray(mats, n * 16)
    hues.set([color[i * 3] * f, color[i * 3 + 1] * f, color[i * 3 + 2] * f], n * 3)
    n++
  }
  mesh.count = n
  mesh.instanceMatrix.needsUpdate = true
  ;(mesh.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true
}

/** `how` says what the pool draws: floor rings, spheres and fireballs swell, beams stay planted at the pilot's feet */
export function writeBlasts(mesh: THREE.InstancedMesh, items: Blast[], how: 'ring' | 'sphere' | 'fire' | 'beam') {
  const hues = (mesh.instanceColor as THREE.InstancedBufferAttribute).array as Float32Array
  const mats = mesh.instanceMatrix.array as Float32Array
  let n = 0
  // Additive light stacks: past a handful of live balls, each gets dimmer so a crowd of them never turns the view white
  let live = 0
  for (let i = 0; i < items.length; i++) if (items[i].life > 0) live++
  const crowd = how === 'sphere' || how === 'fire' ? 1 / Math.sqrt(Math.max(1, live / 5)) : 1
  for (let i = 0; i < items.length; i++) {
    const b = items[i]
    if (b.life <= 0) continue
    const t = 1 - b.life / b.max
    const grow = Math.max(0.04, 1 - (1 - t) ** 3)
    // Beams are a knee-high wall of light racing outward from your feet: always below the eye, so they never wall off the view
    const fade = crowd * (how === 'sphere' ? (1 - t) * (1 - t) * 0.35 : how === 'fire' ? 1 - t * t : how === 'beam' ? (1 - t) ** 2 * 0.9 : 1 - t)
    const wide = b.r * (1 + 7 * t)
    if (how === 'beam') mats.set([wide, 0, 0, 0, 0, 0.9 * (1 - t), 0, 0, 0, 0, wide, 0, pilot.x, pilot.y - 1.6, pilot.z, 1], n * 16)
    else {
      const s = b.r * grow
      mats.set([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, b.x, b.y + (how === 'ring' ? 0.06 : 0), b.z, 1], n * 16)
    }
    hues.set([b.color[0] * fade, b.color[1] * fade, b.color[2] * fade], n * 3)
    n++
  }
  mesh.count = n
  mesh.visible = n > 0
  mesh.instanceMatrix.needsUpdate = true
  ;(mesh.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true
}

/** Lightning is redrawn crooked every frame: each leg is cut into short pieces and shaken sideways */
export function writeZaps(line: THREE.LineSegments) {
  const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute
  const out = attr.array as Float32Array
  const { pts, life, count } = zaps
  let v = 0
  for (let z = 0; z < ZAP_CAP; z++) {
    if (life[z] <= 0) continue
    for (let strand = 0; strand < STRANDS; strand++) {
      for (let k = 0; k + 1 < count[z]; k++) {
        const a = (z * ZAP_POINTS + k) * 3
        const b = a + 3
        let px = pts[a]
        let py = pts[a + 1]
        let pz = pts[a + 2]
        for (let j = 1; j <= SUB; j++) {
          const t = j / SUB
          const w = j < SUB ? WOBBLE : 0
          const cx = pts[a] + (pts[b] - pts[a]) * t + (Math.random() - 0.5) * w
          const cy = pts[a + 1] + (pts[b + 1] - pts[a + 1]) * t + (Math.random() - 0.5) * w
          const cz = pts[a + 2] + (pts[b + 2] - pts[a + 2]) * t + (Math.random() - 0.5) * w
          out[v] = px
          out[v + 1] = py
          out[v + 2] = pz
          out[v + 3] = cx
          out[v + 4] = cy
          out[v + 5] = cz
          v += 6
          px = cx
          py = cy
          pz = cz
        }
      }
    }
  }
  line.geometry.setDrawRange(0, v / 3)
  attr.needsUpdate = true
}

/** A bright core with a soft cone trail behind it (towards -z), colours baked per vertex; the trail fades to black at its tip */
export function trailedGeometry(core: THREE.BufferGeometry, coreColor: [number, number, number], trailLen: number, trailR: number, trailColor: [number, number, number]) {
  const trail = new THREE.ConeGeometry(trailR, trailLen, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -trailLen / 2)
  const tip = -trailLen * 0.99
  const paint = (g: THREE.BufferGeometry, color: number[], tipOff: boolean) => {
    const p = g.getAttribute('position')
    const c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const k = tipOff && p.getZ(i) < tip ? 0 : 1
      c.set([color[0] * k, color[1] * k, color[2] * k], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    return g.index ? g.toNonIndexed() : g
  }
  return mergeGeometries([paint(core.clone(), coreColor, false), paint(trail, trailColor, true)].map((g) => g.deleteAttribute('uv').deleteAttribute('normal')))!
}
