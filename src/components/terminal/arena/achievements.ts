import type { Life, Meta } from './meta'
import { ARENA, type CharacterId, type Run, type UpgradeId } from './types'

export type Achievement = {
  id: string
  name: string
  text: string
  goal: number
  progress: (life: Life) => number
  unlock?: CharacterId
  shards?: number
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'uptime', name: 'Uptime', text: 'seconds survived in one run', goal: 120, progress: (l) => l.bestT, unlock: 'sysadmin' },
  { id: 'grinder', name: 'Grinder', text: 'kills in total', goal: 1000, progress: (l) => l.kills, unlock: 'hacker' },
  { id: 'streak100', name: 'Fork storm', text: 'kill streak', goal: 100, progress: (l) => l.bestStreak, unlock: 'intern' },
  { id: 'evolve', name: 'Mutation', text: 'weapon evolved', goal: 1, progress: (l) => l.evolutions, shards: 40 },
  { id: 'panic', name: 'Kernel patched', text: 'KERNEL PANIC beaten', goal: 1, progress: (l) => l.wins, shards: 100 },
  { id: 'regular', name: 'Regular', text: 'runs played', goal: 10, progress: (l) => l.runs, shards: 30 },
  { id: 'marathon', name: 'Long uptime', text: 'seconds survived in one run', goal: 300, progress: (l) => l.bestT, shards: 50 },
  { id: 'reaper', name: 'Garbage collector', text: 'kills in total', goal: 5000, progress: (l) => l.kills, shards: 80 },
  { id: 'streak400', name: 'Infinite loop', text: 'kill streak', goal: 400, progress: (l) => l.bestStreak, shards: 80 },
  { id: 'mutant', name: 'Zero-day', text: 'weapons evolved in total', goal: 5, progress: (l) => l.evolutions, shards: 60 },
]

const EVOLUTIONS: UpgradeId[] = ['bluescreen', 'ddos', 'rmrf', 'forkbomb']

/** Folds a finished run into the lifetime totals, marks achievements it completed and pays their rewards. Pure. */
export function recordRun(meta: Meta, run: Run, bestStreak: number): { meta: Meta; newly: Achievement[] } {
  const l = meta.life
  const life: Life = {
    runs: l.runs + 1,
    kills: l.kills + run.kills,
    wins: l.wins + (run.over === 'won' ? 1 : 0),
    bestT: Math.max(l.bestT, run.t),
    bestStreak: Math.max(l.bestStreak, bestStreak),
    evolutions: l.evolutions + EVOLUTIONS.filter((id) => run.upgrades[id]).length,
  }
  const newly = ACHIEVEMENTS.filter((a) => !meta.done.includes(a.id) && a.progress(life) >= a.goal)
  const unlocked = [...meta.unlocked]
  for (const a of newly) if (a.unlock && !unlocked.includes(a.unlock)) unlocked.push(a.unlock)
  const shards = meta.shards + newly.reduce((n, a) => n + (a.shards ?? 0), 0)
  return { meta: { ...meta, life, unlocked, shards, done: [...meta.done, ...newly.map((a) => a.id)] }, newly }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** One line of "so close": the boss if you fell short of it, else the nearest unfinished achievement past halfway */
export function nearMiss(run: Run, meta: Meta): string | null {
  if (run.over === 'lost' && run.t < ARENA.bossAt) return `KERNEL PANIC was ${mmss(ARENA.bossAt - run.t)} away`
  let best: { a: Achievement; p: number; share: number } | null = null
  for (const a of ACHIEVEMENTS) {
    const p = a.progress(meta.life)
    const share = p / a.goal
    if (meta.done.includes(a.id) || share < 0.5 || share >= 1) continue
    if (!best || share > best.share) best = { a, p, share }
  }
  return best ? `${Math.floor(best.p)}/${best.a.goal} ${best.a.text}` : null
}
