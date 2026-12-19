'use client'

import React, { useMemo } from 'react'
import { Coins } from 'lucide-react'
import { actions, useArena } from './arenaStore'
import { useChestKeys } from './chestKeys'
import { relock, useFreeMouse } from './hudCore'
import { useCountUp } from './hudGold'
import type { ShopTile } from './merchant'

const NEON = '#ff3df2'

/** Walks out of the shop and takes the mouse back (the key press or click is the gesture the browser wants) */
function leave() {
  actions.closeShop()
  relock()
}

/** One thing for sale: tag, name, what it does, the price; a sold one is stamped SOLD and cannot be clicked */
function Tile({ tile, index, gold }: { tile: ShopTile; index: number; gold: number }) {
  const poor = !tile.sold && gold < tile.price
  return (
    <button
      disabled={tile.sold}
      onClick={() => actions.buyItem(index)}
      className={`arena-card arena-shine pointer-events-auto relative flex w-48 flex-col gap-2 border-2 bg-black/90 p-4 text-left font-mono transition ${tile.sold ? 'opacity-50' : 'hover:-translate-y-2 hover:bg-white/5'} ${poor ? 'opacity-70' : ''}`}
      style={{ borderColor: tile.color, animationDelay: `${index * 90}ms`, boxShadow: tile.sold ? 'none' : `0 0 16px ${tile.color}55` }}
    >
      <span className="text-[10px] font-bold tracking-widest" style={{ color: tile.color }}>{tile.tag}</span>
      <span className="text-lg font-black leading-tight text-white">{tile.title}</span>
      <span className="flex-1 text-xs text-gray-300">{tile.text}</span>
      <span className="flex items-center justify-between">
        <span className={`flex items-center gap-1 text-sm font-black ${poor ? 'text-red-400' : 'text-[var(--gold)]'}`}>
          <Coins size={14} />
          {tile.price}
        </span>
        <span className="border border-white/30 px-1.5 text-[10px] text-white/70">[{index + 1}]</span>
      </span>
      {tile.sold && (
        <span className="arena-bought absolute inset-0 flex items-center justify-center bg-black/60 text-3xl font-black tracking-widest text-red-500" style={{ transform: 'rotate(-12deg)' }}>
          SOLD
        </span>
      )}
    </button>
  )
}

/** The dealer's shop: the run waits, the mouse is free. Click or 1-4 to buy, R rerolls the stock, E or Esc leaves. */
export function DealerShop() {
  const shop = useArena((h) => h.shop)
  const gold = useArena((h) => h.gold)
  const shown = useCountUp(gold)
  useFreeMouse(shop !== null)
  const keys = useMemo(() => {
    const buy = Object.fromEntries([1, 2, 3, 4].flatMap((n) => [[`Digit${n}`, () => actions.buyItem(n - 1)], [`Numpad${n}`, () => actions.buyItem(n - 1)]]))
    return { ...buy, KeyR: () => actions.rerollShop(), KeyE: leave, Escape: leave }
  }, [])
  useChestKeys(shop !== null, keys)
  if (!shop) return null
  const poor = gold < shop.rerollPrice
  return (
    <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/75 px-4 font-mono">
      <div className="arena-banner flex items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center gap-2 rounded-t-full border-2 bg-[#120a22]" style={{ borderColor: NEON, boxShadow: `0 0 18px ${NEON}88` }}>
          <span className="h-1.5 w-3 bg-[#7df9ff]" style={{ boxShadow: '0 0 8px #7df9ff' }} />
          <span className="h-1.5 w-3 bg-[#7df9ff]" style={{ boxShadow: '0 0 8px #7df9ff' }} />
        </div>
        <div className="max-w-xs text-lg font-bold" style={{ color: NEON, textShadow: `0 0 14px ${NEON}` }}>“{shop.quip}”</div>
      </div>
      <div className="flex items-center gap-2 text-2xl font-black text-[var(--gold)]" style={{ textShadow: '0 0 12px rgb(250 204 21 / 0.6)' }}>
        <Coins size={24} />
        <span className="tabular-nums">{shown}</span>
      </div>
      <div className="flex flex-wrap justify-center gap-4">
        {shop.tiles.map((tile, i) => (
          <Tile key={i} tile={tile} index={i} gold={gold} />
        ))}
      </div>
      <div className="flex gap-4 text-xs font-bold">
        <button onClick={() => actions.rerollShop()} className={`border px-3 py-1 transition hover:bg-white hover:text-black ${poor ? 'border-white/20 text-white/40' : 'border-white/40 text-white/80'}`}>
          [R] REROLL STOCK ({shop.rerollPrice} gold)
        </button>
        <button onClick={leave} className="border border-terminal px-3 py-1 text-terminal transition hover:bg-terminal hover:text-black">
          [E] LEAVE
        </button>
      </div>
    </div>
  )
}
