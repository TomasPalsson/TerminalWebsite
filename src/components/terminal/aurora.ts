import * as THREE from 'three'
import { AURORA_FRAG, FULLSCREEN_VERT } from './skyShaders'
import { versioned } from '../../utils/assetVersions'

/** The mountains painted round the sky, seen from the room's window and over the world: one address, so one download */
export const MOUNTAINS_URL = versioned('/textures/mountains.webp')

/** The panorama is redrawn one vertical strip per frame: the curtains drift slowly, and the cost stays even */
const STRIPS = 4
/** Weight of each new pass over the ones before it */
const BLEND = 0.2

/** Renders the aurora panorama into its own small target; the sky only samples the result, so cost is fixed */
export class AuroraPanorama {
  readonly target: THREE.WebGLRenderTarget
  readonly uniforms: Record<'uTime' | 'uSteps' | 'uBlend' | 'uSpan' | 'uStorm', { value: number }> & Record<string, THREE.IUniform>
  private strip = -1
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>

  /**
   * `span` is how many half turns it covers: 1 for the window, 2 all the way round. `own` is a pattern of its own
   * instead of the window's, with the uniforms it needs besides.
   */
  constructor({ width, height, steps }: { width: number; height: number; steps: number }, span = 1, own?: { fragment: string; uniforms: Record<string, THREE.IUniform> }) {
    this.target = new THREE.WebGLRenderTarget(width * span, height, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: span > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping })
    this.uniforms = { uTime: { value: 0 }, uSteps: { value: steps }, uBlend: { value: 1 }, uSpan: { value: span }, uStorm: { value: 0 }, ...own?.uniforms }
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: own?.fragment ?? AURORA_FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false, transparent: true })
    )
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  /** The next pass starts from nothing: for when the time has jumped */
  redraw() {
    this.strip = -1
  }

  /** `round` is called when a new turn through the strips begins: what must not differ between strips is set there */
  render(gl: THREE.WebGLRenderer, time: number, round?: () => void) {
    const { width, height } = this.target
    // The first pass fills the whole panorama
    const whole = this.strip < 0
    const strip = whole ? 0 : this.strip
    if (strip === 0) {
      this.uniforms.uTime.value = time
      round?.()
    }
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
