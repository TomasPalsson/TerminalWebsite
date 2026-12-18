'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeFine } from './fineLook'
import { CENTRE, TOP } from './starHillLayout'
import { PIVOT_H, scopeParts } from './starHillScope'
import type { SkyLayout } from './starHillSky'
import { sky } from './starHillState'

/** Where the tube rests when nothing is looked at: up and a little east of north, as for the Pole Star */
const REST = { az: 0.35, alt: 0.95 }
const HIGHEST = 1.3

/** Turns `current` towards `want` the short way round */
const turnTo = (current: number, want: number, delta: number) => current + THREE.MathUtils.damp(0, ((((want - current) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI, 1.6, delta)

/** The refractor on its ball: swings to whatever constellation is being looked at while they show. `look` is fineLook's, in the tube's own space. */
export function ScopeMesh({ layout, look }: { layout: SkyLayout; look: THREE.Material }) {
  const group = useRef<THREE.Group>(null)
  const aim = useRef({ az: REST.az, alt: REST.alt })
  const geometry = useMemo(() => mergeFine(scopeParts()), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const centre = sky.show.on && sky.picked >= 0 ? layout.bases[sky.picked]?.centre : undefined
    const wantAz = centre ? Math.atan2(centre[0], -centre[2]) : REST.az
    const wantAlt = centre ? Math.min(HIGHEST, Math.asin(centre[1])) : REST.alt
    const a = aim.current
    a.az = turnTo(a.az, wantAz, Math.min(delta, 0.1))
    a.alt = THREE.MathUtils.damp(a.alt, wantAlt, 1.6, Math.min(delta, 0.1))
    // A little sway, as if the lens were breathing
    g.rotation.set(a.alt - Math.PI / 2 + Math.sin(performance.now() * 0.0011) * 0.004, -a.az, 0, 'YXZ')
  })
  return (
    <group ref={group} position={[CENTRE.x, TOP + PIVOT_H, CENTRE.z]}>
      <mesh geometry={geometry} material={look} />
    </group>
  )
}
