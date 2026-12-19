'use client'

import { useSceneStore } from './sceneStore'

/** True once the lightest setting still crawls, e.g. without any graphics card: time to offer the 2D terminal */
export const useTooSlow = () => useSceneStore((s) => s.quality === 'minimal' && s.fps > 0 && s.fps < 15)
