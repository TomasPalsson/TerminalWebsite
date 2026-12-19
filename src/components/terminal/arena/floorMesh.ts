import * as THREE from 'three'
import { heightAt } from './terrain'
import { ARENA } from './types'

const SEGMENTS = 192
/** Rings across the play circle (about 0.7 m apart), then a few wide ones out to the horizon */
const INNER_RINGS = 64
const OUTER_RINGS = 8
const OUTER = 230

function ringRadii(): number[] {
  const rs = [0]
  const edge = ARENA.radius + 2
  for (let i = 1; i <= INNER_RINGS; i++) rs.push((edge * i) / INNER_RINGS)
  for (let i = 1; i <= OUTER_RINGS; i++) rs.push(edge * (OUTER / edge) ** (i / OUTER_RINGS))
  return rs
}

/** The ground as a polar grid with y = heightAt, so the floor shader can see hills; the far ring is flat */
export function buildFloor(): THREE.BufferGeometry {
  const radii = ringRadii()
  const pos = new Float32Array(radii.length * (SEGMENTS + 1) * 3)
  const index: number[] = []
  radii.forEach((r, i) => {
    for (let j = 0; j <= SEGMENTS; j++) {
      const a = (j / SEGMENTS) * Math.PI * 2
      pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], (i * (SEGMENTS + 1) + j) * 3)
      if (i > 0 && j < SEGMENTS) {
        const a0 = i * (SEGMENTS + 1) + j
        const b0 = (i - 1) * (SEGMENTS + 1) + j
        index.push(b0, b0 + 1, a0, b0 + 1, a0 + 1, a0)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(index)
  setFloorHeights(g)
  return g
}

/** Writes y = heightAt for every vertex and recomputes the normals: run again when the terrain seed changes */
export function setFloorHeights(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)))
  pos.needsUpdate = true
  g.computeVertexNormals()
}
