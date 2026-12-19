'use client'

import React from 'react'
import { useArena } from './arenaStore'
import type { DamageSource } from './types'

const LABEL: Record<DamageSource, string> = {
  gun: 'Blaster', segfault: 'Segfault', cursor: 'Cursor orbit', ping: 'Ping', kill9: 'kill -9', fork: 'fork()', exploit: 'Exploits',
}

/** Damage by source, biggest first, each bar sized against the top row */
function DamageTable() {
  const damage = useArena((h) => h.damage)
  const rows = (Object.entries(damage) as [DamageSource, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  if (!rows.length) return null
  return (
    <div className="flex w-72 flex-col gap-1 text-[11px] text-white">
      {rows.map(([id, n]) => (
        <div key={id} className="flex items-center gap-2">
          <span className="w-20 text-left text-gray-300">{LABEL[id]}</span>
          <span className="h-2 flex-1 bg-white/10">
            <span className="block h-full bg-terminal" style={{ width: `${(n / rows[0][1]) * 100}%` }} />
          </span>
          <span className="w-14 text-right font-bold">{Math.round(n)}</span>
        </div>
      ))}
    </div>
  )
}

/** What the run left behind: where the damage came from, how close you were, what you unlocked */
export function Results() {
  const nearMiss = useArena((h) => h.nearMiss)
  const newly = useArena((h) => h.newly)
  return (
    <div className="flex flex-col items-center gap-2">
      <DamageTable />
      {nearMiss && (
        <div className="text-xs font-bold" style={{ color: 'var(--gold)' }}>
          {nearMiss}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {newly.map((n) => (
          <div key={n.name} className="arena-banner border-2 bg-black/85 px-3 py-1 text-[11px]" style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}>
            <div className="font-black">{n.name}</div>
            <div>{n.reward}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
