'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { actions, useArena } from './arenaStore'
import { arenaSound } from './arenaSound'
import { CHARACTER_IDS } from './characters'
import { useKeys } from './hudCore'
import { CAT_COLOR, PerkCard } from './hudStoreCard'
import { Logs, Pilots } from './hudStoreExtras'
import { CATEGORIES, PERK_IDS, PERKS, STORE_TOTAL, spentOn, type Category } from './storeItems'
import type { PerkId } from './types'

type Tab = Category | 'pilots' | 'logs'
const TABS: Tab[] = [...CATEGORIES, 'pilots', 'logs']
const TAB_LABEL: Record<Tab, string> = { offense: 'OFFENSE', defense: 'DEFENSE', economy: 'ECONOMY', chaos: 'CHAOS', pilots: 'PILOTS', logs: 'LOGS' }

/** `target`, eased to from wherever the number was: the coin count-down after a buy, count-up after a refund */
function useTween(target: number): number {
  const [n, setN] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let raf = requestAnimationFrame(function tick(now) {
      const k = Math.min(1, (now - start) / 600)
      from.current = Math.round(a + (target - a) * (1 - (1 - k) ** 3))
      setN(from.current)
      if (k < 1) raf = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(raf)
  }, [target])
  return n
}

const itemsOf = (tab: Tab): string[] => (tab === 'pilots' ? CHARACTER_IDS : tab === 'logs' ? [] : PERK_IDS.filter((id) => PERKS[id].cat === tab))

/** Tab, selected card and the purchase moment (which card flashes, the floating price) */
function useStore() {
  const { shards, perks } = useArena((h) => h)
  const [tab, setTab] = useState<Tab>('offense')
  const [sel, setSel] = useState(0)
  const [flash, setFlash] = useState<{ id: string; n: number }>({ id: '', n: 0 })
  const [spent, setSpent] = useState<{ amount: number; n: number } | null>(null)
  const items = itemsOf(tab)
  const go = (t: Tab) => {
    setTab(t)
    setSel(0)
  }
  const activate = (i = sel) => {
    const id = items[i]
    if (!id) return
    if (tab === 'pilots') return actions.pick(id as (typeof CHARACTER_IDS)[number])
    const paid = PERKS[id as PerkId].cost(perks[id as PerkId] ?? 0)
    const ok = actions.buy(id as PerkId)
    arenaSound.chestCue(ok ? 'buy' : 'deny')
    if (ok) {
      setFlash((f) => ({ id, n: f.n + 1 }))
      setSpent((s) => ({ amount: paid, n: (s?.n ?? 0) + 1 }))
    }
  }
  const refund = () => {
    actions.refund()
    arenaSound.chestCue('refund')
    setSpent(null)
  }
  return { shards, perks, tab, sel, setSel, items, flash, spent, go, activate, refund }
}

/** Full-screen shop: shelves by category, pilots and logs. Keys: arrows move, 1-9 pick a card, Enter buys, Esc leaves. */
export function Store({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const life = useArena((h) => h.life)
  const banked = useTween(s.shards)
  const tabAt = TABS.indexOf(s.tab)
  const keys = useMemo(() => {
    const move = (d: number) => s.setSel((i) => Math.max(0, Math.min(s.items.length - 1, i + d)))
    const tabBy = (d: number) => s.go(TABS[(tabAt + d + TABS.length) % TABS.length])
    const digits = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`Digit${i + 1}`, () => i < s.items.length && s.setSel(i)]))
    return { ...digits, Escape: onClose, ArrowLeft: () => move(-1), ArrowRight: () => move(1), ArrowUp: () => tabBy(-1), ArrowDown: () => tabBy(1), Tab: () => tabBy(1), Enter: () => s.activate(), KeyX: s.refund }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- s is rebuilt every render; these are its inputs
  }, [s.tab, s.sel, s.items.length, s.shards, s.perks, onClose])
  useKeys(true, keys)
  const paid = PERK_IDS.reduce((sum, id) => sum + spentOn(id, s.perks[id] ?? 0), 0)
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex flex-col items-center gap-4 overflow-y-auto bg-black/95 px-4 py-6 font-mono text-white">
      <div className="flex w-full max-w-5xl items-end justify-between">
        <div>
          <div className="text-2xl font-black tracking-widest text-terminal">ROOT STORE</div>
          <div className="text-[10px] text-white/50">one-time installs, kept forever · {paid} / {STORE_TOTAL} ◆ spent</div>
        </div>
        <div className="relative text-right text-2xl font-black" style={{ color: 'var(--gold)' }}>
          {banked} ◆
          {s.spent && <span key={s.spent.n} className="arena-spend pointer-events-none absolute right-0 top-0 text-base text-red-400">-{s.spent.amount}</span>}
        </div>
      </div>
      <div className="flex w-full max-w-5xl flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => s.go(t)}
            className={`border-2 px-3 py-1 text-xs font-bold transition ${t === s.tab ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white'}`}
            style={{ borderColor: t === s.tab ? (t in CAT_COLOR ? CAT_COLOR[t as Category] : 'var(--terminal)') : 'rgb(255 255 255 / 0.2)' }}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>
      <div key={s.tab} className="flex max-w-5xl flex-1 flex-wrap content-start justify-center gap-3">
        {s.tab === 'logs' && <Logs />}
        {s.tab === 'pilots' && <Pilots sel={s.sel} />}
        {(CATEGORIES as string[]).includes(s.tab) &&
          (s.items as PerkId[]).map((id, i) => (
            <PerkCard key={id} id={id} index={i} level={s.perks[id] ?? 0} shards={s.shards} life={life} selected={i === s.sel} flash={s.flash.id === id ? s.flash.n : 0} onSelect={() => s.setSel(i)} onBuy={() => s.activate(i)} />
          ))}
      </div>
      <div className="flex gap-3 text-xs">
        <button onClick={s.refund} disabled={paid === 0} className="border-2 border-white/40 px-4 py-2 font-bold text-white/80 transition enabled:hover:bg-white enabled:hover:text-black disabled:opacity-30">
          [X] REFUND ALL (+{paid} ◆)
        </button>
        <button onClick={onClose} className="border-2 border-terminal px-4 py-2 font-bold text-terminal transition hover:bg-terminal hover:text-black">
          [ESC] BACK
        </button>
      </div>
      <div className="text-[10px] text-white/40">←/→ select · ↑/↓ or TAB shelf · 1-9 jump · ENTER buy</div>
    </div>
  )
}
