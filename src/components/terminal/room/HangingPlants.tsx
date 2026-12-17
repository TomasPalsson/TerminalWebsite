'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { ROOM } from '../exhibits'
import { seededRandom } from '../random'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { lathe, mergeParts, rod, tube, type Part } from './geometry'

type Vec3 = [number, number, number]
type Plant = { at: Vec3; seed: number; vines: number; length: number }

/** Hung in the window's top corners, just inside the curtains */
const PLANTS: Plant[] = [
  { at: [-1.5, 1.2, -0.42], seed: 5, vines: 9, length: 0.62 },
  { at: [1.58, 1.32, -0.45], seed: 9, vines: 8, length: 0.5 },
]

const POT: [number, number][] = [[0, 0], [0.05, 0], [0.075, 0.02], [0.092, 0.08], [0.09, 0.125], [0.084, 0.125], [0.083, 0.11], [0, 0.108]]
const LEAF_GREENS = ['#4f7d3f', '#5f9148', '#3f6a38', '#83a85a']

/** A heart-shaped leaf with a crease down the middle, stem at the origin, tip toward -y */
function leafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(0.018, 0.016, 0.032, -0.006, 0.024, -0.026)
  shape.bezierCurveTo(0.018, -0.042, 0.006, -0.052, 0, -0.064)
  shape.bezierCurveTo(-0.006, -0.052, -0.018, -0.042, -0.024, -0.026)
  shape.bezierCurveTo(-0.032, -0.006, -0.018, 0.016, 0, 0)
  const g = new THREE.ShapeGeometry(shape, 6)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.45 - Math.pow(p.getY(i) / 0.064, 2) * 0.012)
  g.computeVertexNormals()
  return g
}

/** Vines climb over the rim and fall, swinging outward a little as they go */
function growVines({ at, seed, vines, length }: Plant) {
  const random = seededRandom(seed)
  return Array.from({ length: vines }, (_, v): Vec3[] => {
    const a = (v / vines) * Math.PI * 2 + random()
    const reach = 0.11 + random() * 0.06
    const drop = length * (0.45 + random() * 0.75)
    const point = (r: number, y: number, twist = 0): Vec3 => [at[0] + Math.cos(a + twist) * r, at[1] + y, at[2] + Math.sin(a + twist) * r]
    return [point(0.04, 0.11), point(0.08, 0.16), point(reach, 0.09), point(reach + 0.01, -drop * 0.4, 0.15), point(reach - 0.01, -drop * 0.75, 0.3), point(reach + 0.015, -drop, 0.4)]
  })
}

type Leaves = { matrices: THREE.Matrix4[]; colors: THREE.Color[] }

function placeLeaves(vines: Vec3[][], seed: number): Leaves {
  const random = seededRandom(seed * 31)
  const leaves: Leaves = { matrices: [], colors: [] }
  vines.forEach((points) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    const count = Math.round(curve.getLength() / 0.034)
    for (let i = 1; i <= count; i++) {
      const k = i / count
      const size = (1.15 - k * 0.5) * (0.8 + random() * 0.5)
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 - random() * 0.8, i * 2.4 + random(), (random() - 0.5) * 0.7, 'YXZ'))
      leaves.matrices.push(new THREE.Matrix4().compose(curve.getPointAt(k), turn, new THREE.Vector3(size, size, size)))
      leaves.colors.push(new THREE.Color(LEAF_GREENS[Math.floor(random() * LEAF_GREENS.length)]).multiplyScalar(0.8 + random() * 0.4))
    }
  })
  return leaves
}

function potParts(plant: Plant, vines: Vec3[][]): Part[] {
  const [x, y, z] = plant.at
  const knot: Vec3 = [x, y + 0.55, z]
  const ropes = [0, 1, 2, 3].map((i): Part => {
    const a = (i / 4) * Math.PI * 2 + 0.4
    const side = (r: number, h: number): Vec3 => [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]
    return { shape: tube([knot, side(0.05, 0.33), side(0.096, 0.1), side(0.08, 0.01), [x, y - 0.03, z]], 0.0032, 6), color: '#b7a888' }
  })
  return [
    { shape: lathe(POT, 40), color: '#b9b2a2', at: plant.at },
    ...ropes,
    { shape: rod(0.0032, ROOM.ceilingY - knot[1], 6), color: '#b7a888', at: [x, (ROOM.ceilingY + knot[1]) / 2, z] },
    { shape: rod(0.012, 0.08, 10, 0.003), color: '#b7a888', at: [x, y - 0.07, z] },
    ...vines.map((v): Part => ({ shape: tube(v, 0.0022, 5), color: '#4a5d31' })),
  ]
}

/** Trailing pothos in macramé hangers either side of the view */
export function HangingPlants() {
  const { pots, leaf, leaves } = useMemo(() => {
    const grown = PLANTS.map((plant) => ({ plant, vines: growVines(plant) }))
    const all = grown.map(({ plant, vines }) => placeLeaves(vines, plant.seed))
    return {
      pots: mergeParts(grown.flatMap(({ plant, vines }) => potParts(plant, vines))),
      leaf: leafGeometry(),
      leaves: { matrices: all.flatMap((l) => l.matrices), colors: all.flatMap((l) => l.colors) },
    }
  }, [])
  const place = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return
    leaves.matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    leaves.colors.forEach((c, i) => mesh.setColorAt(i, c))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }
  return (
    <group>
      <mesh geometry={pots} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh ref={place} args={[leaf, undefined, leaves.matrices.length]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.55} side={THREE.DoubleSide} />
      </instancedMesh>
      {PLANTS.map(({ at: [x, y, z], seed, length }) => (
        <Touchable key={seed} touch={TOUCH.ivy} at={[x, y - length * 0.2, z]} size={[0.3, length * 0.9, 0.3]} />
      ))}
    </group>
  )
}
