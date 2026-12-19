import { EXPLOITS, EXPLOIT_SLOTS } from './exploits'
import { OC_MAX, applyOverclock } from './overclock'
import type { Choice, Perks, Run, Stats, UpgradeDef, UpgradeId } from './types'

const pct = (n: number) => `${Math.round(n * 100)}%`

const def = (id: UpgradeId, name: string, kind: UpgradeDef['kind'], text: UpgradeDef['text'], max = 5): UpgradeDef => ({ id, name, kind, max, text })

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  rapid: def('rapid', 'Overclock', 'gun', () => '+20% fire rate'),
  heavy: def('heavy', 'Heavy rounds', 'gun', () => '+30% bolt damage'),
  multi: def('multi', 'Multishot', 'gun', (n) => `Fire ${n + 1} bolts at once`),
  pierce: def('pierce', 'Railgun', 'gun', (n) => `Bolts pass through ${n} enemies`),
  ricochet: def('ricochet', 'Ricochet', 'gun', (n) => `Bolts bounce ${n}x to the nearest enemy`),
  homing: def('homing', 'Autocomplete', 'gun', () => 'Bolts steer towards enemies'),
  bigfont: def('bigfont', 'Big font', 'gun', () => '+35% bolt size, +10% damage'),
  crit: def('crit', 'Lucky byte', 'gun', () => '+10% crit chance, +0.4 crit damage'),
  segfault: def('segfault', 'Segfault', 'gun', (n) => `Bolts burst on hit: ${(1.6 + 0.4 * n).toFixed(1)} m, ${pct(0.45 + 0.1 * n)} damage`),
  cursor: def('cursor', 'Cursor orbit', 'weapon', (n) => `${n + 1} blocks orbit you, ${14 + 6 * n} damage`),
  ping: def('ping', 'Ping', 'weapon', (n) => `Shockwave every ${(3.4 - 0.35 * n).toFixed(1)} s, ${18 + 9 * n} damage`),
  kill9: def('kill9', 'kill -9', 'weapon', (n) => `Lightning every ${(1.6 - 0.18 * n).toFixed(1)} s, ${40 + 18 * n} damage, chains ${n - 1}`),
  fork: def('fork', 'fork()', 'weapon', (n) => `Gun kills spawn ${1 + n} mini bolts`),
  sudo: def('sudo', 'sudo', 'passive', () => '+25 max HP and heal 25'),
  gc: def('gc', 'Garbage collector', 'passive', () => '+1.2 HP per second'),
  grep: def('grep', 'grep', 'passive', () => '+60% pickup range'),
  turbo: def('turbo', 'Turbo', 'passive', () => '+10% move speed'),
  cache: def('cache', 'Cache', 'passive', () => '+20% XP'),
  firewall: def('firewall', 'Firewall', 'passive', () => '-12% damage taken'),
  bluescreen: def('bluescreen', 'BLUE SCREEN', 'evolution', () => 'Cursor ring of 12 blocks, double damage, knocks back', 1),
  ddos: def('ddos', 'DDoS', 'evolution', () => 'Ping every 0.8 s, 60% wider, slows enemies', 1),
  rmrf: def('rmrf', 'rm -rf /', 'evolution', () => 'Lightning chains 10 targets, kills may burst', 1),
  bounty: def('bounty', 'Bounty', 'bonus', () => '+60 gold', 99),
  patch: def('patch', 'Hotfix', 'bonus', () => 'Heal to full HP', 99),
  forkbomb: def('forkbomb', 'fork bomb', 'evolution', () => 'Gun kills spawn 4 minis that fork once', 1),
  ...EXPLOITS,
}

/** Maxed weapon + owned passive = the chest gives the evolution */
export const PAIRS: { weapon: UpgradeId; passive: UpgradeId; into: UpgradeId }[] = [
  { weapon: 'cursor', passive: 'firewall', into: 'bluescreen' },
  { weapon: 'ping', passive: 'grep', into: 'ddos' },
  { weapon: 'kill9', passive: 'turbo', into: 'rmrf' },
  { weapon: 'fork', passive: 'cache', into: 'forkbomb' },
]

/** Perks of each run: statsFor rebuilds from scratch, so it needs them every time. Kept here, not on Run. */
export const runPerks = new WeakMap<Run, Perks>()

const IDS = Object.keys(UPGRADES) as UpgradeId[]
/** Slots per kind, like a survivor game's weapon and item bars: a full build stays readable on screen */
export const SLOTS: Partial<Record<UpgradeDef['kind'], number>> = { weapon: 4, gun: 4, passive: 4, exploit: EXPLOIT_SLOTS }

export function baseStats(): Stats {
  return {
    damage: 12, fireRate: 5, bolts: 1, spread: 0.1, pierce: 0, bounces: 0, homing: 0, boltRadius: 0.18, boltSpeed: 75,
    crit: 0.05, critMult: 2, explodeRadius: 0, explodeShare: 0, maxHp: 100, regen: 0, pickup: 6, speed: 1, xpGain: 1, armor: 1, dashCd: 1,
  }
}

/** Every stat, rebuilt from scratch from the levels owned, so nothing ever drifts */
export function statsFor(upgrades: Partial<Record<UpgradeId, number>>, perks: Perks = {}, overclock: Partial<Record<UpgradeId, number>> = {}): Stats {
  const s = baseStats()
  const L = (id: UpgradeId) => upgrades[id] ?? 0
  s.fireRate *= 1 + 0.2 * L('rapid')
  s.damage *= (1 + 0.3 * L('heavy')) * (1 + 0.1 * L('bigfont'))
  s.bolts += L('multi')
  s.pierce = L('pierce')
  s.bounces = L('ricochet')
  s.homing = 2.2 * L('homing')
  s.boltRadius *= 1 + 0.35 * L('bigfont')
  s.crit += 0.1 * L('crit')
  s.critMult += 0.4 * L('crit')
  if (L('segfault') > 0) {
    s.explodeRadius = 1.6 + 0.4 * L('segfault')
    s.explodeShare = 0.45 + 0.1 * L('segfault')
  }
  s.maxHp += 25 * L('sudo')
  s.regen = 1.2 * L('gc')
  s.pickup *= 1 + 0.6 * L('grep')
  s.speed += 0.1 * L('turbo')
  s.xpGain += 0.2 * L('cache')
  s.armor = 0.88 ** L('firewall')
  applyOverclock(s, overclock)
  s.maxHp += 10 * (perks.hp ?? 0)
  s.damage *= 1 + 0.06 * (perks.damage ?? 0)
  s.pickup *= 1 + 0.15 * (perks.pickup ?? 0)
  s.xpGain += 0.1 * (perks.greed ?? 0)
  s.crit += 0.015 * (perks.crit ?? 0)
  s.fireRate *= 1 + 0.03 * (perks.rate ?? 0)
  s.armor *= 0.975 ** (perks.armor ?? 0)
  s.regen += 0.25 * (perks.regen ?? 0)
  s.dashCd = 0.94 ** (perks.dash ?? 0)
  s.speed += 0.03 * (perks.speed ?? 0)
  return s
}

const ownedOf = (run: Run, kind: UpgradeDef['kind']) => IDS.filter((id) => UPGRADES[id].kind === kind && (run.upgrades[id] ?? 0) > 0)

/** Items a level-up may raise or add: not maxed, owned ones favoured so builds deepen, new ones only while the kind has room */
export function normalPool(run: Run): { id: UpgradeId; w: number }[] {
  const pool: { id: UpgradeId; w: number }[] = []
  for (const id of IDS) {
    const { kind, max } = UPGRADES[id]
    const lvl = run.upgrades[id] ?? 0
    if (lvl >= max || kind === 'evolution' || kind === 'bonus' || kind === 'exploit') continue
    const cap = SLOTS[kind]
    if (lvl === 0 && cap !== undefined && ownedOf(run, kind).length >= cap) continue
    pool.push({ id, w: lvl > 0 ? 1.6 : 1 })
  }
  return pool
}

/** Maxed guns, weapons and passives that can still take a +1 overclock */
export function overclockable(run: Run): UpgradeId[] {
  return IDS.filter((id) => {
    const { kind, max } = UPGRADES[id]
    return (kind === 'gun' || kind === 'weapon' || kind === 'passive') && (run.upgrades[id] ?? 0) >= max && (run.overclock[id] ?? 0) < OC_MAX
  })
}

/** A new item of a kind whose slots are full, to offer as a SWAP card (random kind, random item) */
export function swapCandidate(run: Run): UpgradeId | null {
  const options: UpgradeId[] = []
  for (const kind of ['gun', 'weapon', 'passive'] as const) {
    if (ownedOf(run, kind).length < (SLOTS[kind] ?? 0)) continue
    options.push(...IDS.filter((id) => UPGRADES[id].kind === kind && !run.upgrades[id]))
  }
  return options.length ? options[Math.floor(run.rng() * options.length)] : null
}

/**
 * Up to `count` distinct cards. Normal ones first; a full kind may offer one SWAP card and maxed items +1 overclock
 * cards (both listed last, so card 0 is always the plainest). A build with nothing left still gets gold or a heal.
 */
export function rollChoices(run: Run, count = 3): Choice[] {
  const pool: { id: UpgradeId; w: number; mode: Choice['mode'] }[] = normalPool(run).map((p) => ({ ...p, mode: 'new' }))
  const swap = swapCandidate(run)
  if (swap) pool.push({ id: swap, w: 0.7, mode: 'swap' })
  for (const id of overclockable(run)) pool.push({ id, w: 0.5, mode: 'oc' })
  if (pool.length === 0) pool.push({ id: 'bounty', w: 1, mode: 'new' }, { id: 'patch', w: 1, mode: 'new' })
  const out: Choice[] = []
  while (out.length < count && pool.length > 0) {
    let roll = run.rng() * pool.reduce((a, p) => a + p.w, 0)
    let i = 0
    while (i < pool.length - 1 && roll >= pool[i].w) roll -= pool[i++].w
    const [{ id, mode }] = pool.splice(i, 1)
    out.push({ id, mode, level: mode === 'oc' ? (run.overclock[id] ?? 0) + 1 : mode === 'swap' ? 1 : (run.upgrades[id] ?? 0) + 1 })
  }
  return out.sort((a, b) => Number(a.mode !== 'new') - Number(b.mode !== 'new'))
}

/** +1 overclock on a maxed item */
export function addOverclock(run: Run, id: UpgradeId) {
  run.overclock[id] = Math.min(OC_MAX, (run.overclock[id] ?? 0) + 1)
  run.stats = statsFor(run.upgrades, runPerks.get(run), run.overclock)
}

export function applyUpgrade(run: Run, id: UpgradeId) {
  // Fillers do their thing now and are not kept: no slot, no tile
  if (id === 'bounty') return void (run.gold += 60)
  if (id === 'patch') return void (run.hp = run.stats.maxHp)
  run.upgrades[id] = Math.min(UPGRADES[id].max, (run.upgrades[id] ?? 0) + 1)
  run.stats = statsFor(run.upgrades, runPerks.get(run), run.overclock)
  if (id === 'sudo') run.hp += 25
  run.hp = Math.min(run.hp, run.stats.maxHp)
}

/** The evolution a chest should give now, if a pair qualifies and it is not owned yet */
export function evolutionReady(run: Run): UpgradeId | null {
  const hit = PAIRS.find((p) => (run.upgrades[p.weapon] ?? 0) >= UPGRADES[p.weapon].max && (run.upgrades[p.passive] ?? 0) > 0 && !run.upgrades[p.into])
  return hit?.into ?? null
}

/** Spends a reroll to redeal the cards on offer */
export function rerollChoices(run: Run) {
  if (!run.choices || run.rerolls <= 0) return
  run.rerolls--
  run.choices = rollChoices(run, run.choices.length)
}
