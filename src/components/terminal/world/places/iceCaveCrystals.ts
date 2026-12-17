import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { CRYSTALS, FLOOR, type Crystal } from './iceCaveLayout'

/** Seven crystals, each a six sided column ending in a point, with shards at its foot; flat faces, one id per crystal */

/** A faceted crystal standing on the origin, `h` tall, as flat triangles */
function prism(r: number, h: number, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const sides = 6
  const shoulder = h * 0.66
  const base: [number, number, number][] = []
  const mid: [number, number, number][] = []
  for (let s = 0; s < sides; s++) {
    const th = (s / sides) * Math.PI * 2 + 0.3
    const rr = r * (0.9 + 0.2 * random())
    base.push([Math.cos(th) * rr, 0, Math.sin(th) * rr])
    mid.push([Math.cos(th) * rr * 1.04, shoulder * (0.94 + 0.12 * random()), Math.sin(th) * rr * 1.04])
  }
  const tip: [number, number, number] = [(random() - 0.5) * r * 0.5, h, (random() - 0.5) * r * 0.5]
  const pos: number[] = []
  const local: number[] = []
  const face: number[] = []
  const push = (p: [number, number, number], f: number) => {
    pos.push(...p)
    local.push(p[1] / h)
    face.push(f)
  }
  for (let s = 0; s < sides; s++) {
    const n = (s + 1) % sides
    const f = random()
    for (const t of [[base[s], base[n], mid[s]], [base[n], mid[n], mid[s]]]) t.forEach((p) => push(p, f))
    const g = random()
    ;[mid[s], mid[n], tip].forEach((p) => push(p, g))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aLocal', new THREE.Float32BufferAttribute(local, 1))
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 1))
  g.computeVertexNormals()
  return g
}

function placed(g: THREE.BufferGeometry, id: number, at: [number, number, number], lean: [number, number], turn: number) {
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean[0], turn, lean[1], 'YXZ')).setPosition(...at))
  g.setAttribute('aId', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1))
  return g
}

/** All seven with their shards, one geometry; `aId` says which crystal a vertex sings with */
export function crystalGeometry(): THREE.BufferGeometry {
  const random = seededRandom(1234)
  const parts: THREE.BufferGeometry[] = []
  CRYSTALS.forEach((c: Crystal, i) => {
    const y = FLOOR + 0.02
    parts.push(placed(prism(c.r, c.h, 100 + i), i, [c.x, y, c.z], c.lean, random() * 3))
    for (let s = 0; s < 3; s++) {
      const a = random() * Math.PI * 2
      const near = c.r * (1.5 + random())
      const h = c.h * (0.2 + 0.2 * random())
      parts.push(placed(prism(c.r * 0.38, h, 200 + i * 5 + s), i, [c.x + Math.cos(a) * near, y - 0.02, c.z + Math.sin(a) * near], [Math.sin(a) * 0.5, Math.cos(a) * 0.5], random() * 3))
    }
  })
  return mergeGeometries(parts)
}
