import * as THREE from 'three'
import { seededRandom } from '../../random'
import { type Part } from '../../room/geometry'
import { skin, type Sdf } from '../../room/cat/surfaceNets'
import { HOUSE, FX, FZ } from './farmLayout'
import { ellipsoid, meltMax, noise3, unionOf } from './farmSdf'
import { levelOf, smoothstep } from '../terrain'

const SNOW = new THREE.Color('#dfe9f5')
const GRASS = [new THREE.Color('#566a38'), new THREE.Color('#62703c'), new THREE.Color('#44562f'), new THREE.Color('#6f6e40')]
const EARTH = new THREE.Color('#2f2a24')

/** One turf house in its own space: x from the front inwards, y up from the ground, z across. Thick low walls under a steep grass roof. */
function houseField(cz: number): Sdf {
  return (x, y, z) => {
    const dz = z - cz
    const roof = 0.666 * (Math.abs(dz) - 2.35) + 0.7455 * (y - 1.0)
    const wall = Math.abs(dz) - HOUSE.width / 2
    const walls = meltMax(roof, wall, 0.3)
    return meltMax(meltMax(meltMax(walls, -x, 0.1), x - HOUSE.depth, 0.35), -(y + 0.9), 0.1)
  }
}

/** All three houses, joined, with the hillside piled up behind them and the turf lumpy where nobody will lay boards */
export function turfField(): Sdf {
  const houses = HOUSE.zs.map(houseField)
  const bank = ellipsoid([HOUSE.depth + 0.6, 0.1, 0], [2.6, 2.4, 7.4])
  const joined = unionOf([...houses, bank], 0.4)
  return (x, y, z) => {
    const lumps = (noise3(x * 0.9, y * 0.9, z * 0.9) - 0.5) * 0.34 + (noise3(x * 2.6, y * 2.6, z * 2.6) - 0.5) * 0.07
    return joined(x, y, z) + lumps * smoothstep(0.1, 0.9, x)
  }
}

/** Snow lies on what faces up and fills the hollows; steep and sheltered turf shows through, dark */
function paint(g: THREE.BufferGeometry) {
  const [pos, nor] = [g.attributes.position, g.attributes.normal]
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const lie = nor.getY(i) + (noise3(x * 2.4, y * 2.4, z * 2.4) - 0.5) * 0.5 + (noise3(x * 7, y * 7, z * 7) - 0.5) * 0.3
    const snow = smoothstep(0.56, 0.84, lie) * (y > -0.1 ? 1 : 0.4)
    const grass = GRASS[Math.floor(noise3(x * 3.1, y * 3.1, z * 3.1) * 3.99)]
    c.copy(y < 0.35 && lie < 0.5 ? EARTH : grass).multiplyScalar(0.75 + noise3(x * 14, y * 14, z * 14) * 0.5).lerp(SNOW, snow)
    c.toArray(colors, i * 3)
    // Snow is thick: it puffs the surface out where it lies
    const lift = snow * 0.07
    pos.setXYZ(i, x + nor.getX(i) * lift, y + nor.getY(i) * lift, z + nor.getZ(i) * lift)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

/** Sprigs of dead grass standing out of the snow where the turf shows, so the roofs have a ragged edge against the sky */
export function tufts(g: THREE.BufferGeometry): Part[] {
  const [pos, col, nor] = [g.attributes.position, g.attributes.color, g.attributes.normal]
  const random = seededRandom(3)
  const out: Part[] = []
  for (let i = 0; i < pos.count && out.length < 120; i += 3) {
    const bare = col.getY(i) < 0.6 && nor.getY(i) > 0.25 && pos.getY(i) > 0.3
    if (!bare || random() > 0.35) continue
    for (let k = 0; k < 3; k++)
      out.push({ shape: new THREE.CylinderGeometry(0.002, 0.012, 0.2 + random() * 0.14, 3, 1, true), color: random() < 0.5 ? '#c2b97c' : '#9a9a58', at: [pos.getX(i) + (random() - 0.5) * 0.1, pos.getY(i) + 0.08, pos.getZ(i) + (random() - 0.5) * 0.1], turn: [(random() - 0.5) * 0.7, 0, (random() - 0.5) * 0.7] })
  }
  return out
}

/** The turf mass of the three houses, placed in the world and coloured */
export function turfGeometry(cell = 0.34): THREE.BufferGeometry {
  const g = skin(turfField(), { min: [-0.3, -0.45, -7], max: [9.9, 3.5, 7] }, cell)
  g.deleteAttribute('uv')
  paint(g)
  // Set back a hand, so the boards of the fronts stand clear of it
  g.translate(FX + HOUSE.front + 0.06, levelOf('farm'), FZ)
  return g
}
