import * as THREE from 'three'

const A = new THREE.Vector3()
const T = new THREE.Vector3()
const N = new THREE.Vector3()
const B = new THREE.Vector3()
const WORLD_UP = new THREE.Vector3(0, 1, 0)
const WORLD_X = new THREE.Vector3(1, 0, 0)

export type StrandKind = { radius: number; color: string }

/** Where a rigid piece sits in the buffers, and how it looked before it was moved */
type Rigid = { first: number; rest: Float32Array; restNormal: Float32Array }
const MOVE = new THREE.Vector3()

/** Ropes and lines as thin tubes, plus a few small rigid pieces (a float, a bell) that can be moved about, all in one geometry so they share a draw call */
export class Strand {
  readonly geometry = new THREE.BufferGeometry()
  private readonly position: THREE.BufferAttribute
  private readonly normal: THREE.BufferAttribute

  private readonly rigids: Rigid[] = []

  constructor(private readonly kinds: StrandKind[], private readonly segments = 12, private readonly sides = 5, pieces: THREE.BufferGeometry[] = []) {
    const each = (segments + 1) * sides
    const tubes = each * kinds.length
    const total = tubes + pieces.reduce((sum, g) => sum + g.attributes.position.count, 0)
    this.position = new THREE.BufferAttribute(new Float32Array(total * 3), 3)
    this.normal = new THREE.BufferAttribute(new Float32Array(total * 3), 3)
    const color = new Float32Array(total * 3)
    const tint = new THREE.Color()
    const index: number[] = []
    kinds.forEach((kind, n) => {
      tint.set(kind.color)
      for (let v = 0; v < each; v++) color.set([tint.r, tint.g, tint.b], (n * each + v) * 3)
      for (let i = 0; i < segments; i++) {
        for (let k = 0; k < sides; k++) {
          const o = n * each
          const [a, b, c, d] = [o + i * sides + k, o + i * sides + ((k + 1) % sides), o + (i + 1) * sides + k, o + (i + 1) * sides + ((k + 1) % sides)]
          index.push(a, c, b, b, c, d)
        }
      }
    })
    let first = tubes
    for (const piece of pieces) {
      const { position, normal, color: tint } = piece.attributes
      const count = position.count
      color.set(tint.array, first * 3)
      this.rigids.push({ first, rest: Float32Array.from(position.array), restNormal: Float32Array.from(normal.array) })
      this.position.array.set(position.array, first * 3)
      this.normal.array.set(normal.array, first * 3)
      index.push(...Array.from({ length: count }, (_, i) => first + i))
      first += count
    }
    this.geometry.setAttribute('position', this.position)
    this.geometry.setAttribute('normal', this.normal)
    this.geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
    this.geometry.setIndex(index)
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)
  }

  /** Stretches strand number `n` from a to b, hanging `sag` metres in the middle */
  update(n: number, a: THREE.Vector3, b: THREE.Vector3, sag: number) {
    const { segments, sides } = this
    const radius = this.kinds[n].radius
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      A.lerpVectors(a, b, t)
      A.y -= sag * 4 * t * (1 - t)
      // Tangent of the hanging curve, to build rings across it
      T.subVectors(b, a)
      T.y -= sag * 4 * (1 - 2 * t)
      T.normalize()
      N.crossVectors(T, Math.abs(T.y) > 0.95 ? WORLD_X : WORLD_UP).normalize()
      B.crossVectors(T, N)
      for (let k = 0; k < sides; k++) {
        const angle = (k / sides) * Math.PI * 2
        const c = Math.cos(angle)
        const s = Math.sin(angle)
        const at = n * (segments + 1) * sides + i * sides + k
        const nx = N.x * c + B.x * s
        const ny = N.y * c + B.y * s
        const nz = N.z * c + B.z * s
        this.normal.setXYZ(at, nx, ny, nz)
        this.position.setXYZ(at, A.x + nx * radius, A.y + ny * radius, A.z + nz * radius)
      }
    }
    this.position.needsUpdate = true
    this.normal.needsUpdate = true
  }

  /** Puts rigid piece `n` (in the order handed to the constructor) where `matrix` says, without scaling it */
  move(n: number, matrix: THREE.Matrix4) {
    const { first, rest, restNormal } = this.rigids[n]
    for (let i = 0; i < rest.length; i += 3) {
      MOVE.set(rest[i], rest[i + 1], rest[i + 2]).applyMatrix4(matrix)
      this.position.setXYZ(first + i / 3, MOVE.x, MOVE.y, MOVE.z)
      MOVE.set(restNormal[i], restNormal[i + 1], restNormal[i + 2]).transformDirection(matrix)
      this.normal.setXYZ(first + i / 3, MOVE.x, MOVE.y, MOVE.z)
    }
    this.position.needsUpdate = true
    this.normal.needsUpdate = true
  }
}
