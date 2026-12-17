import * as THREE from 'three'
import { lathe, mergeParts, tube } from '../../room/geometry'
import { blob } from './pierShapes'

/** Numbers of the pieces that ride in the lines' geometry, in the order they are handed over */
export const BELL_PIECE = 0
export const FLOAT_PIECE = 1

/** The bell's own axes: pivot at the top of the hanger, mouth hanging down, the pull rope below */
function bellGeometry() {
  const profile: [number, number][] = [[0.001, -0.07], [0.045, -0.075], [0.07, -0.11], [0.09, -0.19], [0.125, -0.3], [0.165, -0.345], [0.17, -0.36], [0.152, -0.365], [0.14, -0.35], [0.0, -0.1]]
  return mergeParts([
    { shape: lathe(profile, 20), color: '#8e6a2a' },
    { shape: new THREE.TorusGeometry(0.158, 0.012, 6, 20).rotateX(Math.PI / 2), color: '#c9a24a', at: [0, -0.3, 0] },
    { shape: new THREE.TorusGeometry(0.168, 0.01, 6, 20).rotateX(Math.PI / 2), color: '#5e4a22', at: [0, -0.358, 0] },
    { shape: new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), color: '#2a2622', at: [0, -0.02, 0] },
    { shape: new THREE.SphereGeometry(0.03, 10, 8), color: '#7a6232', at: [0, -0.37, 0] },
    { shape: tube([[0, -0.37, 0], [0.02, -0.55, 0.01], [-0.01, -0.75, 0], [0.01, -0.95, 0.02]], 0.012, 5, 16), color: '#a8946a' },
    { shape: new THREE.SphereGeometry(0.035, 8, 6), color: '#a8946a', at: [0.01, -0.96, 0.02] },
  ])
}

/** The bobber: a white belly under a red crown, a bright tip */
function floatGeometry() {
  return mergeParts([
    { shape: blob(0.045, 0.06, 0.045), color: '#e8e4d8', at: [0, -0.03, 0] },
    { shape: blob(0.04, 0.055, 0.04), color: '#e0502f', at: [0, 0.045, 0] },
    { shape: new THREE.CylinderGeometry(0.004, 0.004, 0.09, 5), color: '#ffcf70', at: [0, 0.14, 0] },
  ])
}

/** The small things that move as a whole, built once */
export const movingPieces = (): THREE.BufferGeometry[] => [bellGeometry(), floatGeometry()]
