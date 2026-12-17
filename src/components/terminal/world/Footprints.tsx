'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { onFootfall } from './stride'
import { groundAt, slopeAt } from './terrain'

/** The oldest prints fill with snow: there are only so many */
const PRINTS = 160

/** A boot sole: dark in the hollow, with a lip of pushed-up snow on the moon's side */
function soleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const sole = (dx: number, dy: number, grow: number) => {
    ctx.beginPath()
    ctx.ellipse(32 + dx, 42 + dy, 17 + grow, 30 + grow, 0, 0, Math.PI * 2)
    ctx.ellipse(32 + dx, 96 + dy, 13 + grow, 17 + grow, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.filter = 'blur(3px)'
  ctx.fillStyle = 'rgba(225, 238, 255, 0.55)'
  sole(-3, 3, 4)
  ctx.fillStyle = 'rgba(10, 22, 40, 0.75)'
  sole(0, 0, 0)
  ctx.filter = 'blur(1px)'
  ctx.strokeStyle = 'rgba(160, 185, 215, 0.35)'
  ctx.lineWidth = 3
  for (let y = 22; y < 112; y += 9) {
    ctx.beginPath()
    ctx.moveTo(20, y)
    ctx.lineTo(44, y + 2)
    ctx.stroke()
  }
  return new THREE.CanvasTexture(canvas)
}

const UP = new THREE.Vector3(0, 1, 0)

/** Where you have been */
export function Footprints() {
  const prints = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => new THREE.PlaneGeometry(0.16, 0.34).rotateX(-Math.PI / 2), [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ map: soleTexture(), transparent: true, depthWrite: false, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), [])
  const next = useRef(0)
  useEffect(() => {
    const pose = new THREE.Object3D()
    const normal = new THREE.Vector3()
    const tilt = new THREE.Quaternion()
    return onFootfall(({ x, z, yaw, left }) => {
      if (!prints.current) return
      const side = left ? 0.11 : -0.11
      const [px, pz] = [x + Math.cos(yaw) * side, z - Math.sin(yaw) * side]
      const [dx, dz] = slopeAt(px, pz, 0.2)
      tilt.setFromUnitVectors(UP, normal.set(-dx, 1, -dz).normalize())
      pose.position.set(px, groundAt(px, pz) + 0.012, pz)
      pose.quaternion.setFromAxisAngle(UP, yaw + Math.PI + (left ? 0.12 : -0.12)).premultiply(tilt)
      pose.updateMatrix()
      prints.current.setMatrixAt(next.current % PRINTS, pose.matrix)
      next.current += 1
      prints.current.count = Math.min(PRINTS, next.current)
      prints.current.instanceMatrix.needsUpdate = true
    })
  }, [])
  return <instancedMesh ref={prints} args={[geometry, material, PRINTS]} count={0} frustumCulled={false} raycast={() => null} />
}
