import * as THREE from 'three'
import { arenaStore } from './arenaStore'
import { UPGRADES } from './upgrades'

/** The terminal green of the site, as a glow colour */
export const GUN_GREEN = '#2dff7a'

/** Barrel tip in the gun's own space: the gun points down -z */
export const MUZZLE_LOCAL: [number, number, number] = [0, 0.035, -0.59]

/** The tiny side screen: a prompt on black */
export function makeScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 64
  const c = canvas.getContext('2d')
  if (c) {
    c.fillStyle = '#021006'
    c.fillRect(0, 0, 96, 64)
    c.fillStyle = GUN_GREEN
    c.font = 'bold 34px monospace'
    c.textBaseline = 'middle'
    c.fillText('>_', 14, 34)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** A four-point star with a hot core, for the muzzle flash */
export function makeFlashTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const c = canvas.getContext('2d')
  if (c) {
    const m = size / 2
    const glow = c.createRadialGradient(m, m, 0, m, m, m)
    glow.addColorStop(0, 'rgba(235,255,240,1)')
    glow.addColorStop(0.25, 'rgba(70,255,140,0.8)')
    glow.addColorStop(1, 'rgba(0,255,100,0)')
    c.fillStyle = glow
    c.fillRect(0, 0, size, size)
    c.fillStyle = 'rgba(200,255,220,0.9)'
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const r = i % 2 ? m * 0.12 : m * 0.98
      c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r)
    }
    c.closePath()
    c.fill()
  }
  return new THREE.CanvasTexture(canvas)
}

/** Model names by power tier: BLASTER, OVERCLOCKED, ROOT */
export const GUN_TIERS = ['gun', 'gun2', 'gun3']

/** Any evolution makes the ROOT gun; eight gun-upgrade levels make the OVERCLOCKED one */
export function gunTier(): number {
  let levels = 0
  for (const [id, level] of arenaStore.get().owned) {
    const kind = UPGRADES[id].kind
    if (kind === 'evolution') return 2
    if (kind === 'gun') levels += level
  }
  return levels >= 8 ? 1 : 0
}
