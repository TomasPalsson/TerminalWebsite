import { moveEnemies, separate } from './simEnemy'
import { stepGems, settleLevels, xpNeed } from './simGems'
import { buildGrid } from './simGrid'
import { fireGun, stepBolts } from './simBolts'
import { stepSpawn } from './simSpawn'
import { stepWeapons } from './simWeapons'
import { placeCrate, stepCrates } from './simCrates'
import { initChests, stepChests } from './simChests'
import { initMerchant, newMerchant, stepMerchant } from './simMerchant'
import { hurtPlayer } from './simPlayer'
import { stepShots } from './simShots'
import { UPGRADES, addOverclock, applyUpgrade, runPerks, statsFor } from './upgrades'
import { EX, hasExploit } from './exploits'
import { CHARACTERS } from './characters'
import type { CharacterId, Perks, PlayerInput, Run, UpgradeId } from './types'

export { xpNeed }

/** Small seeded generator: the same seed gives the same run, which the tests rely on */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GUN_IDS = (Object.keys(UPGRADES) as UpgradeId[]).filter((id) => UPGRADES[id].kind === 'gun')

/** Loadout perk: `count` random gun mods the character does not already start with, one level each */
function startLoadout(run: Run, count: number, rng: () => number) {
  const pool = GUN_IDS.filter((id) => !run.upgrades[id])
  for (let i = 0; i < count && pool.length; i++) applyUpgrade(run, pool.splice(Math.floor(rng() * pool.length), 1)[0])
}

export function createRun(seed = Date.now() & 0xffff, perks: Perks = {}, character: CharacterId = 'root'): Run {
  const stats = statsFor({}, perks)
  const run: Run = {
    rng: mulberry32(seed), t: 0, over: null, hp: stats.maxHp, level: 1, xp: 0, xpNeed: xpNeed(1), kills: 0, streak: 0, streakT: 99,
    upgrades: {}, stats, choices: null, pending: 0, enemies: [], bolts: [], gems: [], events: [], orbit: 0,
    fireCd: 0, spawnAcc: 0, pingCd: 0, zapCd: 0, eliteCd: 40, iframes: 0, bossStage: 0, nextId: 1, player: { x: 0, y: 1.6, z: 8 },
    shots: [], crates: [], gold: 0, chests: [], chestsBought: 0, ceremony: null, overclock: {}, swap: null, rerolls: perks.reroll ?? 0, revives: perks.revive ?? 0, character, damage: {}, merchant: newMerchant(),
  }
  runPerks.set(run, perks)
  for (const id of CHARACTERS[character].start) applyUpgrade(run, id)
  run.gold = 30 * (perks.gold ?? 0)
  startLoadout(run, perks.loadout ?? 0, mulberry32(seed ^ 0x2545f491))
  run.hp = run.stats.maxHp
  const layout = mulberry32(seed ^ 0x9e3779b9)
  for (let i = 0; i < 3; i++) placeCrate(run, layout)
  initChests(run, mulberry32(seed ^ 0x7f4a7c15))
  initMerchant(run, mulberry32(seed ^ 0x51ed270b))
  return run
}

/** The first touching enemy hurts, then half a second of grace */
function contact(run: Run, input: PlayerInput) {
  if (run.iframes > 0 || input.invulnerable) return
  for (const e of run.enemies) {
    if (e.dead) continue
    const reach = e.r + 0.45
    const dx = e.x - input.x
    const dz = e.z - input.z
    if (dx * dx + dz * dz > reach * reach || input.y >= e.y + e.r + 1.2) continue
    hurtPlayer(run, e.dmg)
    return
  }
}

function stepGun(run: Run, dt: number, input: PlayerInput) {
  run.fireCd -= dt
  if (!input.firing) {
    run.fireCd = Math.max(run.fireCd, 0)
    return
  }
  for (let n = 0; run.fireCd <= 0 && n < 3; n++) {
    fireGun(run, input)
    // Echo: some volleys fire twice
    if (hasExploit(run, 'echo') && run.rng() < EX.echoChance) fireGun(run, input)
    run.fireCd += 1 / run.stats.fireRate
  }
  run.fireCd = Math.max(run.fireCd, 0)
}

/** Removes the dead in place, so the list the renderer holds stays the same array */
function dropDead(run: Run) {
  let w = 0
  for (const e of run.enemies) if (!e.dead) run.enemies[w++] = e
  run.enemies.length = w
}

export function stepRun(run: Run, dt: number, input: PlayerInput) {
  if (run.choices || run.over || run.ceremony || run.swap || run.merchant.open) return
  run.t += dt
  run.player.x = input.x
  run.player.y = input.y
  run.player.z = input.z
  run.iframes = Math.max(0, run.iframes - dt)
  run.hp = Math.min(run.stats.maxHp, run.hp + run.stats.regen * dt)
  stepSpawn(run, dt, input)
  buildGrid(run.enemies)
  moveEnemies(run, dt, input)
  separate(run, dt)
  contact(run, input)
  stepShots(run, dt, input)
  stepCrates(run, dt)
  stepChests(run, dt)
  stepMerchant(run)
  if (run.over) return
  stepGun(run, dt, input)
  stepBolts(run, dt)
  stepWeapons(run, dt, input)
  stepGems(run, dt, input)
  dropDead(run)
  settleLevels(run)
}

export function chooseUpgrade(run: Run, index: number) {
  const card = run.choices?.[index]
  if (!card || run.swap) return
  // A swap card waits for the picker (simSwap.resolveSwap); the cards stay up behind it
  if (card.mode === 'swap') return void (run.swap = { incoming: card.id, card: true })
  if (card.mode === 'oc') addOverclock(run, card.id)
  else applyUpgrade(run, card.id)
  run.choices = null
  run.pending--
  settleLevels(run)
}
