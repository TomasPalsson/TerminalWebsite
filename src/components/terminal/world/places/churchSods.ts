import * as THREE from 'three'
import { seededRandom } from '../../random'
import type { Part } from '../../room/geometry'
import { NAVE, landAt } from './churchLayout'
import { SET_BACK, WALL, faceAt } from './churchTurf'
import { made } from './farmSurface'

/**
 * The facing of the church's sod walls, in the church's frame. They are laid as such walls are in the north of
 * Iceland (klömbruhnaus): wedges of turf cut from the bog set on the slant, every course leaning the other way from
 * the one under it, so that the wall shows a herringbone, with a long thin strip of turf (strengur) laid level
 * between courses to tie them. The ends, beside the timber gables, show the same sods from the side: flat layers.
 * Under the eaves the roof's dead grass hangs over the edge.
 */

/** Cut turf, dry: peat brown, with the paler line of last summer's roots through it */
const SODS = ['#3f3528', '#4b3f2c', '#342c22', '#55482f', '#463b2a']
const STRIPS = ['#5e5132', '#54482e', '#685a38']
const STRAW = ['#c2b97c', '#a89c5e', '#8f8650']
/** One sod as it shows in the wall: how thick, how long up the slant, and how deep it is set */
const SOD = { thick: 0.12, long: 0.31, deep: 0.2 } as const
/** Radians a sod leans from upright */
export const LEAN = 0.72
/** How much of the wall's height one course and the strip over it take, measured up the leaning face */
export const COURSE = SOD.long * Math.cos(LEAN) + SOD.thick * Math.sin(LEAN) + 0.05
/** Where the lowest course begins: below the snow everywhere, so the wall has no gap at its foot */
const FOOT = -0.75
/** The face leans in by this much */
const BATTER = Math.atan(WALL.batter)
const HALF = NAVE.l / 2 - SET_BACK

const [MOVE, TILT] = [new THREE.Matrix4(), new THREE.Matrix4()]

/** A sod is cut with a spade, not sawn: a block with none of its corners quite where a box has them */
function sod(deep: number, long: number, thick: number, random: () => number, rough = 0.022): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(deep, long, thick)
  const p = g.attributes.position
  const shifts = Array.from({ length: 8 }, () => [(random() - 0.5) * rough * 2, (random() - 0.5) * rough * 2, (random() - 0.5) * rough])
  for (let i = 0; i < p.count; i++) {
    const [dx, dy, dz] = shifts[(p.getX(i) > 0 ? 1 : 0) + (p.getY(i) > 0 ? 2 : 0) + (p.getZ(i) > 0 ? 4 : 0)]
    p.setXYZ(i, p.getX(i) + (p.getX(i) > 0 ? dx : 0), p.getY(i) + dy, p.getZ(i) + dz)
  }
  g.computeVertexNormals()
  return g
}

/** A shape laid on the face of the wall on one side (-1 or 1) at a height, turned `lean` in the plane of the face and standing `proud` of it */
function onFace(shape: THREE.BufferGeometry, side: number, y: number, z: number, lean: number, proud: number): THREE.BufferGeometry {
  MOVE.makeRotationZ(side * BATTER).multiply(TILT.makeRotationX(lean))
  return shape.applyMatrix4(MOVE.setPosition(side * (faceAt(y) + proud), y, z))
}

/** How high up the wall the middle of a course is */
export const courseAt = (course: number): number => FOOT + (course + 0.5) * COURSE * Math.cos(BATTER)
/** As many courses as fit under the eave */
export const COURSES = Math.floor((WALL.top - 0.06 - FOOT) / (COURSE * Math.cos(BATTER)))

/** One long side of herringbone: every sod of every course, and the strips between */
function herringbone(side: number, random: () => number): Part[] {
  const out: Part[] = []
  const step = SOD.thick / Math.cos(LEAN) + 0.012
  for (let course = 0; course < COURSES; course++) {
    const y = courseAt(course)
    const way = course % 2 ? 1 : -1
    for (let z = -HALF + step * 0.6; z < HALF - step * 0.4; z += step) {
      if (y + COURSE / 2 < landAt(side * faceAt(y), z) - 0.05) continue
      const shape = sod(SOD.deep, SOD.long * (0.9 + random() * 0.18), SOD.thick * (0.92 + random() * 0.14), random)
      out.push({ shape: onFace(shape, side, y, z + (random() - 0.5) * 0.02, way * (LEAN + (random() - 0.5) * 0.12), 0.01 + random() * 0.05), color: SODS[Math.floor(random() * SODS.length)] })
    }
    // The strip over the course, in lengths, none quite level with the next
    const top = y + (COURSE / 2 - 0.025) * Math.cos(BATTER)
    for (let k = 0; k < 6; k++) {
      const z = -HALF + ((k + 0.5) * 2 * HALF) / 6
      if (top < landAt(side * faceAt(top), z) - 0.1) continue
      out.push({ shape: onFace(sod(SOD.deep, 0.05, HALF / 3 + 0.03, random, 0.012), side, top + (random() - 0.5) * 0.02, z, (random() - 0.5) * 0.03, 0.03 + random() * 0.035), color: STRIPS[(course + k) % STRIPS.length] })
    }
  }
  return out
}

/** One end of a wall, beside a gable: the sods seen from the side, layer on layer from the timber out to the leaning face */
function wallEnd(side: number, end: number, random: () => number): Part[] {
  const out: Part[] = []
  const inner = NAVE.w / 2 + 0.04
  for (let y = FOOT + 0.07, k = 0; y < WALL.top - 0.04; y += 0.14, k++) {
    if (y < landAt(side * faceAt(y), end * HALF) - 0.1) continue
    const outer = faceAt(y) + 0.02 + random() * 0.03
    out.push({ shape: sod(outer - inner, 0.13, 0.16, random, 0.012), color: k % 3 === 2 ? STRIPS[k % STRIPS.length] : SODS[Math.floor(random() * SODS.length)], at: [(side * (outer + inner)) / 2, y, end * (HALF - 0.03 + random() * 0.03)] })
  }
  return out
}

/** Last summer's grass along one eave, hanging out over the wall */
function fringe(side: number, random: () => number): Part[] {
  const out: Part[] = []
  for (let z = -HALF + 0.08; z < HALF - 0.05; z += 0.03 + random() * 0.05) {
    const long = 0.12 + random() * 0.16
    const droop = 1.5 + random() * 1.0
    out.push({
      shape: new THREE.CylinderGeometry(0.001, 0.009, long, 3, 1, true),
      color: STRAW[Math.floor(random() * STRAW.length)],
      at: [side * (WALL.out + 0.04 + Math.sin(droop) * long * 0.4), WALL.top + 0.03 + Math.cos(droop) * long * 0.4, z],
      turn: [(random() - 0.5) * 0.9, 0, -side * droop],
    })
  }
  return out
}

/** All the cut turf that shows: both long walls, their four ends, and the grass over the eaves */
export function sodParts(): Part[] {
  const random = seededRandom(211)
  const turf = [-1, 1].flatMap((side) => [...herringbone(side, random), ...[-1, 1].flatMap((end) => wallEnd(side, end, random))])
  return [...made('plain', turf), ...[-1, 1].flatMap((side) => fringe(side, random))]
}
