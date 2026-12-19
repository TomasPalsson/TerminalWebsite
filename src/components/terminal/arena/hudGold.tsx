'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Coins } from 'lucide-react'
import { actions, useArena } from './arenaStore'
import { useChestKeys } from './chestKeys'

/** Count-up: the shown number runs towards the real one, quicker the bigger the gap */
export function useCountUp(target: number): number {
  const [shown, setShown] = useState(target)
  const live = useRef(target)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const gap = target - live.current
      live.current = Math.abs(gap) < 1 ? target : live.current + gap * 0.18
      setShown(Math.round(live.current))
      if (live.current !== target) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target])
  return shown
}

/** Gold, top left under the XP bar: counts up, pops on every gain, and a "+n" floats up while kills keep paying */
export function Gold() {
  const gold = useArena((h) => h.gold)
  const shown = useCountUp(gold)
  const [seen, setSeen] = useState(gold)
  const [gain, setGain] = useState<{ n: number; key: number } | null>(null)
  // A gain adds to the "+n" while kills keep paying; spending clears it
  if (gold !== seen) {
    setSeen(gold)
    setGain(gold > seen ? { n: (gain?.n ?? 0) + gold - seen, key: (gain?.key ?? 0) + 1 } : null)
  }
  useEffect(() => {
    const off = setTimeout(() => setGain(null), 900)
    return () => clearTimeout(off)
  }, [gain?.key])
  return (
    <div className="absolute left-3 top-6 flex items-center gap-2 font-mono text-[var(--gold)]">
      <span key={`coin${gain?.key ?? 0}`} className={gain ? 'arena-streak inline-flex' : 'inline-flex'}>
        <Coins size={22} style={{ filter: 'drop-shadow(0 0 6px var(--gold))' }} />
      </span>
      <span className="text-2xl font-black tabular-nums" style={{ textShadow: '0 0 12px rgb(250 204 21 / 0.6)' }}>{shown}</span>
      {gain && (
        <span key={`gain${gain.key}`} className="arena-streak text-sm font-bold text-yellow-200">
          +{gain.n}
        </span>
      )}
    </div>
  )
}

/** The floating tag over a world chest: what it costs, gold if you can pay it */
export function ChestTag() {
  const price = useArena((h) => h.chestPrice)
  const ok = useArena((h) => h.gold >= h.chestPrice)
  return (
    <div className="flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-sm font-black"
      style={{ color: ok ? '#ffd24a' : '#b9a8ff', borderColor: ok ? '#ffd24a' : '#8f7ad8', background: 'rgb(10 6 30 / 0.75)', boxShadow: ok ? '0 0 14px rgb(255 210 74 / 0.5)' : 'none' }}>
      <Coins size={13} />
      {price === 0 ? 'FREE' : price}
    </div>
  )
}

/** In reach of a chest: "E · open" when you can pay, a greyed "need N gold" when you cannot */
export function ChestPrompt() {
  const near = useArena((h) => h.chestNear && h.chest === null && h.choices === null && h.over === null)
  const price = useArena((h) => h.chestPrice)
  const gold = useArena((h) => h.gold)
  const ok = gold >= price
  const keys = useMemo(() => ({ KeyE: () => actions.openChest() }), [])
  useChestKeys(near && ok, keys)
  if (!near) return null
  return (
    <div className="absolute inset-x-0 top-[58%] flex justify-center font-mono">
      <div className={`border-2 bg-black/80 px-5 py-2 text-lg font-black tracking-wider ${ok ? 'arena-glow text-[var(--gold)]' : 'text-white/45'}`} style={{ borderColor: ok ? 'var(--gold)' : 'rgb(255 255 255 / 0.25)' }}>
        {ok ? `E · open ${price === 0 ? '(free)' : `(${price} gold)`}` : `need ${price} gold`}
      </div>
    </div>
  )
}
