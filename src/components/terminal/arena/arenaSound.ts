import { liveContext } from '../../../utils/audio'
import { sceneStore } from '../sceneStore'
import { startMusic, type Music } from './arenaMusic'
import { buildChain, getChain, teardownChain } from './soundCore'
import { playChest, type ChestCue } from './soundChest'
import { playCue, playEvent, type Cue } from './soundSfx'
import type { ArenaEvent } from './types'

export { chimeFreq, makeLimiter, stepSeconds, stepsDue } from './soundCore'
export { layerGain } from './arenaMusic'

let music: Music | null = null

const soundOn = () => sceneStore.getState().sound

/** Everything is synthesized; with no audio context or sound switched off every call is a silent no-op */
export const arenaSound = {
  start(): () => void {
    const ctx = soundOn() ? liveContext() : null
    if (!ctx) return () => {}
    const chain = buildChain(ctx)
    music = startMusic(chain)
    return () => {
      music?.stop()
      music = null
      teardownChain()
    }
  },
  /** `streak` is the kill streak: kill sounds climb in pitch with it */
  play(e: ArenaEvent, streak = 0, combo = 1): void {
    const chain = getChain()
    // The chest ceremony plays its own sounds (chestCue), timed to what is on screen
    if (!chain || !soundOn() || e.type === 'chest') return
    try {
      playEvent(chain, e, streak, combo)
      if (e.type === 'over') music?.intensity(0)
    } catch {
      // Audio must never break the game loop
    }
  },
  /** A sound that is not an event: the streak shout, the heartbeat */
  cue(name: Cue): void {
    const chain = getChain()
    if (!chain || !soundOn()) return
    try {
      playCue(chain, name)
    } catch {
      // Audio must never break the game loop
    }
  },
  /** A sound of the chest opening ceremony; `n` is the prize or tick number */
  chestCue(name: ChestCue, n = 0): void {
    const chain = getChain()
    if (!chain || !soundOn()) return
    try {
      playChest(chain, name, n)
    } catch {
      // Audio must never break the game loop
    }
  },
  intensity(level: number): void {
    music?.intensity(level)
  },
  restart(): void {
    music?.restart()
  },
}
