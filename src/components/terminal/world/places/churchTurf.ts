import * as THREE from 'three'
import { seededRandom } from '../../random'
import type { Part } from '../../room/geometry'
import { skin, type Sdf } from '../../room/cat/surfaceNets'
import { smoothstep } from '../terrain'
import { NAVE, RIDGE, TURF } from './churchLayout'
import { meltMax, noise3 } from './farmSdf'

/**
 * The turf of the church: thick sod walls leaning in along both sides and the roof they carry, grown into one. It
 * is a distance field skinned the way the farm's turf houses are (farmTurf.ts), in the church's own frame. Snow lies
 * on what faces up; where the roof is too steep to hold it the winter grass shows through.
 */

const SNOW = new THREE.Color('#dfe9f5')
const GRASS = [new THREE.Color('#566a38'), new THREE.Color('#62703c'), new THREE.Color('#44562f'), new THREE.Color('#6f6e40')]
const EARTH = new THREE.Color('#2f2a24')
/** How thick the sods lie on the roof boards */
export const SOD = 0.34
/** The turf stops short of both gables, so the boards stand a hand proud of it */
const SET_BACK = 0.1

/** How far down the outside of a sod wall is, at a share `t` of the way out from the eaves: steep at the top, spread at the foot */
const flare = (t: number) => Math.min(1, Math.max(0, t)) ** 0.62

/** How high the turf stands at a distance from the ridge line: down the roof to the eaves, then down the leaning wall to the ground */
export function turfTop(across: number): number {
  const a = Math.abs(across)
  const eave = NAVE.wall + SOD
  if (a < NAVE.w / 2) return RIDGE + SOD - (a / (NAVE.w / 2)) * NAVE.rise
  return eave - flare((a - NAVE.w / 2) / TURF) * (eave + 0.9)
}

/** The whole mass: under `turfTop`, between the gables, lumpy as cut sods are */
export function turfField(): Sdf {
  return (x, y, z) => {
    // How steep the top is here says how far under it a point really is
    const steep = Math.abs(turfTop(x + 0.05) - turfTop(x - 0.05)) / 0.1
    const under = (y - turfTop(x)) / Math.hypot(1, Math.min(steep, 4))
    const ends = Math.abs(z) - (NAVE.l / 2 - SET_BACK)
    const lumps = (noise3(x * 1.1 + 9, y * 1.1, z * 1.1) - 0.5) * 0.22 + (noise3(x * 3.1, y * 3.1 + 4, z * 3.1) - 0.5) * 0.07
    // The ridge is rounded off, as a roof of sods is; the ends are cut square
    return meltMax(meltMax(under - 0.06, ends, 0.08), -(y + 1.3), 0.1) + lumps * smoothstep(0.02, 0.3, -ends)
  }
}

/** Snow on what faces up and in the hollows; steep and sheltered turf shows through, dark at the foot of the walls */
function paint(g: THREE.BufferGeometry) {
  const [pos, nor] = [g.attributes.position, g.attributes.normal]
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const lie = nor.getY(i) + (noise3(x * 2.4, y * 2.4, z * 2.4) - 0.5) * 0.55 + (noise3(x * 7, y * 7, z * 7) - 0.5) * 0.3
    const snow = smoothstep(0.38, 0.66, lie)
    const grass = GRASS[Math.floor(noise3(x * 3.1, y * 3.1, z * 3.1) * 3.99)]
    c.copy(y < 0.3 && lie < 0.45 ? EARTH : grass).multiplyScalar(0.75 + noise3(x * 14, y * 14, z * 14) * 0.5).lerp(SNOW, snow)
    c.toArray(colors, i * 3)
    // Snow is thick: it puffs the surface out where it lies
    const lift = snow * 0.06
    pos.setXYZ(i, x + nor.getX(i) * lift, y + nor.getY(i) * lift, z + nor.getZ(i) * lift)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

/** The turf, skinned and coloured, with the attributes the stone material reads left at nothing: it is told apart by colour */
export function turfGeometry(cell = 0.24): THREE.BufferGeometry {
  const reach = NAVE.w / 2 + TURF + 0.4
  const g = skin(turfField(), { min: [-reach, -1.0, -NAVE.l / 2 - 0.3], max: [reach, RIDGE + SOD + 0.6, NAVE.l / 2 + 0.3] }, cell)
  g.deleteAttribute('uv')
  paint(g)
  const flat = g.toNonIndexed()
  for (const name of ['aLook', 'aCoat']) flat.setAttribute(name, new THREE.BufferAttribute(new Float32Array(flat.attributes.position.count * 3), 3))
  return flat
}

/** Sprigs of dead grass standing out of the snow where the turf shows, so the roof has a ragged edge against the sky */
export function tufts(g: THREE.BufferGeometry, most = 70): Part[] {
  const [pos, col, nor] = [g.attributes.position, g.attributes.color, g.attributes.normal]
  const random = seededRandom(13)
  const out: Part[] = []
  for (let i = 0; i < pos.count && out.length < most * 3; i += 3) {
    const bare = col.getY(i) < 0.6 && col.getY(i) > col.getZ(i) && nor.getY(i) > 0.25 && pos.getY(i) > 0.4
    if (!bare || random() > 0.2) continue
    for (let k = 0; k < 3; k++) {
      out.push({
        shape: new THREE.CylinderGeometry(0.002, 0.012, 0.2 + random() * 0.14, 3, 1, true),
        color: random() < 0.5 ? '#c2b97c' : '#9a9a58',
        at: [pos.getX(i) + (random() - 0.5) * 0.1, pos.getY(i) + 0.08, pos.getZ(i) + (random() - 0.5) * 0.1],
        turn: [(random() - 0.5) * 0.7, 0, (random() - 0.5) * 0.7],
      })
    }
  }
  return out
}
