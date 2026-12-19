'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bug, Coins, Crosshair, Shield, Sparkles, Zap, type LucideIcon } from 'lucide-react'
import { arenaSound } from './arenaSound'
import { actions, useArena, type Hud } from './arenaStore'
import { RARITY, isJackpot, rarityOf, type Rarity } from './chestRarity'
import { ChestArt, CoinFountain } from './hudChestArt'
import { useChestKeys } from './chestKeys'
import { overclockLine, relock, useFreeMouse } from './hudCore'
import type { UpgradeId, UpgradeKind } from './types'
import { UPGRADES } from './upgrades'

const ICON: Record<UpgradeKind, LucideIcon> = { gun: Crosshair, weapon: Zap, passive: Shield, evolution: Sparkles, bonus: Coins, exploit: Bug }
const ALL_IDS = Object.keys(UPGRADES) as UpgradeId[]
const SHAKE_MS = 1300
const BURST_MS = 600
/** Input in the first moments is ignored, so the E that opened the chest cannot also skip it */
const GRACE_MS = 400

type Show = { phase: 'shake' | 'burst' | 'reel' | 'done'; revealed: number; spin: UpgradeId[]; flash: { key: number; color: string } }
const START: Show = { phase: 'shake', revealed: 0, spin: ALL_IDS.slice(0, 3), flash: { key: 0, color: '#fff' } }
const pickId = () => ALL_IDS[Math.floor(Math.random() * ALL_IDS.length)]

/** The whole ceremony as timers: rattle, burst, then one reel per prize that ticks slower and slower and lands on it */
function useCeremony(got: UpgradeId[], oc: UpgradeId[]) {
  const [show, setShow] = useState<Show>(START)
  const doneRef = useRef(false)
  const timers = useRef<number[]>([])
  const patch = useCallback((p: Partial<Show>) => setShow((s) => ({ ...s, ...p })), [])
  const flash = useCallback((color: string) => setShow((s) => ({ ...s, flash: { key: s.flash.key + 1, color } })), [])

  useEffect(() => {
    const jackpot = isJackpot(got)
    const at = (ms: number, fn: () => void) => void timers.current.push(window.setTimeout(fn, ms))
    arenaSound.chestCue('rattle')
    at(SHAKE_MS, () => {
      patch({ phase: 'burst' })
      flash('#ffffff')
      arenaSound.chestCue('burst')
      arenaSound.chestCue('coins')
    })
    let t = SHAKE_MS + BURST_MS
    got.forEach((id, i) => {
      const dur = i === 0 ? 1500 : 1050
      const rarity = rarityOf(id, jackpot, oc.includes(id))
      at(t, () => patch({ phase: 'reel' }))
      for (let ms = 0, gap = 45, n = 0; ms < dur; ms += gap, gap *= 1.16, n++) {
        at(t + ms, () => {
          setShow((s) => ({ ...s, spin: [pickId(), s.spin[0], s.spin[1]] }))
          arenaSound.chestCue('tick', n)
        })
      }
      at(t + dur, () => {
        patch({ revealed: i + 1 })
        flash(RARITY[rarity].color)
        arenaSound.chestCue(`fanfare-${rarity}`, i)
      })
      t += dur + (rarity === 'legendary' ? 1100 : 550)
    })
    at(t, () => {
      doneRef.current = true
      patch({ phase: 'done' })
    })
    const list = timers.current
    return () => list.forEach(clearTimeout)
  }, [got, oc, patch, flash])

  /** Jumps to the end: every prize shown at once */
  const skip = useCallback(() => {
    timers.current.forEach(clearTimeout)
    doneRef.current = true
    patch({ phase: 'done', revealed: got.length })
  }, [got, patch])
  return { show, skip, doneRef }
}

function Prize({ id, jackpot, level, index, oc }: { id: UpgradeId; jackpot: boolean; level: number; index: number; oc: number }) {
  const def = UPGRADES[id]
  const r = RARITY[rarityOf(id, jackpot, oc > 0)]
  const Icon = ICON[def.kind]
  return (
    <div className="chest-slam flex w-44 flex-col items-center gap-1 border-2 bg-black/85 p-3 text-center" style={{ borderColor: r.color, boxShadow: `0 0 26px ${r.color}`, animationDelay: `${index * 40}ms` }}>
      <span className="text-[10px] font-black tracking-[0.25em]" style={{ color: r.color }}>{r.label}</span>
      <Icon size={30} color={r.color} />
      <span className="text-base font-black leading-tight text-white">{def.name}</span>
      <span className="text-[11px] text-gray-300">{oc > 0 ? overclockLine(id) : def.text(Math.max(1, level))}</span>
    </div>
  )
}

/** The reel window: three rows of names scrolling past, the middle one framed */
function Reel({ spin, rarity, landed }: { spin: UpgradeId[]; rarity: Rarity | null; landed: boolean }) {
  const color = rarity ? RARITY[rarity].color : '#ffc933'
  return (
    <div className="relative h-36 w-80 overflow-hidden border-4 bg-black/80" style={{ borderColor: color, boxShadow: `0 0 30px ${color}` }}>
      <div key={landed ? 'landed' : spin[1]} className={landed ? '' : 'chest-reel'}>
        {spin.map((id, i) => {
          const Icon = ICON[UPGRADES[id].kind]
          return (
            <div key={i} className={`flex h-12 items-center gap-3 px-4 text-lg font-black ${i === 1 ? 'text-white' : 'text-white/30'}`}>
              <Icon size={20} />
              {UPGRADES[id].name}
            </div>
          )
        })}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-12 h-12 border-y-2" style={{ borderColor: color }} />
    </div>
  )
}

function Stage({ got, oc, show, owned }: { got: UpgradeId[]; oc: UpgradeId[]; show: Show; owned: Hud['owned'] }) {
  const jackpot = isJackpot(got)
  const last = show.revealed > 0 ? rarityOf(got[show.revealed - 1], jackpot, oc.includes(got[show.revealed - 1])) : null
  const landed = show.phase === 'reel' && show.revealed > 0 && show.spin[1] === got[show.revealed - 1]
  const evolved = got.some((id) => UPGRADES[id].kind === 'evolution')
  const exploit = got.some((id) => UPGRADES[id].kind === 'exploit')
  const title = jackpot ? 'JACKPOT' : exploit ? 'EXPLOIT FOUND' : evolved ? 'EVOLUTION' : 'TREASURE'
  const color = last ? RARITY[last].color : '#ffc933'
  const showReel = show.phase === 'reel'
  return (
    <div className="relative flex h-full flex-col items-center gap-3 pt-6">
      <div className="arena-banner h-14 text-5xl font-black tracking-[0.3em]" style={{ color: '#ffc933', textShadow: '0 0 30px #ffc933' }}>{title}</div>
      <div className={`relative mt-14 ${show.phase === 'shake' ? 'chest-shake' : show.phase === 'burst' ? 'chest-pop' : ''}`}>
        {/* Light leaking out of the seams, swelling until the lid gives */}
        {show.phase === 'shake' && <div className="chest-charge pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 rounded-full" style={{ background: 'radial-gradient(circle, #fff6 0%, #ffc93366 35%, transparent 70%)' }} />}
        <ChestArt open={show.phase !== 'shake'} />
      </div>
      {last === 'legendary' && show.phase === 'reel' && (
        <div key={show.revealed} className="chest-legend pointer-events-none absolute top-[38%] text-6xl font-black" style={{ color: '#fff', textShadow: '0 0 20px #ffc933, 0 0 60px #ff3df2' }}>LEGENDARY!</div>
      )}
      <div className="h-36">{showReel && <Reel spin={show.spin} rarity={last} landed={landed} />}</div>
      <div className="flex max-w-5xl flex-wrap justify-center gap-3">
        {got.slice(0, show.revealed).map((id, i) => (
          <Prize key={id + i} id={id} jackpot={jackpot} index={i} oc={oc.filter((o) => o === id).length} level={owned.find(([o]) => o === id)?.[1] ?? 1} />
        ))}
      </div>
      {show.phase === 'done' && <div className="arena-blink text-sm font-bold tracking-widest" style={{ color }}>CLICK · SPACE · E to collect</div>}
    </div>
  )
}

/** Opening a chest: the run waits, the screen dims, the chest rattles, bursts, and the prizes are drawn one by one */
export function ChestCeremony() {
  const chest = useArena((h) => h.chest)
  const owned = useArena((h) => h.owned)
  useFreeMouse(chest !== null)
  if (!chest) return null
  return <Ceremony key={chest.opened} got={chest.got} oc={chest.oc} owned={owned} />
}

function Ceremony({ got, oc, owned }: { got: UpgradeId[]; oc: UpgradeId[]; owned: Hud['owned'] }) {
  const { show, skip, doneRef } = useCeremony(got, oc)
  const born = useRef(0)
  useEffect(() => {
    born.current = performance.now()
  }, [])
  const press = useCallback(() => {
    if (performance.now() - born.current < GRACE_MS) return
    if (!doneRef.current) return skip()
    arenaSound.chestCue('collect')
    actions.collect()
    relock()
  }, [skip, doneRef])
  const keys = useMemo(() => ({ KeyE: press, Space: press, Enter: press }), [press])
  useChestKeys(true, keys)
  const lastRarity = show.revealed > 0 ? rarityOf(got[show.revealed - 1], isJackpot(got), oc.includes(got[show.revealed - 1])) : 'legendary'
  const root = useQuake(show.flash.key, lastRarity === 'legendary' ? 22 : 10)
  return (
    <div ref={root} onClick={press} className="pointer-events-auto absolute inset-0 cursor-pointer overflow-hidden font-mono" style={{ background: 'radial-gradient(circle at center, rgb(20 8 50 / 0.82), rgb(0 0 0 / 0.95))' }}>
      {show.phase !== 'shake' && <Rays rarity={lastRarity} />}
      {show.phase !== 'shake' && <CoinFountain />}
      {show.flash.key > 0 && (
        <div key={`shock${show.flash.key}`} className="chest-shock pointer-events-none absolute left-1/2 top-[44%] h-72 w-72 rounded-full border-solid" style={{ borderColor: show.flash.color, boxShadow: `0 0 40px ${show.flash.color}` }} />
      )}
      <div key={show.flash.key} className="chest-flash pointer-events-none absolute inset-0" style={{ background: show.flash.color }} />
      <Stage got={got} oc={oc} show={show} owned={owned} />
    </div>
  )
}

/** Two fans of light turning against each other behind the chest; rainbow for a legendary */
function Rays({ rarity }: { rarity: Rarity }) {
  const ray = RARITY[rarity].color
  const outer = rarity === 'legendary'
    ? 'repeating-conic-gradient(from 0deg, #ff3df255 0 6deg, transparent 6deg 12deg, #3df2ff55 12deg 18deg, transparent 18deg 24deg, #ffc93366 24deg 30deg, transparent 30deg 36deg)'
    : `repeating-conic-gradient(from 0deg, ${ray}55 0 7deg, transparent 7deg 18deg)`
  return (
    <>
      <div className="chest-rays absolute left-1/2 top-[44%] h-[1800px] w-[1800px]" style={{ background: outer }} />
      <div className="chest-rays-rev absolute left-1/2 top-[44%] h-[1400px] w-[1400px]" style={{ background: `repeating-conic-gradient(from 9deg, ${ray}33 0 3deg, transparent 3deg 11deg)` }} />
    </>
  )
}

/** Shakes the whole ceremony each time something lands (`key` changes), harder for bigger moments */
function useQuake(key: number, px: number) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (key === 0 || !ref.current?.animate) return
    const f = (k: number) => `translate(${(Math.random() * 2 - 1) * px * k}px, ${(Math.random() * 2 - 1) * px * k}px)`
    ref.current.animate([{ transform: f(1) }, { transform: f(0.6) }, { transform: f(0.3) }, { transform: 'none' }], { duration: 320, easing: 'ease-out' })
  }, [key, px])
  return ref
}
