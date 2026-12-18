import * as THREE from 'three'
import { lathe, rod, type Part } from '../../room/geometry'
import { put } from './lighthouseGeometry'
import { LAMP_Y } from './lighthouseLayout'

const CREAM = '#fff3cf'
const BRASS = '#4a3416'
/** Glass seen edge on, with the lamp behind it */
const PRISM = ['#6f7f6c', '#a9a682']

/** A Fresnel lens: bright rings stepping out from a bull's eye, facing +x, built as a lathe about x */
function bullseye(sign: number): Part[] {
  const profile: [number, number][] = [[0, 0]]
  for (let i = 1; i <= 5; i++) profile.push([i * 0.09, 0.004 * i], [i * 0.09 + 0.05, 0.035])
  const g = lathe([...profile, [0.48, 0.02], [0.5, 0]], 28).rotateZ(-Math.PI / 2)
  return [
    put(g, CREAM, [sign * 0.42, LAMP_Y, 0], [0, sign > 0 ? 0 : Math.PI, 0]),
    // The brass hoop each panel is set in
    put(new THREE.TorusGeometry(0.51, 0.022, 5, 28).rotateY(Math.PI / 2), BRASS, [sign * 0.42, LAMP_Y, 0]),
  ]
}

/** Rings of prisms stepping in above and below the panels, which throw the light that would be lost upwards back into the beam */
function prisms(): Part[] {
  const ring = (r: number, y: number, i: number) => put(new THREE.TorusGeometry(r, 0.03, 4, 24).rotateX(Math.PI / 2), PRISM[i % 2], [0, LAMP_Y + y, 0], [0, i * 0.4, 0])
  return [...[0, 1, 2, 3, 4].map((i) => ring(0.5 - i * 0.065, 0.56 + i * 0.07, i)), ...[0, 1, 2].map((i) => ring(0.5 - i * 0.06, -0.54 - i * 0.06 + 0.04, i + 1))]
}

/** Lamp, two lenses, their crowns of prisms and the brass cage that carries them: what turns */
export function lensParts(): Part[] {
  const hoop = (y: number) => put(new THREE.TorusGeometry(0.5, 0.025, 6, 32).rotateX(Math.PI / 2), BRASS, [0, y, 0])
  const standards = [-1, 1].flatMap((x) => [-1, 1].map((z) => put(rod(0.018, 1.0, 6), BRASS, [x * 0.3, LAMP_Y, z * 0.4])))
  return [
    put(new THREE.SphereGeometry(0.11, 16, 12), '#ffffff', [0, LAMP_Y, 0]),
    put(rod(0.05, 0.9, 8), '#ffeeb8', [0, LAMP_Y, 0]),
    ...bullseye(1),
    ...bullseye(-1),
    ...prisms(),
    hoop(LAMP_Y - 0.5),
    hoop(LAMP_Y + 0.5),
    ...standards,
    put(new THREE.CylinderGeometry(0.55, 0.62, 0.12, 24), BRASS, [0, LAMP_Y - 0.56, 0]),
  ]
}
