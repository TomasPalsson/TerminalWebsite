'use client'

import React from 'react'
import { Bloom, ChromaticAberration, N8AO, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import type { CRTEffectsProps } from '../../types/terminal3d'
import { DEFAULT_CRT_SETTINGS } from '../../types/terminal3d'
import { keepLightFinite } from './finiteLight'
import { useSceneStore } from './sceneStore'
import { QUALITY } from './quality'

// Bloom turns one broken pixel into a fog: see finiteLight.ts
keepLightFinite()

/**
 * Camera and lens: contact shadows, glow around bright things, film response and a touch of grain.
 * Scanlines live on the picture tube itself, not over the whole frame.
 */
export default function CRTEffects({ enabled, settings }: CRTEffectsProps) {
  const effectSettings = { ...DEFAULT_CRT_SETTINGS, ...settings }
  const quality = useSceneStore((s) => s.quality)

  if (!enabled) return null

  return (
    <>
      {QUALITY[quality].ambientOcclusion ? <N8AO aoRadius={0.22} distanceFalloff={0.6} intensity={2.4} quality="medium" halfRes color="#000000" /> : <></>}
      {effectSettings.bloom ? <Bloom intensity={0.75} luminanceThreshold={0.9} luminanceSmoothing={0.35} radius={0.72} mipmapBlur /> : <></>}
      <ChromaticAberration offset={[0.00055, 0.00055]} radialModulation modulationOffset={0.45} />
      {/* The composer turns the renderer's own tone mapping off; without this, highlights clip to flat white */}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette eskil={false} offset={0.22} darkness={0.62} />
      <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.05} />
    </>
  )
}
