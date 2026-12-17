'use client'

import React, { useEffect, useMemo } from 'react'
import type { Exhibit } from './exhibits'
import { Interactive } from './RoomExhibits'
import { ClockSurface } from './clockTexture'

/** Analog wall clock repainted once a second in Reykjavík time */
export function WallClock({ exhibit }: { exhibit: Exhibit }) {
  const surface = useMemo(() => new ClockSurface(), [])

  useEffect(() => {
    const timer = setInterval(() => surface.tick(new Date()), 1000)
    return () => clearInterval(timer)
  }, [surface])

  const [w] = exhibit.size
  return (
    <Interactive exhibit={exhibit}>
      {(highlighted) => (
        <group>
          <mesh position={[0, 0, -0.015]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[w / 2 + 0.02, w / 2 + 0.02, 0.035, 48]} />
            <meshStandardMaterial color="#1a1612" roughness={0.6} emissive="#22c55e" emissiveIntensity={highlighted ? 0.6 : 0} />
          </mesh>
          <mesh position={[0, 0, 0.004]}>
            <circleGeometry args={[w / 2, 48]} />
            <meshStandardMaterial map={surface.texture} roughness={0.8} />
          </mesh>
        </group>
      )}
    </Interactive>
  )
}
