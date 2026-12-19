'use client'

import React from 'react'
import { actions, useArena } from './arenaStore'
import { ACHIEVEMENTS } from './achievements'
import { CHARACTERS, CHARACTER_IDS } from './characters'

/** Pilots tab: who you play as; locked ones show the achievement that opens them */
export function Pilots({ sel }: { sel: number }) {
  const { character, unlocked } = useArena((h) => h)
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {CHARACTER_IDS.map((id, i) => {
        const open = unlocked.includes(id)
        const need = ACHIEVEMENTS.find((a) => a.unlock === id)
        return (
          <button
            key={id}
            disabled={!open}
            onClick={() => actions.pick(id)}
            className={`arena-card pointer-events-auto flex w-52 flex-col gap-1 border-2 bg-black/90 p-3 text-left font-mono text-[11px] disabled:opacity-50 ${id === character ? 'border-terminal bg-terminal/10' : 'border-white/30'}`}
            style={{ animationDelay: `${i * 50}ms`, boxShadow: i === sel ? '0 0 22px var(--terminal)' : 'none' }}
          >
            <span className="text-sm font-black text-terminal">{open ? '' : '🔒 '}{CHARACTERS[id].name}{id === character ? '  ✓' : ''}</span>
            <span className="text-gray-300">{open ? CHARACTERS[id].text : need ? `Unlock: ${need.goal} ${need.text}` : ''}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Logs tab: every achievement with progress */
export function Logs() {
  const { done, life } = useArena((h) => h)
  return (
    <div className="grid max-w-3xl grid-cols-1 gap-x-8 gap-y-1 font-mono text-xs sm:grid-cols-2">
      {ACHIEVEMENTS.map((a) => (
        <span key={a.id} className={done.includes(a.id) ? 'text-terminal' : 'text-white/60'}>
          {done.includes(a.id) ? '✓' : `${Math.floor(Math.min(a.progress(life), a.goal))}/${a.goal}`} {a.name}
          <span className="text-white/40"> · {a.text}{a.shards ? ` · +${a.shards} ◆` : a.unlock ? ` · unlocks ${a.unlock}` : ''}</span>
        </span>
      ))}
    </div>
  )
}
