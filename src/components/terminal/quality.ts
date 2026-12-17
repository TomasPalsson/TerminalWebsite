/** How much the scene asks of the graphics card. Everything below `high` keeps the look and gives up precision first. */
export type Quality = 'high' | 'medium' | 'low' | 'minimal'

type QualitySettings = {
  /** Most pixels the canvas may shade; large and retina screens render below native instead of slowing down */
  pixels: number
  multisampling: number
  ambientOcclusion: boolean
  mirrorFloor: boolean
  /** Bloom, film response and grain */
  postprocessing: boolean
  shadows: boolean
  /** Every light is paid for by every pixel, so the fill lights go before the key lights do */
  fillLights: boolean
  aurora: { width: number; height: number; steps: number }
  /** Step down once the frame rate stays below this */
  minFps: number
}

export const QUALITY: Record<Quality, QualitySettings> = {
  high: { pixels: 2_400_000, multisampling: 4, ambientOcclusion: true, mirrorFloor: true, postprocessing: true, shadows: true, fillLights: true, aurora: { width: 1024, height: 384, steps: 32 }, minFps: 45 },
  medium: { pixels: 1_600_000, multisampling: 2, ambientOcclusion: false, mirrorFloor: false, postprocessing: true, shadows: true, fillLights: true, aurora: { width: 768, height: 288, steps: 24 }, minFps: 40 },
  low: { pixels: 1_000_000, multisampling: 2, ambientOcclusion: false, mirrorFloor: false, postprocessing: true, shadows: true, fillLights: false, aurora: { width: 512, height: 192, steps: 18 }, minFps: 22 },
  minimal: { pixels: 260_000, multisampling: 0, ambientOcclusion: false, mirrorFloor: false, postprocessing: false, shadows: false, fillLights: false, aurora: { width: 256, height: 96, steps: 12 }, minFps: 0 },
}

const ORDER: Quality[] = ['high', 'medium', 'low', 'minimal']

/** The next cheaper tier, or the same one when there is nothing left to give up */
export const stepDown = (quality: Quality): Quality => ORDER[Math.min(ORDER.indexOf(quality) + 1, ORDER.length - 1)]

/** Tier to fall back to at this frame rate; hopelessly slow skips a step rather than stutter through it */
export function slowerTier(quality: Quality, fps: number): Quality {
  const next = stepDown(quality)
  return fps < QUALITY[quality].minFps / 2 ? stepDown(next) : next
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i
const INTEGRATED = /intel|uhd|iris|radeon\(tm\) graphics|radeon graphics|vega \d+ |mali|adreno|powervr/i

/** Starting tier for a device; the frame rate corrects it from there */
export function guessQuality({ renderer, touch }: { renderer: string; touch: boolean }): Quality {
  if (SOFTWARE.test(renderer)) return 'minimal'
  if (touch) return 'low'
  return INTEGRATED.test(renderer) ? 'medium' : 'high'
}

/** Name of the graphics card, or '' when the browser will not say */
export function readRenderer(): string {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return ''
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  // Browsers only allow a handful of live contexts
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return name
}

/** Pixel ratio that keeps a canvas of this size inside the tier's pixel budget */
export function pixelRatioFor(quality: Quality, size: { width: number; height: number }, devicePixelRatio: number): number {
  const affordable = Math.sqrt(QUALITY[quality].pixels / Math.max(1, size.width * size.height))
  return Math.min(devicePixelRatio, 2, affordable)
}
