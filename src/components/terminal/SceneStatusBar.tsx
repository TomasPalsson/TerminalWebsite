'use client'

import React from 'react'
import { RotateCcw } from 'lucide-react'
import { DiscoveryCounter } from './ExhibitOverlay'
import { CAMERA_PRESET_NAMES, sceneStore, useSceneStore } from './sceneStore'

/** Hints, discovery count, camera views and frame rate */
export function SceneStatusBar() {
  const walk = useSceneStore((s) => s.walk)
  const arena = useSceneStore((s) => s.arena)
  const cameraPreset = useSceneStore((s) => s.cameraPreset)
  const fps = useSceneStore((s) => s.fps)
  const quality = useSceneStore((s) => s.quality)
  return (
    <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-neutral-900/95 border-t border-neutral-800 z-10">
      <div className="flex items-center gap-2 sm:gap-4">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-terminal animate-pulse" />
          <span className="hidden sm:inline font-mono text-[10px] text-terminal uppercase tracking-wider">3D Mode</span>
        </div>
        <span className="hidden lg:inline font-mono text-[10px] text-gray-600">
          {arena ? 'ROOT ACCESS • Q to leave' : walk ? 'WASD to walk • E to use things • hold the mouse to pick up, let go to throw' : 'click anything • drag things to pick them up and throw them • drag the room to look around'}
        </span>
        <DiscoveryCounter />
      </div>
      <div className="flex items-center gap-1 sm:gap-1.5">
        <span className="hidden sm:inline font-mono text-[10px] text-gray-600 mr-1">view</span>
        {CAMERA_PRESET_NAMES.map((preset) => (
          <button
            key={preset}
            onClick={() => sceneStore.setCamera(preset)}
            className={`px-1.5 sm:px-2 py-0.5 font-mono text-[10px] rounded-full border transition ${
              cameraPreset === preset
                ? 'border-terminal/50 text-terminal bg-terminal/10'
                : 'border-neutral-800 text-gray-500 hover:text-terminal hover:border-terminal/50'
            }`}
          >
            {preset}
          </button>
        ))}
        <button
          onClick={() => sceneStore.setCamera('default')}
          className="ml-1 hidden sm:flex items-center gap-1 px-2 py-0.5 font-mono text-[10px] rounded-full border border-neutral-800 text-gray-500 hover:text-terminal hover:border-terminal/50 transition"
          title="Reset the camera"
        >
          <RotateCcw size={10} />
        </button>
        {fps > 0 && (
          <span title={`quality: ${quality}`} className="ml-1 sm:ml-2 whitespace-nowrap font-mono text-[10px] text-gray-600 tabular-nums">{fps} fps</span>
        )}
      </div>
    </div>
  )
}
