'use client'

import React, { useMemo } from 'react'
import { actions, useArena } from './arenaStore'
import { KIND_GLOW, KIND_STYLE, monogram, relock, useFreeMouse, useKeys } from './hudCore'
import { UPGRADES } from './upgrades'

const drop = (id: Parameters<typeof actions.drop>[0]) => {
  actions.drop(id)
  relock()
}

/** "Drop which?": the owned items of the incoming one's kind. Keys 1-4 or click; X / the button keeps what you have. */
export function SwapPicker() {
  const swap = useArena((h) => h.swap)
  const owned = useArena((h) => h.owned)
  const overclock = useArena((h) => h.overclock)
  useFreeMouse(swap !== null)
  const keys = useMemo(() => {
    const k: Record<string, () => void> = { KeyX: () => actions.cancelSwap() }
    swap?.options.forEach((id, i) => (k[`Digit${i + 1}`] = () => drop(id)))
    return k
  }, [swap])
  useKeys(swap !== null, keys)
  if (!swap) return null
  const incoming = UPGRADES[swap.incoming]
  const style = KIND_STYLE[incoming.kind]
  return (
    <div className="pointer-events-auto absolute inset-0 z-10 flex flex-col items-center justify-center gap-5 bg-black/80 font-mono">
      <div className="arena-banner text-2xl font-black tracking-widest text-white">
        SWAP IN <span className={style.text}>{incoming.name}</span>
      </div>
      <div className="max-w-md text-center text-xs text-gray-300">{incoming.text(1)}</div>
      <div className="text-sm font-bold tracking-widest text-white/80">drop which?</div>
      <div className="flex flex-wrap justify-center gap-3">
        {swap.options.map((id, i) => {
          const def = UPGRADES[id]
          const st = KIND_STYLE[def.kind]
          const level = owned.find(([o]) => o === id)?.[1] ?? 1
          return (
            <button
              key={id}
              onClick={() => drop(id)}
              className={`arena-card flex w-36 flex-col gap-1 border-2 bg-black/90 p-3 text-left transition hover:-translate-y-2 hover:bg-red-950/40 ${st.border}`}
              style={{ boxShadow: KIND_GLOW[def.kind] }}
            >
              <span className={`text-lg font-black ${st.text}`}>{monogram(id)}</span>
              <span className="text-sm font-bold leading-tight text-white">{def.name}</span>
              <span className="text-[10px] text-gray-400">{def.kind === 'exploit' ? 'EXPLOIT' : `Lv ${level}`}{(overclock[id] ?? 0) > 0 ? ` +${overclock[id]}` : ''}</span>
              <span className="self-end border border-white/30 px-1.5 text-[10px] text-white/70">[{i + 1}]</span>
            </button>
          )
        })}
      </div>
      <button onClick={() => actions.cancelSwap()} className="border border-white/40 px-3 py-1 text-xs font-bold text-white/80 transition hover:bg-white hover:text-black">
        [X] {swap.card ? 'BACK' : 'KEEP MINE'}
      </button>
    </div>
  )
}
