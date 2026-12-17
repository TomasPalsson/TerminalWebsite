import * as THREE from 'three'

/** Where the visitor's eyes are while sitting down, or null on their feet. Any step gets them up. */
export const seat: { eye: THREE.Vector3 | null } = { eye: null }

/** Sits down with the eyes at this point; looking about stays free */
export const sitDown = (x: number, y: number, z: number) => {
  seat.eye = new THREE.Vector3(x, y, z)
}
