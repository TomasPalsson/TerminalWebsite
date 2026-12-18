import * as THREE from 'three'
import { seededRandom } from '../../random'
import type { Part } from '../../room/geometry'
import { skin, type Sdf } from '../../room/cat/surfaceNets'
import { smoothstep } from '../terrain'
import { NAVE, RIDGE } from './churchLayout'
import { meltMax, noise3 } from './farmSdf'

/**
 * The turf of the church: thick sod walls leaning in along both sides and the roof they carry, grown into one. It
 * is a distance field skinned the way the farm's turf houses are (farmTurf.ts), in the church's own frame. Snow lies
 * on what faces up; where the roof is too steep to hold it the winter grass shows through. The walls are only the
 * dark core here: churchSods.ts faces them with cut sods.
 */

const SNOW = new THREE.Color('#dfe9f5')
/** Winter grass: what the summer left standing, dry and tawny, greener only deep in the sward */
const GRASS = [new THREE.Color('#7a6c3a'), new THREE.Color('#8a7a44'), new THREE.Color('#5f5a30'), new THREE.Color('#6a6034')]
const EARTH = new THREE.Color('#231d17')
/** How thick the sods lie on the roof boards */
export const SOD = 0.34
/** The turf stops short of both gables, so the boards stand a hand proud of it */
export const SET_BACK = 0.1
/** How much the roof drops for every metre out from the ridge */
const SLOPE = NAVE.rise / (NAVE.w / 2)
/** The roof runs on past the timber this far, onto the top of the sod walls */
const EAVE = 0.6
/**
 * The sod walls: how far from the ridge line their outer face begins under the eave, how high that is, and how
 * far the face goes out for every metre down (they lean in, as a wall of cut turf must)
 */
export const WALL = { out: NAVE.w / 2 + EAVE, top: NAVE.wall + SOD - EAVE * SLOPE, batter: 0.3 } as const

/** How far from the ridge line the face of a sod wall is at a height */
export const faceAt = (y: number): number => WALL.out + (WALL.top - y) * WALL.batter

/** How high the turf stands at a distance from the ridge line: down the roof to the eaves, then down the leaning wall to the ground */
export function turfTop(across: number): number {
  const a = Math.abs(across)
  return a < WALL.out ? RIDGE + SOD - a * SLOPE : WALL.top - (a - WALL.out) / WALL.batter
}

/** The whole mass: under `turfTop`, between the gables; the roof lumpy as grown sward is, the walls nearly true under their facing of cut sods */
export function turfField(): Sdf {
  return (x, y, z) => {
    // How steep the top is here says how far under it a point really is
    const steep = Math.abs(turfTop(x + 0.05) - turfTop(x - 0.05)) / 0.1
    const under = (y - turfTop(x)) / Math.hypot(1, Math.min(steep, 4))
    const ends = Math.abs(z) - (NAVE.l / 2 - SET_BACK)
    const roof = 0.3 + 0.7 * smoothstep(WALL.out + 0.1, WALL.out - 0.3, Math.abs(x))
    const lumps = ((noise3(x * 1.1 + 9, y * 1.1, z * 1.1) - 0.5) * 0.2 + (noise3(x * 3.1, y * 3.1 + 4, z * 3.1) - 0.5) * 0.07) * roof
    // The ridge and the eaves are rounded off, as a roof of sods is; the ends are cut square
    return meltMax(meltMax(under - 0.03, ends, 0.08), -(y + 1.3), 0.1) + lumps * smoothstep(0.02, 0.3, -ends)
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
    const snow = smoothstep(0.5, 0.78, lie)
    const grass = GRASS[Math.floor(noise3(x * 3.1, y * 3.1, z * 3.1) * 3.99)]
    // Between the cut sods of the walls it is all dark earth
    const wall = Math.abs(x) > WALL.out - 0.05 && nor.getY(i) < 0.55
    c.copy(wall ? EARTH : grass).multiplyScalar(0.75 + noise3(x * 14, y * 14, z * 14) * 0.5).lerp(SNOW, snow)
    c.toArray(colors, i * 3)
    // Snow is thick: it puffs the surface out where it lies
    const lift = snow * 0.06
    pos.setXYZ(i, x + nor.getX(i) * lift, y + nor.getY(i) * lift, z + nor.getZ(i) * lift)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

/** The turf, skinned and coloured, with the attributes the stone material reads left at nothing: it is told apart by colour */
export function turfGeometry(cell = 0.24): THREE.BufferGeometry {
  const reach = faceAt(-1.3) + 0.4
  const g = skin(turfField(), { min: [-reach, -1.0, -NAVE.l / 2 - 0.3], max: [reach, RIDGE + SOD + 0.6, NAVE.l / 2 + 0.3] }, cell)
  g.deleteAttribute('uv')
  paint(g)
  const flat = g.toNonIndexed()
  for (const name of ['aLook', 'aCoat']) flat.setAttribute(name, new THREE.BufferAttribute(new Float32Array(flat.attributes.position.count * 3), 3))
  return flat
}

/** Sprigs of dead grass standing out of the snow where the turf shows, so the roof has a ragged edge against the sky */
export function tufts(g: THREE.BufferGeometry, most = 90): Part[] {
  const [pos, col, nor] = [g.attributes.position, g.attributes.color, g.attributes.normal]
  const random = seededRandom(13)
  const out: Part[] = []
  for (let i = 0; i < pos.count && out.length < most * 5; i += 3) {
    const bare = col.getY(i) < 0.6 && col.getY(i) > col.getZ(i) && nor.getY(i) > 0.25 && Math.abs(pos.getX(i)) < WALL.out
    if (!bare || random() > 0.35) continue
    for (let k = 0; k < 5; k++) {
      out.push({
        shape: new THREE.CylinderGeometry(0.001, 0.009, 0.14 + random() * 0.16, 3, 1, true),
        color: random() < 0.5 ? '#c2b97c' : '#9a9a58',
        at: [pos.getX(i) + (random() - 0.5) * 0.1, pos.getY(i) + 0.05, pos.getZ(i) + (random() - 0.5) * 0.1],
        turn: [(random() - 0.5) * 1.1, 0, (random() - 0.5) * 1.1],
      })
    }
  }
  return out
}
