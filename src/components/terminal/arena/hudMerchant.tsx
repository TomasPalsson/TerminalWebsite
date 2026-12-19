'use client'

import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { ArrowUp } from 'lucide-react'
import { actions, useArena, type Hud } from './arenaStore'
import { useChestKeys } from './chestKeys'
import { mmss, useLifetime } from './hudCore'
import { pilot } from './pilot'

const NEON = '#ff3df2'

/** Where (x, z) lies relative to where the player looks: radians clockwise from straight ahead, and the distance in metres */
export function bearingTo(x: number, z: number): { angle: number; dist: number } {
  const tx = x - pilot.x
  const tz = z - pilot.z
  const ahead = tx * pilot.dir.x + tz * pilot.dir.z
  // Right of forward (fx, fz) is (-fz, fx) in this ground plane
  const right = -tx * pilot.dir.z + tz * pilot.dir.x
  return { angle: Math.atan2(right, ahead), dist: Math.hypot(tx, tz) }
}

/** While the dealer is in the arena: an arrow that always points at it, its distance and how long it stays */
export function DealerMarker() {
  const here = useArena((h) => h.dealer !== null && h.shop === null && h.choices === null && h.over === null)
  const x = useArena((h) => h.dealer?.x ?? 0)
  const z = useArena((h) => h.dealer?.z ?? 0)
  const left = useArena((h) => Math.ceil(h.dealer?.left ?? 0))
  const arrow = useRef<HTMLDivElement>(null)
  const dist = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!here) return
    let raf = 0
    const tick = () => {
      const { angle, dist: d } = bearingTo(x, z)
      if (arrow.current) arrow.current.style.transform = `rotate(${angle}rad)`
      if (dist.current) dist.current.textContent = `${Math.round(d)} m`
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [here, x, z])
  if (!here) return null
  return (
    <div className="absolute inset-x-0 top-24 flex justify-center font-mono">
      <div className="flex items-center gap-3 border bg-black/70 px-3 py-1 text-xs font-bold tracking-wider" style={{ color: NEON, borderColor: NEON, boxShadow: `0 0 14px ${NEON}66` }}>
        <div ref={arrow} className="flex"><ArrowUp size={22} strokeWidth={3} /></div>
        <span>DEALER</span>
        <span ref={dist} />
        <span className="text-white/70">leaves in {mmss(left)}</span>
      </div>
    </div>
  )
}

/** Within reach of the dealer: press E to browse */
export function DealerPrompt() {
  const near = useArena((h) => !!h.dealer?.near && h.shop === null && h.chest === null && h.choices === null && h.swap === null && h.over === null)
  const keys = useMemo(() => ({ KeyE: () => actions.openShop() }), [])
  useChestKeys(near, keys)
  if (!near) return null
  return (
    <div className="absolute inset-x-0 top-[66%] flex justify-center font-mono">
      <div className="arena-glow border-2 bg-black/80 px-5 py-2 text-lg font-black tracking-wider" style={{ color: NEON, borderColor: NEON }}>
        E · browse the dealer
      </div>
    </div>
  )
}

/** The clerk's parting line, for a few seconds after it vanishes */
export function DealerSay() {
  const say = useArena((h) => h.dealerSay)
  if (!say) return null
  return <SayText key={say.until} say={say} />
}

function SayText({ say }: { say: NonNullable<Hud['dealerSay']> }) {
  const remaining = useCallback(() => say.until - performance.now(), [say])
  const stage = useLifetime(say, remaining, 500)
  if (stage === 'gone') return null
  return (
    <div className={`absolute inset-x-0 top-[36%] flex justify-center font-mono transition-opacity duration-500 ${stage === 'out' ? 'opacity-0' : ''}`}>
      <div className="max-w-[80%] border-l-4 bg-black/70 px-4 py-2 text-sm font-bold" style={{ color: NEON, borderColor: NEON }}>
        <span className="text-white/60">DEALER: </span>“{say.text}”
      </div>
    </div>
  )
}
