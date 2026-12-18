'use client'

import React, { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useLamp, type Lamp } from '../lamps'
import { worldUniforms } from '../worldUniforms'
import { glowGeometry } from './cabinGlowGeometry'
import { FRAG, VERT } from './cabinGlowShader'
import { PAINT, paintWindow } from './cabinPaint'
import { LANTERN } from './cabinProps'
import { WINDOW, Z_NORTH } from './cabinDims'

const lantern = (): Lamp => ({
  at: [LANTERN.x, LANTERN.y, LANTERN.z],
  color: '#ffad5c',
  intensity: 2.8,
  distance: 8,
  level: () => 0.9 + 0.1 * Math.sin(performance.now() * 0.011) * Math.sin(performance.now() * 0.0047),
})

const windowLamp = (): Lamp => ({
  at: [WINDOW.x, WINDOW.y, Z_NORTH - 0.9],
  color: '#ffb46e',
  intensity: 3.4,
  distance: 11,
  level: () => 0.94 + 0.06 * Math.sin(performance.now() * 0.0009),
})

/** The cat on its monitor, in the front layer's own uv: x0 y0 x1 y1 */
const CAT = new THREE.Vector4((3.2 - 0.79) / PAINT.w, (0.47 - (PAINT.top - PAINT.h)) / PAINT.h, (3.2 - 0.13) / PAINT.w, (0.84 - (PAINT.top - PAINT.h)) / PAINT.h)

/** The lit window, pools of light, bulbs and chimney smoke: one mesh, one draw call, and the two real lights lent to them */
export function CabinGlow() {
  const { geometry, material, map } = useMemo(() => {
    const canvas = document.createElement('canvas')
    paintWindow(canvas)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uMap: { value: map }, uTime: worldUniforms.uTime, uWind: worldUniforms.uWind, uCat: { value: CAT } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    return { geometry: glowGeometry(), material: m, map }
  }, [])
  useEffect(() => () => [geometry, material, map].forEach((r) => r.dispose()), [geometry, material, map])
  const [door, glass] = useMemo(() => [lantern(), windowLamp()], [])
  useLamp(door)
  useLamp(glass)
  return <mesh geometry={geometry} material={material} raycast={() => null} frustumCulled={false} renderOrder={1} />
}
