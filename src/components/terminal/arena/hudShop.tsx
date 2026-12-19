'use client'

import React, { useEffect, useState } from 'react'
import { useArena } from './arenaStore'

const COUNT_MS = 1200

/** `target`, reached by counting up from 0 over COUNT_MS */
function useCountUp(target: number): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    const start = performance.now()
    let raf = requestAnimationFrame(function tick(now) {
      const k = Math.min(1, (now - start) / COUNT_MS)
      setN(Math.round(target * k))
      if (k < 1) raf = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(raf)
  }, [target])
  return n
}

/** Death or win screen: shards earned this run counting up, and the way into the store */
export function Shop({ onOpen }: { onOpen: () => void }) {
  const { earned, shards } = useArena((h) => h)
  const shown = useCountUp(earned)
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-sm font-bold" style={{ color: 'var(--gold)' }}>
        +{shown} ◆ root shards <span className="text-white/60">· {shards} ◆ banked</span>
      </div>
      <button onClick={onOpen} className="arena-glow border-2 px-6 py-2 text-sm font-black tracking-widest transition hover:bg-[var(--gold)] hover:text-black" style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}>
        [S] STORE
      </button>
    </div>
  )
}
