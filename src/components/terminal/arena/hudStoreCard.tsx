'use client'

import React from 'react'
import { Brain, Coins, Crosshair, Dices, Footprints, Gauge, Heart, HeartPulse, LifeBuoy, Lock, Magnet, Package, Radar, RefreshCw, Shield, Skull, Sparkles, Tag, Zap, type LucideIcon } from 'lucide-react'
import type { Life } from './meta'
import { PERKS, isLocked, nextCost, type Category } from './storeItems'
import type { PerkId } from './types'

export const ICONS: Record<PerkId, LucideIcon> = {
  damage: Crosshair, crit: Dices, rate: Gauge, loadout: Package, hp: Heart, armor: Shield, regen: HeartPulse, dash: Zap, revive: LifeBuoy,
  gold: Coins, haggle: Tag, greed: Brain, bounty: Skull, pickup: Magnet, reroll: RefreshCw, exploit: Radar, speed: Footprints, luck: Sparkles,
}

/** Each shelf has its own colour so the tabs read at a glance (green stays the site's, the rest are the arena's) */
export const CAT_COLOR: Record<Category, string> = { offense: 'var(--danger)', defense: '#38bdf8', economy: 'var(--gold)', chaos: '#ff3df2' }

function Pips({ level, max, color }: { level: number; max: number; color: string }) {
  return (
    <span className="flex gap-0.5">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className="h-2 w-3 border" style={{ borderColor: color, background: i < level ? color : 'transparent' }} />
      ))}
    </span>
  )
}

type Props = { id: PerkId; level: number; shards: number; life: Life; selected: boolean; index: number; flash: number; onSelect: () => void; onBuy: () => void }

/** One shelf item: icon, level pips, what the next level does, and the price. `flash` changes on every purchase to replay the flash. */
export function PerkCard({ id, level, shards, life, selected, index, flash, onSelect, onBuy }: Props) {
  const perk = PERKS[id]
  const color = CAT_COLOR[perk.cat]
  const Icon = ICONS[id]
  const cost = nextCost(id, level)
  const locked = isLocked(id, { life })
  const poor = cost !== null && shards < cost
  return (
    <button
      onClick={() => (selected ? onBuy() : onSelect())}
      onMouseEnter={onSelect}
      className="arena-card pointer-events-auto relative flex w-52 flex-col gap-2 overflow-hidden border-2 bg-black/90 p-3 text-left font-mono transition hover:-translate-y-1"
      style={{ animationDelay: `${index * 50}ms`, borderColor: selected ? color : 'rgb(255 255 255 / 0.2)', boxShadow: selected ? `0 0 22px ${color}` : 'none', opacity: locked || cost === null ? 0.7 : 1 }}
    >
      {flash > 0 && <span key={flash} className="arena-buy-flash pointer-events-none absolute inset-0" />}
      <span className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-black text-white">
          <Icon size={18} color={color} />
          {perk.name}
        </span>
        <span className="border border-white/30 px-1 text-[10px] text-white/70">{index + 1}</span>
      </span>
      <Pips level={level} max={perk.max} color={color} />
      <span className="flex-1 text-[11px] text-gray-300">{perk.text}</span>
      {locked ? (
        <span className="flex items-center gap-1 text-[11px] font-bold text-white/70"><Lock size={12} /> {perk.lock?.text}</span>
      ) : (
        <span className={`text-xs font-black ${cost === null ? 'text-terminal' : poor ? 'text-white/40' : ''}`} style={cost !== null && !poor ? { color: 'var(--gold)' } : undefined}>
          {cost === null ? 'MAXED' : `BUY  ${cost} ◆`}
        </span>
      )}
    </button>
  )
}
