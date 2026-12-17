'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CHART_H, CHART_W, paintChart } from './starHillChart'
import { pickBody, type Body } from './starHillFacts'
import { CHART } from './starHillLayout'
import { seconds } from './starHillState'

const TURN_SECONDS = 1.1

/** What the chart shows now, and how a turn is going */
const chart = { angle: 0, from: 0, to: 0, start: -1, body: null as Body | null, last: '' }

/** The star wheel is turned: a body is chosen, and the wheel swings round to it */
export function turnChart() {
  chart.body = pickBody(Math.random(), chart.last)
  chart.last = chart.body.name
  chart.from = chart.angle
  chart.to = chart.angle + 1.6 + Math.random() * 2.6
  chart.start = seconds()
}

const refresh = (texture: THREE.Texture) => {
  texture.needsUpdate = true
}

/** The card on the easel: a canvas painted again only while the wheel is turning */
export function ChartMesh() {
  const canvas = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = CHART_W
    c.height = CHART_H
    return c
  }, [])
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [canvas])
  const rotation = useMemo(() => new THREE.Euler(CHART.lean, CHART.yaw, 0, 'YXZ'), [])
  const painted = useRef(-2)
  useEffect(() => {
    // A fresh chart starts blank: the wheel at rest and nothing named
    Object.assign(chart, { angle: 0, from: 0, to: 0, start: -1, body: null })
    painted.current = -2
    return () => texture.dispose()
  }, [texture])
  useFrame(() => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const t = chart.start < 0 ? 1 : Math.min(1, (seconds() - chart.start) / TURN_SECONDS)
    if (chart.start >= 0) chart.angle = chart.from + (chart.to - chart.from) * (1 - (1 - t) ** 3)
    // At rest and already painted: nothing to do
    if (t >= 1 && painted.current === chart.start) return
    painted.current = t < 1 ? -2 : chart.start
    // The name appears as the wheel settles
    paintChart(ctx, chart.angle, t > 0.7 || chart.start < 0 ? chart.body : null)
    refresh(texture)
  })
  return (
    <mesh position={CHART.at} rotation={rotation} raycast={() => null}>
      <planeGeometry args={[0.74, 0.592]} />
      <meshStandardMaterial map={texture} roughness={0.85} emissive="#ffffff" emissiveMap={texture} emissiveIntensity={0.55} />
    </mesh>
  )
}
