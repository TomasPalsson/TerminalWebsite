'use client'

import React, { useMemo, useState } from 'react'
import { actions, useArena } from './arenaStore'
import { KIND_GLOW, KIND_STYLE, mmss, overclockLine, relock, useFreeMouse, useKeys } from './hudCore'
import { Results } from './hudResults'
import { Shop } from './hudShop'
import { Store } from './hudStore'
import type { Choice } from './types'
import { UPGRADES } from './upgrades'

/** Takes card `index`, then hands the mouse back to the aim */
function pick(index: number) {
  actions.choose(index)
  relock()
}

function Card({ choice, index }: { choice: Choice; index: number }) {
  const def = UPGRADES[choice.id]
  const style = KIND_STYLE[def.kind]
  const swap = choice.mode === 'swap'
  const oc = choice.mode === 'oc'
  return (
    <button
      onClick={() => pick(index)}
      className={`arena-card arena-shine pointer-events-auto flex w-52 flex-col gap-2 border-2 bg-black/90 p-4 text-left font-mono transition hover:-translate-y-3 hover:scale-105 hover:bg-terminal/10 ${style.border}`}
      style={{ animationDelay: `${index * 110}ms`, boxShadow: KIND_GLOW[def.kind] }}
    >
      <span className={`text-[10px] font-bold tracking-widest ${style.text}`}>{swap ? `SWAP ${style.tag}` : oc ? 'LIMIT BREAK' : style.tag}</span>
      <span className="text-xl font-black leading-tight text-white">{def.name}</span>
      <span className={`text-xs font-bold ${style.text}`}>{swap ? 'NEW: drop one of yours' : oc ? `MAXED +${choice.level - 1} -> +${choice.level}` : choice.level <= 1 ? 'NEW' : `Lv ${choice.level - 1} -> ${choice.level}`}</span>
      <span className="flex-1 text-xs text-gray-300">{oc ? overclockLine(choice.id) : def.text(choice.level)}</span>
      <span className="self-end border border-white/30 px-1.5 text-[10px] text-white/70">[{index + 1}]</span>
    </button>
  )
}

/** Level-up: the run waits, the mouse is free, three cards fly in */
export function Cards() {
  const choices = useArena((h) => h.choices)
  const rerolls = useArena((h) => h.rerolls)
  // While the swap picker is up it owns the keys and the screen
  const swapping = useArena((h) => h.swap !== null)
  useFreeMouse(choices !== null)
  const keys = useMemo(() => ({ Digit1: () => pick(0), Digit2: () => pick(1), Digit3: () => pick(2) }), [])
  useKeys(choices !== null && !swapping, keys)
  if (!choices || swapping) return null
  return (
    <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-6 bg-black/65">
      <div className="arena-banner font-mono text-2xl font-black tracking-widest text-terminal">LEVEL UP: pick one</div>
      <div className="flex flex-wrap justify-center gap-4">
        {choices.map((c, i) => (
          <Card key={c.id} choice={c} index={i} />
        ))}
      </div>
      {rerolls > 0 && (
        <button onClick={() => actions.reroll()} className="border border-white/40 px-3 py-1 font-mono text-xs font-bold text-white/80 transition hover:bg-white hover:text-black">
          [4] REROLL ({rerolls} left)
        </button>
      )}
    </div>
  )
}

/** Death or victory: stats, the best run so far, retry or leave */
export function EndScreen() {
  const { over, t, level, kills, best } = useArena((h) => h)
  const [store, setStore] = useState(false)
  useFreeMouse(over !== null)
  const keys = useMemo(() => ({ KeyR: () => actions.retry(), KeyQ: () => actions.quit(), KeyS: () => setStore(true) }), [])
  // The store owns the keys while it is open
  useKeys(over !== null && !store, keys)
  if (!over) return null
  const won = over === 'won'
  const color = won ? 'var(--gold)' : 'var(--danger)'
  return (
    <div className="pointer-events-auto absolute inset-0 flex flex-col items-center gap-4 overflow-y-auto bg-black/80 px-4 py-8 text-center font-mono">
      <div className="arena-banner text-3xl font-black sm:text-5xl" style={{ color, textShadow: `0 0 28px ${color}` }}>
        {won ? 'ROOT ACCESS GRANTED' : 'SEGMENTATION FAULT (core dumped)'}
      </div>
      <div className="text-sm text-white">
        survived {mmss(t)} · level {level} · {kills} kills
      </div>
      {best && (
        <div className="text-xs text-gray-400">
          best: {best.won ? 'ROOT ACCESS · ' : ''}{mmss(best.t)} · {best.kills} kills
        </div>
      )}
      <Results />
      <div className="flex gap-4">
        <button onClick={() => actions.retry()} className="border-2 border-terminal px-5 py-2 text-sm font-bold text-terminal transition hover:bg-terminal hover:text-black">
          [R] RETRY
        </button>
        <button onClick={() => actions.quit()} className="border-2 border-white/40 px-5 py-2 text-sm font-bold text-white/80 transition hover:bg-white hover:text-black">
          [Q] LEAVE
        </button>
      </div>
      <Shop onOpen={() => setStore(true)} />
      {store && <Store onClose={() => setStore(false)} />}
    </div>
  )
}
