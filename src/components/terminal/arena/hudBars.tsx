'use client'

import React, { useCallback, useEffect } from 'react'
import { arenaStore, useArena, type Hud } from './arenaStore'
import { KIND_GLOW, KIND_STYLE, mmss, monogram, nextThreat, useLifetime } from './hudCore'
import type { UpgradeId } from './types'
import { UPGRADES } from './upgrades'

/** Seconds into the run at which the clock goes red: the boss is ten seconds away */
const LATE = 290

/** Small green plus; a white X for a moment each time a bolt lands, a bigger red one on a kill; the streak beside it */
export function Crosshair() {
  const hitAt = useArena((h) => h.hitAt)
  const killAt = useArena((h) => h.killAt)
  return (
    <div className="absolute left-1/2 top-1/2">
      <div className="absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 opacity-90">
        <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-terminal" />
        <span className="absolute top-1/2 left-0 w-full h-px -translate-y-1/2 bg-terminal" />
      </div>
      {hitAt > 0 && (
        <div key={`hit${hitAt}`} className="arena-hit absolute left-0 top-0 w-5 h-5">
          <span className="absolute left-1/2 top-0 h-full w-0.5 bg-white rotate-45" />
          <span className="absolute left-1/2 top-0 h-full w-0.5 bg-white -rotate-45" />
        </div>
      )}
      {killAt > 0 && (
        <div key={`kill${killAt}`} className="arena-kill absolute left-0 top-0 w-7 h-7">
          <span className="absolute left-1/2 top-0 h-full w-[3px] bg-[var(--danger)] rotate-45" />
          <span className="absolute left-1/2 top-0 h-full w-[3px] bg-[var(--danger)] -rotate-45" />
        </div>
      )}
      <Streak />
    </div>
  )
}

/** A flash of colour over the whole screen on multi-kills and streak milestones; the hue climbs with the streak */
export function ColorPop() {
  const { popAt, popHue, popPower } = useArena((h) => h)
  if (popAt <= 0) return null
  const bg = `radial-gradient(circle at center, transparent 30%, hsl(${popHue} 100% 55% / ${0.18 + popPower * 0.3}) 100%)`
  return <div key={popAt} className="arena-colorpop absolute inset-0" style={{ background: bg }} />
}

/** The kill streak, to the lower right of the crosshair: it pops on every kill and turns gold as it climbs */
function Streak() {
  const n = useArena((h) => h.streak)
  if (n < 5) return null
  const tone = n >= 100 ? 'text-[var(--gold)]' : n >= 25 ? 'text-terminal' : 'text-white/80'
  return (
    <div className={`absolute left-6 top-4 font-mono font-bold tabular-nums whitespace-nowrap ${tone}`} style={{ fontSize: `${Math.min(28, 12 + Math.log2(n) * 2)}px` }}>
      <span key={n} className="arena-streak inline-block">×{n}</span>
    </div>
  )
}

/** XP across the top with the level at its left, the clock in the middle and the kills at the right */
export function TopBar() {
  const { level, xp, xpNeed, t, kills } = useArena((h) => h)
  const late = t >= LATE
  return (
    <div className="absolute inset-x-0 top-0 font-mono">
      <div className="relative h-3 bg-black/60 border-b border-terminal/40">
        <div className="h-full bg-terminal transition-[width] duration-200 ease-out" style={{ width: `${Math.min(100, (xp / Math.max(1, xpNeed)) * 100)}%` }} />
        <span className="absolute left-2 top-0 text-[10px] leading-3 font-bold text-white mix-blend-difference">LV {level}</span>
      </div>
      <div className="relative flex items-start justify-end px-3 pt-1 text-xs text-terminal">
        <span className={`absolute left-1/2 -translate-x-1/2 text-xl font-bold tabular-nums ${late ? 'arena-pulse text-[var(--danger)]' : ''}`}>{mmss(t)}</span>
        <span className="tabular-nums">{kills} kills</span>
      </div>
    </div>
  )
}

/** Top right, under the kill count: how long until the next surge, or the boss */
export function Threat() {
  const t = useArena((h) => h.t)
  const next = nextThreat(t)
  if (!next) return null
  const soon = next.left <= 10
  return (
    <div className={`absolute right-3 top-12 font-mono text-[10px] font-bold tracking-widest tabular-nums ${soon ? 'arena-pulse text-[var(--danger)]' : 'text-white/60'}`}>
      {next.label === 'SURGE' ? 'SWARM SURGE' : 'KERNEL PANIC'} in {mmss(next.left)}
    </div>
  )
}

/** Boss health, chunky, under the XP bar while the boss lives */
export function BossBar() {
  const boss = useArena((h) => h.boss)
  if (boss === null) return null
  return (
    <div className="absolute left-1/2 top-16 w-[min(520px,70%)] -translate-x-1/2 font-mono">
      <div className="mb-1 text-center text-sm font-bold tracking-widest text-[var(--danger)]">KERNEL PANIC</div>
      <div className="h-4 border-2 border-[var(--danger)] bg-black/70 p-px">
        <div className="h-full bg-[var(--danger)] transition-[width] duration-150" style={{ width: `${Math.max(0, boss) * 100}%` }} />
      </div>
    </div>
  )
}

/** Bottom left: health (red, with a pale trail where it just was) and the upgrades owned */
export function Vitals() {
  const { hp, maxHp, hurt, owned, overclock } = useArena((h) => h)
  const exploits = owned.filter(([id]) => UPGRADES[id].kind === 'exploit')
  const share = `${Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100))}%`
  return (
    <div className="absolute bottom-4 left-4 w-64 font-mono text-xs text-white">
      {exploits.length > 0 && (
        <div className="mb-1 flex flex-wrap gap-1">
          {exploits.map(([id]) => (
            <ExploitTile key={id} id={id} />
          ))}
        </div>
      )}
      <div className="mb-2 flex flex-wrap gap-1">
        {owned.filter(([id]) => UPGRADES[id].kind !== 'exploit').map(([id, level]) => (
          <Tile key={id} id={id} level={level} oc={overclock[id] ?? 0} />
        ))}
      </div>
      <div className="relative h-5 border border-[var(--danger)]/70 bg-black/70" style={{ filter: `brightness(${1 + hurt * 1.5})` }}>
        <div className="absolute inset-y-0 left-0 bg-white/80 transition-[width] duration-700 delay-300 ease-out" style={{ width: share }} />
        <div className="absolute inset-y-0 left-0 bg-[var(--danger)] transition-[width] duration-100" style={{ width: share }} />
        <span className="absolute inset-0 flex items-center justify-center font-bold tabular-nums drop-shadow">{Math.max(0, Math.ceil(hp))} / {maxHp}</span>
      </div>
    </div>
  )
}

/** Exploits: wider, magenta, glowing, so the three legendary slots never read as ordinary items */
function ExploitTile({ id }: { id: UpgradeId }) {
  const def = UPGRADES[id]
  return (
    <div title={`${def.name}: ${def.text(1)}`} className="border-2 border-[#ff3df2] bg-black/80 px-1.5 py-0.5 text-center text-[10px] font-black leading-3 text-[#ff3df2]" style={{ boxShadow: KIND_GLOW.exploit }}>
      {monogram(id)}
    </div>
  )
}

function Tile({ id, level, oc }: { id: UpgradeId; level: number; oc: number }) {
  const def = UPGRADES[id]
  const style = KIND_STYLE[def.kind]
  return (
    <div title={def.name} className={`relative w-9 border bg-black/70 px-0.5 pt-0.5 text-center ${style.border}`}>
      {oc > 0 && <span className="absolute -right-1 -top-2 bg-black px-0.5 text-[9px] font-black leading-3 text-[var(--gold)]">+{oc}</span>}
      <div className={`text-[10px] font-bold leading-3 ${style.text}`}>{monogram(id)}</div>
      <div className="mt-0.5 flex h-1 gap-px">
        {Array.from({ length: def.max }, (_, i) => (
          <span key={i} className={`flex-1 ${i < level ? 'bg-current' : 'bg-white/15'} ${style.text}`} />
        ))}
      </div>
    </div>
  )
}

/** Damage numbers, floated up from where the hit was */
export function Popups() {
  const popups = useArena((h) => h.popups)
  return (
    <>
      {popups.map((p) => (
        <div key={p.id} className="absolute font-mono font-bold" style={{ left: p.x, top: p.y }}>
          <div
            className={`arena-pop -translate-x-1/2 ${p.crit ? 'text-3xl' : 'text-sm'}`}
            style={{ color: p.crit ? 'var(--gold)' : '#fff', textShadow: p.crit ? '0 0 6px var(--gold), 0 0 14px #000' : '0 0 4px #000, 0 0 8px #000' }}
          >
            {p.text}
            {p.crit && '!'}
          </div>
        </div>
      ))}
    </>
  )
}

const TONE = { info: 'text-terminal', danger: 'text-[var(--danger)]', gold: 'text-[var(--gold)]' } as const

/** Big words across the middle until they run out */
export function Banner() {
  const banner = useArena((h) => h.banner)
  if (!banner) return null
  return <BannerText key={banner.until} banner={banner} />
}

function BannerText({ banner }: { banner: NonNullable<Hud['banner']> }) {
  const remaining = useCallback(() => banner.until - performance.now(), [banner])
  const stage = useLifetime(banner, remaining)
  if (stage === 'gone') return null
  return (
    <div className="absolute inset-x-0 top-[26%] flex justify-center">
      <div
        className={`arena-banner px-4 text-center font-mono text-4xl font-black tracking-widest transition-opacity duration-300 sm:text-6xl ${TONE[banner.tone]} ${stage === 'out' ? 'opacity-0' : ''}`}
        style={{ textShadow: '0 0 24px currentColor, 0 2px 0 #000' }}
      >
        {banner.text}
      </div>
    </div>
  )
}

/** Red edge of the screen after a hit, fading over 0.4 s; below 30 % health it beats like a heart */
export function Vignette() {
  const hurt = useArena((h) => h.hurt)
  const low = useArena((h) => !h.over && h.hp < h.maxHp * 0.3)
  const active = hurt > 0
  useEffect(() => {
    if (!active) return
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const left = arenaStore.get().hurt - (now - last) / 400
      last = now
      arenaStore.set({ hurt: Math.max(0, left) })
      if (left > 0) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active])
  const edge = 'radial-gradient(ellipse at center, transparent 45%, rgb(239 68 68 / 0.75) 100%)'
  return (
    <>
      {low && <div className="arena-beat absolute inset-0" style={{ background: edge }} />}
      <div className="absolute inset-0" style={{ opacity: hurt, background: edge }} />
    </>
  )
}
