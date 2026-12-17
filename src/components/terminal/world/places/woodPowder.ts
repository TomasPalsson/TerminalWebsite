import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { groundAt } from '../terrain'
import { smooth } from './woodMesh'

const COUNT = 900

const VERTEX = /* glsl */ `
  attribute vec2 aLook;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vAlpha = aLook.x;
    gl_PointSize = aLook.y * uScale / max(0.3, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`

const FRAGMENT = /* glsl */ `
  uniform vec3 uTint;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(smoothstep(0.5, 0.0, d), 1.6) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vec3(0.46, 0.54, 0.68) + uTint * 0.35, a);
  }
`

/** Snow thrown off a bough: lumps that break up as they fall and settle as a haze */
export class Powder {
  readonly points: THREE.Points
  readonly scale = { value: 600 }
  private readonly pos = new Float32Array(COUNT * 3)
  private readonly look = new Float32Array(COUNT * 2)
  private readonly vel = new Float32Array(COUNT * 3)
  private readonly life = new Float32Array(COUNT)
  private readonly wait = new Float32Array(COUNT)
  private readonly floor = new Float32Array(COUNT)
  private readonly size = new Float32Array(COUNT)
  private cursor = 0
  private live = 0

  constructor() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aLook', new THREE.BufferAttribute(this.look, 2).setUsage(THREE.DynamicDrawUsage))
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uScale: this.scale, uTint: worldUniforms.uAuroraTint },
      transparent: true,
      depthWrite: false,
    })
    this.points = new THREE.Points(g, material)
    this.points.frustumCulled = false
    this.points.visible = false
    this.points.raycast = () => null
    this.pos.fill(-1000)
  }

  /** A fall of snow from the crown of a tree: `n` bits out of branches between `low` and `high` above its foot */
  burst(x: number, z: number, low: number, high: number, reach: number, n: number) {
    const ground = groundAt(x, z)
    for (let k = 0; k < n; k++) {
      const i = this.cursor
      this.cursor = (this.cursor + 1) % COUNT
      const [a, h] = [Math.random() * 6.283, low + Math.random() * (high - low)]
      const rad = reach * Math.sqrt(Math.random()) * (1 - ((h - low) / (high - low + 0.01)) * 0.7)
      this.pos.set([x + Math.cos(a) * rad, ground + h, z + Math.sin(a) * rad], i * 3)
      this.vel.set([Math.cos(a) * (0.2 + Math.random() * 0.5), -0.4 - Math.random() * 0.8, Math.sin(a) * (0.2 + Math.random() * 0.5)], i * 3)
      this.life[i] = 2 + Math.random() * 1.6
      this.wait[i] = Math.random() * 0.9
      this.floor[i] = ground + 0.1
      this.size[i] = 0.05 + Math.random() * Math.random() * 0.2
      this.look[i * 2] = 0
    }
    this.live = COUNT
    this.points.visible = true
  }

  /** `scale` is how many pixels a metre is at one metre's distance */
  step(dt: number, scale: number) {
    this.scale.value = scale
    if (!this.live) return
    let alive = 0
    for (let i = 0; i < COUNT; i++) {
      if (this.life[i] <= 0) {
        this.look[i * 2] = 0
        continue
      }
      alive++
      if (this.wait[i] > 0) {
        this.wait[i] -= dt
        continue
      }
      this.fall(i, dt)
    }
    this.live = alive
    this.points.visible = alive > 0
    const g = this.points.geometry
    g.attributes.position.needsUpdate = true
    g.attributes.aLook.needsUpdate = true
  }

  private fall(i: number, dt: number) {
    const v = i * 3
    const p = v
    const drag = Math.exp(-1.3 * dt)
    this.vel[v] = this.vel[v] * drag + 0.25 * dt
    this.vel[v + 1] = Math.max(-3.2, this.vel[v + 1] - 2.6 * dt)
    this.vel[v + 2] *= drag
    for (let k = 0; k < 3; k++) this.pos[p + k] += this.vel[v + k] * dt
    if (this.pos[p + 1] < this.floor[i]) {
      // Lands softly and hangs as a haze
      this.pos[p + 1] = this.floor[i]
      this.vel.fill(0, v, v + 3)
      this.life[i] = Math.min(this.life[i], 0.7)
    }
    this.life[i] -= dt
    const age = smooth(0, 0.7, this.life[i])
    this.look[i * 2] = 0.55 * age
    this.look[i * 2 + 1] = this.size[i] * (1.4 - 0.4 * age)
  }
}
