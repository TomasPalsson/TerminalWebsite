'use client'

import React from 'react'
import { MousePointerClick } from 'lucide-react'
import { useSceneStore } from '../sceneStore'
import { useArena } from './arenaStore'
import { Banner, ColorPop, BossBar, Crosshair, Popups, Threat, TopBar, Vignette, Vitals } from './hudBars'
import { relock, useLocked } from './hudCore'
import { Cards, EndScreen } from './hudScreens'
import { ChestCeremony } from './hudChest'
import { SwapPicker } from './hudSwap'
import { ChestPrompt, Gold } from './hudGold'
import { DealerMarker, DealerPrompt, DealerSay } from './hudMerchant'
import { DealerShop } from './hudDealer'

/** Seconds at the start of a run in which the controls stay on screen */
const HINT_SECONDS = 5

/** How to play: the first seconds, and whenever the mouse is not captured */
function Hint() {
  const locked = useLocked()
  const early = useArena((h) => h.t < HINT_SECONDS)
  const busy = useArena((h) => h.choices !== null || h.swap !== null || h.over !== null || h.chest !== null || h.shop !== null)
  if (busy || (locked && !early)) return null
  const text = 'CLICK TO JACK IN · WASD move · SPACE jump x2 · SHIFT dash · the gun fires itself, you aim'
  if (locked) return <div className="arena-blink absolute inset-x-0 bottom-24 text-center font-mono text-xs text-terminal">{text}</div>
  return (
    <button onClick={relock} className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-end gap-2 bg-black/30 pb-24 font-mono text-terminal">
      <MousePointerClick size={26} />
      <span className="arena-blink text-sm font-bold">{text}</span>
    </button>
  )
}

/** Everything drawn over the arena; nothing while the player is in the room */
export function ArenaHud() {
  const on = useSceneStore((s) => s.arena)
  if (!on) return null
  return (
    <div className="arena-hud-in pointer-events-none absolute inset-0 z-30 select-none overflow-hidden">
      <Vignette />
      <ColorPop />
      <Popups />
      <Crosshair />
      <TopBar />
      <Threat />
      <BossBar />
      <Vitals />
      <Banner />
      <Gold />
      <ChestPrompt />
      <DealerMarker />
      <DealerPrompt />
      <DealerSay />
      <Hint />
      <Cards />
      <SwapPicker />
      <ChestCeremony />
      <DealerShop />
      <EndScreen />
    </div>
  )
}
