import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { CRYSTALS, FLOOR, type Crystal } from './iceCaveLayout'

/** Seven crystals with shards at their feet, cut from Vergil190202's CrystalPack (CC-BY, scripts/bake-crystals.mjs) */

/** One of the pack's crystals, `h` tall and `r` round, standing on the origin; `aLocal` is height along it, `aFace` a
 * steady random per facet so each face catches the light its own way */
function cut(shape: THREE.BufferGeometry, r: number, h: number): THREE.BufferGeometry {
  const g = shape.clone()
  g.computeBoundingBox()
  const box = g.boundingBox as THREE.Box3
  const across = Math.max(box.max.x - box.min.x, box.max.z - box.min.z)
  const local = Float32Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.position.getY(i))
  const normal = g.attributes.normal
  const face = Float32Array.from({ length: normal.count }, (_, i) => {
    const v = Math.sin(normal.getX(i) * 12.9898 + normal.getY(i) * 78.233 + normal.getZ(i) * 37.719) * 43758.5453
    return v - Math.floor(v)
  })
  g.applyMatrix4(new THREE.Matrix4().makeScale((2 * r) / across, h, (2 * r) / across))
  g.setAttribute('aLocal', new THREE.BufferAttribute(local, 1))
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 1))
  return g
}

function placed(g: THREE.BufferGeometry, id: number, at: [number, number, number], lean: [number, number], turn: number) {
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean[0], turn, lean[1], 'YXZ')).setPosition(...at))
  g.setAttribute('aId', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1))
  return g
}

/** All seven with their shards, one geometry; `aId` says which crystal a vertex sings with. `shapes`: the baked pack. */
export function crystalGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const shape = (k: number) => shapes[k % shapes.length]
  const random = seededRandom(1234)
  const parts: THREE.BufferGeometry[] = []
  CRYSTALS.forEach((c: Crystal, i) => {
    const y = FLOOR + 0.02
    parts.push(placed(cut(shape(i), c.r, c.h), i, [c.x, y, c.z], c.lean, random() * 3))
    for (let s = 0; s < 3; s++) {
      const a = random() * Math.PI * 2
      const near = c.r * (1.5 + random())
      const h = c.h * (0.2 + 0.2 * random())
      parts.push(placed(cut(shape(i + s + 2), c.r * 0.38, h), i, [c.x + Math.cos(a) * near, y - 0.02, c.z + Math.sin(a) * near], [Math.sin(a) * 0.5, Math.cos(a) * 0.5], random() * 3))
    }
  })
  return mergeGeometries(parts)
}
