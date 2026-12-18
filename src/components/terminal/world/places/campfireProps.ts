import * as THREE from 'three'
import { box, lathe, rod, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { placed, rodBetween, sawnLog, snowGeometry, type V3 } from './campfireForms'
import { sleek, type Standing } from './dressLook'
import { billet, laid } from './firewood'

const SNOW = '#dfe9f5'
const IRON = '#17181b'
export const APEX: V3 = [0.05, 1.98, 0]
/** Where the kettle hangs: its middle, above the ground */
export const KETTLE_AT: V3 = [0.05, 0.86, 0]
/** The tip of its spout, relative to the fire */
export const SPOUT: V3 = [0.36, 0.95, -0.037]

/** Three poles lashed at the top, a chain, and a ring of links down to the kettle's handle */
export function tripodParts(): Part[] {
  const feet: [number, number][] = [[Math.PI + 0.1, 1.5], [0.95, 1.42], [-0.9, 1.46]]
  const parts: Part[] = feet.map(([a, r], i) =>
    rodBetween([Math.sin(a) * r, 0.02, Math.cos(a) * r], [APEX[0] + i * 0.012, APEX[1] + 0.18 - i * 0.05, i * 0.01], 0.034, ['#3a2a1c', '#33261a', '#3d2d1f'][i], 0.024, 8)
  )
  parts.push({ shape: rod(0.05, 0.1, 10), color: '#2a1f16', at: [APEX[0], APEX[1] + 0.02, 0] })
  // Hemp lashing at the join
  parts.push({ shape: rod(0.056, 0.05, 10), color: '#6d5a3c', at: [APEX[0], APEX[1] + 0.02, 0] })
  const link = new THREE.TorusGeometry(0.018, 0.0048, 5, 8).scale(1, 1.6, 1)
  for (let i = 0; i < 14; i++) parts.push(sleek({ shape: link, color: IRON, at: [APEX[0], APEX[1] - 0.1 - i * 0.052, 0], turn: [0, i % 2 ? Math.PI / 2 : 0, 0] }))
  return parts
}

/** A cast-iron camp kettle, sooted black from the bottom up, with a bent wire handle and a long spout */
export function kettleParts(): Part[] {
  const body = lathe([[0.001, 0], [0.12, 0], [0.145, 0.025], [0.16, 0.09], [0.148, 0.17], [0.112, 0.215], [0.09, 0.225], [0.001, 0.225]], 22)
  const soot = lathe([[0.001, -0.002], [0.124, -0.002], [0.149, 0.026], [0.157, 0.062], [0.001, 0.062]], 22)
  const lid = lathe([[0.001, 0.222], [0.092, 0.222], [0.086, 0.236], [0.05, 0.248], [0.001, 0.252]], 24)
  const handle = Array.from({ length: 13 }, (_, i): V3 => {
    const a = (i / 12) * Math.PI
    return [Math.cos(a) * 0.16, 0.2 + Math.sin(a) * 0.21, 0]
  })
  const parts: Part[] = [
    { shape: body, color: '#17181a' },
    { shape: soot, color: '#050506' },
    { shape: lid, color: '#1c1d20' },
    { shape: new THREE.SphereGeometry(0.02, 10, 8), color: IRON, at: [0, 0.26, 0] },
    { shape: tube(handle, 0.0062, 6, 26), color: IRON },
    rodBetween([0.13, 0.06, 0], [0.31, 0.205, 0], 0.036, '#17181a', 0.016, 12),
    { shape: new THREE.TorusGeometry(0.018, 0.005, 6, 10).scale(1, 1.4, 1), color: IRON, at: [0, 0.415, 0], turn: [0, Math.PI / 2, 0] },
    { shape: new THREE.TorusGeometry(0.016, 0.0045, 6, 10), color: IRON, at: [-0.158, 0.215, 0], turn: [Math.PI / 2, 0, 0] },
  ]
  // A dent and a worn patch: it has been hung on this fire many nights
  parts.push({ shape: new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.4, 1), color: '#111214', at: [0.02, 0.12, 0.156] })
  return placed(sleek(parts), [KETTLE_AT[0], KETTLE_AT[1] - 0.12, 0], [0, 0.12, 0])
}

/** A little concert ukulele standing on its end, waist and hole and strings; built upright, face toward +z */
export function ukuleleParts(): Part[] {
  const wood = '#6b4527'
  const dark = '#1b1410'
  const parts: Part[] = [
    { shape: new THREE.SphereGeometry(1, 14, 10).scale(0.098, 0.088, 0.035), color: wood, at: [0, 0.088, 0] },
    { shape: new THREE.SphereGeometry(1, 12, 8).scale(0.074, 0.07, 0.035), color: wood, at: [0, 0.195, 0] },
    { shape: new THREE.CylinderGeometry(0.027, 0.027, 0.006, 16), color: dark, at: [0, 0.17, 0.033], turn: [Math.PI / 2, 0, 0] },
    { shape: box(0.07, 0.012, 0.008, 0.002), color: dark, at: [0, 0.05, 0.035] },
    { shape: box(0.036, 0.23, 0.014, 0.004), color: '#2a1d14', at: [0, 0.36, 0.005] },
    { shape: box(0.05, 0.085, 0.016, 0.006), color: wood, at: [0, 0.5, -0.004], turn: [-0.2, 0, 0] },
  ]
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0085
    parts.push(sleek(rodBetween([x, 0.05, 0.04], [x, 0.47, 0.016], 0.0008, '#b9b8ae', 0.0008, 4)))
    parts.push({ shape: new THREE.SphereGeometry(0.0085, 6, 5), color: '#a69c7e', at: [(i < 2 ? -0.03 : 0.03), 0.49 + (i % 2) * 0.024, -0.006] })
  }
  return parts
}

const BARKS = ['#3b2a1d', '#45321f', '#322418', '#4a3824']
const SAWN = ['#c9a472', '#b08a5a', '#d8b888', '#9c7a50']

/** Split firewood stacked in rows along x, ends toward -z and +z; snow lying on top */
export function stackParts(seed: number): Part[] {
  const random = seededRandom(seed)
  const parts: Part[] = []
  const rows = [8, 7, 6, 5, 4, 2]
  rows.forEach((count, layer) => {
    for (let i = 0; i < count; i++) {
      const r = 0.058 + random() * 0.022
      const x = (i - (count - 1) / 2) * 0.158 + (random() - 0.5) * 0.02
      const cut = random()
      // Halves and wedges come off thicker logs, so they fill the same room in the stack
      const [share, grow] = cut < 0.35 ? [1, 1] : cut < 0.8 ? [0.5, 1.3] : [0.36, 1.45]
      const piece = billet(r * grow, 0.5 + random() * 0.12, share, BARKS[Math.floor(random() * 4)], SAWN[Math.floor(random() * 4)])
      parts.push(...laid(piece, [x, 0.07 + layer * 0.128, (random() - 0.5) * 0.06], [Math.PI / 2 + (random() - 0.5) * 0.08, 0, (random() - 0.5) * 0.12], random() * Math.PI * 2))
    }
  })
  parts.push({ shape: snowGeometry(0.62, 0.34, 0.1, 3 + seed, 4), color: SNOW, at: [0, 0.765, 0] })
  parts.push({ shape: snowGeometry(0.3, 0.2, 0.06, 7 + seed), color: SNOW, at: [0.38, 0.655, 0.05] })
  parts.push({ shape: snowGeometry(0.9, 0.5, 0.12, 9 + seed, 4), color: SNOW, at: [0, 0.0, 0] })
  return parts
}

/** A tree stump for chopping: bark round it, its top sawn flat and scarred, snow on the side the hatchet is not */
export function stumpParts(): Part[] {
  return [
    ...placed(sawnLog(0.42, 0.22, 4, { sides: 16, steps: 6 }, '#3a2b1e', '#a88a60'), [0, 0.21, 0], [0, 0, Math.PI / 2]),
    { shape: snowGeometry(0.13, 0.13, 0.04, 2), color: SNOW, at: [-0.07, 0.42, 0.06] },
  ]
}

/** Where the scanned hatchet stands on that stump, in the stump's own metres: struck into its top, helve up and out */
export function hatchetOn(): Standing {
  const [lean, scale] = [2.2, 1.75]
  // The bit's edge, in the hatchet's own metres, is what meets the wood
  const [y, z] = [0.23 * scale, 0.048 * scale]
  return { at: [0.03, 0.39 - (y * Math.cos(lean) - z * Math.sin(lean)), -(y * Math.sin(lean) + z * Math.cos(lean))], turn: [lean, 0, 0], scale }
}

/** Three sticks pushed into the snow, leaning toward the fire, a marshmallow on each; one toasted, one burnt */
export function stickParts(): Part[] {
  const spec: [number, number, string][] = [[0, 0.1, '#e8e4dc'], [0.22, -0.05, '#b98a52'], [0.43, 0.18, '#3a2a20']]
  return spec.flatMap(([dx, lean, tint], i): Part[] => {
    const tip: V3 = [dx - 0.1 - lean * 0.4, 1.05 - i * 0.05, -0.34 + lean]
    return [
      rodBetween([dx, -0.04, 0.02 * i], tip, 0.0085, '#4a3624', 0.0045, 6),
      { shape: new THREE.CapsuleGeometry(0.018, 0.026, 3, 10), color: tint, at: tip, turn: [0.5, 0.2, 0.1 * i] },
    ]
  })
}

/** A tin mug and a few stones' worth of small things for the log's end; stood on the ground */
export function mugParts(): Part[] {
  return [
    ...sleek([
      { shape: lathe([[0.001, 0], [0.04, 0], [0.043, 0.01], [0.047, 0.09], [0.044, 0.095], [0.04, 0.09], [0.001, 0.02]], 16), color: '#8a8f94' },
      { shape: new THREE.TorusGeometry(0.025, 0.005, 6, 12, Math.PI), color: '#8a8f94', at: [0.045, 0.05, 0], turn: [0, 0, -Math.PI / 2] },
    ]),
    { shape: snowGeometry(0.036, 0.036, 0.01, 1), color: '#4a2f1d', at: [0, 0.082, 0] },
  ]
}
