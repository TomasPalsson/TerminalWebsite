import * as THREE from 'three'
import { seededRandom } from '../../random'
import { CZ, DROPS, DROP_TIP, FLOOR, LAMP_AT } from './iceCaveLayout'

/** Points: the drops (kind 0, seed = which drop), the lantern's flame (kind 1) and ice dust in the air (kind 2) */
export function sparkGeometry(): THREE.BufferGeometry {
  const random = seededRandom(8)
  const pos: number[] = []
  const kind: number[] = []
  const seed: number[] = []
  DROPS.forEach((d, i) => {
    pos.push(d.x, DROP_TIP, d.z)
    kind.push(0)
    seed.push(i)
  })
  pos.push(LAMP_AT[0], LAMP_AT[1] - 0.04, LAMP_AT[2])
  kind.push(1)
  seed.push(0.3)
  for (let i = 0; i < 70; i++) {
    pos.push(72.5 + random() * 7.5, FLOOR + 0.4 + random() * 2.8, CZ + (random() - 0.5) * 3)
    kind.push(2)
    seed.push(random())
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1))
  return g
}
