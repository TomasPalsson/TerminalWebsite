import * as THREE from 'three'
import { AURORA_FRAG, FULLSCREEN_VERT } from './skyShaders'

/** The panorama is redrawn one vertical strip per frame: the curtains drift slowly, and the cost stays even */
const STRIPS = 4
/** Weight of each new pass over the ones before it */
const BLEND = 0.2

/** Renders the aurora panorama into its own small target; the sky only samples the result, so cost is fixed */
export class AuroraPanorama {
  readonly target: THREE.WebGLRenderTarget
  readonly uniforms: Record<'uTime' | 'uSteps' | 'uBlend' | 'uSpan' | 'uStorm', { value: number }>
  private strip = -1
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>

  /** `span` is how many half turns it covers: 1 for the window, 2 all the way round */
  constructor({ width, height, steps }: { width: number; height: number; steps: number }, span = 1) {
    this.target = new THREE.WebGLRenderTarget(width * span, height, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: span > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping })
    this.uniforms = { uTime: { value: 0 }, uSteps: { value: steps }, uBlend: { value: 1 }, uSpan: { value: span }, uStorm: { value: 0 } }
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: AURORA_FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false, transparent: true })
    )
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  render(gl: THREE.WebGLRenderer, time: number) {
    const { width, height } = this.target
    // The first pass fills the whole panorama
    const whole = this.strip < 0
    const strip = whole ? 0 : this.strip
    if (strip === 0) this.uniforms.uTime.value = time
    this.target.scissorTest = !whole
    this.target.scissor.set((strip * width) / STRIPS, 0, width / STRIPS, height)
    this.uniforms.uBlend.value = whole ? 1 : BLEND
    this.strip = whole ? 0 : (strip + 1) % STRIPS
    const previous = gl.getRenderTarget()
    const { autoClear } = gl
    gl.autoClear = whole
    gl.setRenderTarget(this.target)
    gl.render(this.scene, this.camera)
    gl.setRenderTarget(previous)
    gl.autoClear = autoClear
  }

  dispose() {
    this.target.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
