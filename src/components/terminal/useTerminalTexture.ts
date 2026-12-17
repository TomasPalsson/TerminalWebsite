import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAccentColor } from './accent'
import { reactions } from './reactions'
import type { Screensaver } from './sceneStore'
import { drawScreen, type DrawScreenOptions } from './drawScreen'
import type { LiveLine } from './liveLine'
import { onScreenScroll, screenScroll } from './screenScroll'
import {
  SCREEN,
  createMatrixState,
  drawMatrixFrame,
  createDvdState,
  drawDvdFrame,
  type MatrixState,
  type DvdState,
} from './screenTexture'

/** Loads JetBrains Mono for the canvas and resolves once it is usable (or immediately if unsupported) */
const whenScreenFontReady = (): Promise<unknown> => {
  if (typeof document === 'undefined' || !('fonts' in document)) return Promise.resolve()
  return document.fonts.load(`500 ${SCREEN.fontSize}px "JetBrains Mono"`).catch(() => undefined)
}

/** Owns the offscreen canvas and the three texture drawn from it */
class ScreenSurface {
  readonly texture: THREE.CanvasTexture
  private readonly ctx: CanvasRenderingContext2D | null

  constructor() {
    // Guard for SSR - a 1x1 placeholder that is never painted
    if (typeof document === 'undefined') {
      this.ctx = null
      this.texture = new THREE.CanvasTexture(new ImageData(1, 1))
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = SCREEN.width
    canvas.height = SCREEN.height
    this.ctx = canvas.getContext('2d')
    this.texture = new THREE.CanvasTexture(canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 16
  }

  paint(options: Omit<DrawScreenOptions, 'ctx'>) {
    if (!this.ctx) return
    screenScroll.hidden = drawScreen({ ctx: this.ctx, ...options })
    this.texture.needsUpdate = true
  }

  /** Advances the active screensaver by one frame */
  paintSaver(saver: Screensaver, color: string) {
    if (!this.ctx) return
    if (saver === 'matrix') {
      this.matrix ??= createMatrixState()
      drawMatrixFrame(this.ctx, this.matrix, color)
    } else if (saver === 'dvd') {
      this.dvd ??= createDvdState()
      drawDvdFrame(this.ctx, this.dvd)
    }
    this.texture.needsUpdate = true
  }

  /** Forgets saver state so the next activation starts fresh */
  resetSavers() {
    this.matrix = null
    this.dvd = null
  }

  private matrix: MatrixState | null = null
  private dvd: DvdState | null = null
}

type Redraw = () => void

/** Screensaver: ~30 fps animation loop that owns the canvas while active */
function useScreensaver(surface: ScreenSurface, saver: Screensaver, active: boolean, color: string) {
  useEffect(() => {
    if (!active) {
      surface.resetSavers()
      return
    }
    const timer = setInterval(() => surface.paintSaver(saver, color), 33)
    return () => clearInterval(timer)
  }, [active, saver, color, surface])
}

/** Repaints once the web font arrives so the first frames are not in the fallback face */
function useFontRepaint(redraw: Redraw) {
  const ready = useRef(false)
  useEffect(() => {
    if (ready.current) return
    let cancelled = false
    whenScreenFontReady().then(() => {
      if (cancelled) return
      ready.current = true
      redraw()
    })
    return () => {
      cancelled = true
    }
  }, [redraw])
}

/** Half a blink, in milliseconds */
const BLINK = 530

/** Blinks the cursor, but holds it lit while `typed` keeps changing */
function useCursorBlink(active: boolean, typed: LiveLine, visibleRef: React.RefObject<boolean>, redraw: Redraw) {
  useEffect(() => {
    visibleRef.current = true
    if (!active) return
    const interval = setInterval(() => {
      visibleRef.current = !visibleRef.current
      redraw()
    }, BLINK)
    return () => clearInterval(interval)
  }, [active, typed, visibleRef, redraw])
}

/** Texture of the terminal: finished `lines`, then the one being typed */
export function useTerminalTexture(lines: string[], live: LiveLine, power: boolean, screensaver: Screensaver = 'off') {
  const color = useAccentColor()
  const surface = useMemo(() => new ScreenSurface(), [])
  const saverActive = power && screensaver !== 'off'

  const cursorVisible = useRef(true)
  const linesRef = useRef(lines)
  // How many lines are on screen; new output is revealed a row at a time like a real teletype
  const revealed = useRef(lines.length)

  const redraw = useCallback(() => {
    if (saverActive) return
    surface.paint({ lines: linesRef.current.slice(0, revealed.current), live, color, cursorVisible: cursorVisible.current, power, scroll: screenScroll.back })
  }, [surface, live, color, power, saverActive])
  // The reveal outlives the keystrokes typed during it
  const latest = useRef(redraw)

  useScreensaver(surface, screensaver, saverActive, color)
  useCursorBlink(power && !saverActive, live, cursorVisible, redraw)

  useEffect(() => {
    latest.current = redraw
    // Typing jumps back to the prompt
    screenScroll.back = 0
    redraw()
  }, [redraw])

  useEffect(() => {
    linesRef.current = lines
    screenScroll.back = 0
    revealed.current = Math.min(revealed.current, lines.length) // `clear`
    latest.current()
    if (revealed.current === lines.length) return
    // A command just produced output: pulse the glow and roll the rows in at ~90 rows/s
    // (time-based so a slow frame rate catches up instead of crawling)
    reactions.screen += 1
    const from = revealed.current
    const startedAt = performance.now()
    const timer = setInterval(() => {
      revealed.current = Math.min(lines.length, from + Math.ceil((performance.now() - startedAt) / 11))
      latest.current()
      if (revealed.current >= lines.length) clearInterval(timer)
    }, 16)
    return () => clearInterval(timer)
  }, [lines])

  useEffect(() => onScreenScroll(() => latest.current()), [])
  useFontRepaint(redraw)

  return surface.texture
}
