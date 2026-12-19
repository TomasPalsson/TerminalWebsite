'use client'

import React, { useCallback, useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { input } from './playerInput'
import * as THREE from 'three'
import { arenaSound } from './arenaSound'
import { actions, arenaStore, loadBest, saveBest } from './arenaStore'
import { Effects, spawnFx } from './Effects'
import { leaveArena } from './enter'
import { juice, pilot, resetPilot } from './pilot'
import { addKill, bumpCombo, hitstop, resetFeel, slow, streak, tickFeel } from './feel'
import { streakHue } from './fxPalette'
import { PlayerRig } from './PlayerRig'
import { loadMeta, saveMeta, shardsFor, buyPerk, refundAll, emptyMeta, type Meta } from './meta'
import { nearMiss, recordRun } from './achievements'
import { chooseUpgrade, createRun, stepRun } from './sim'
import { cancelSwap, resolveSwap, swapOptions } from './simSwap'
import { chestInReach, priceFor, collectChest, tryOpenChest } from './simChests'
import { Chests } from './Chests'
import { Merchant } from './MerchantStall'
import { buyItem, closeShop, dealerView, openShop, rerollStock, shopView } from './simMerchant'
import { Stage } from './Stage'
import { Swarm } from './Swarm'
import { rerollTerrain, terrain } from './terrain'
import { rerollChoices, UPGRADES } from './upgrades'
import type { ArenaEvent, CharacterId, PerkId, Run, UpgradeId } from './types'

const HUD_EVERY = 0.1
const SPOT = new THREE.Vector3()

/** How hard each event shakes and kicks the camera */
function feel(e: ArenaEvent, combo: number) {
  if (e.type === 'shoot') {
    juice.recoil = Math.min(1, juice.recoil + 0.5)
    juice.kick += 0.25
    juice.shake = Math.max(juice.shake, 0.004)
  } else if (e.type === 'kill') killFeel(e, combo)
  else if (e.type === 'hurt') juice.shake = Math.max(juice.shake, 0.12)
  else if (e.type === 'explode') juice.shake = Math.max(juice.shake, 0.04)
  else if (e.type === 'boss' && e.phase === 'charge') juice.shake = Math.max(juice.shake, 0.2)
  else if (e.type === 'boss' && e.phase === 'dead') juice.shake = 0.5
  else if (e.type === 'surge') juice.shake = Math.max(juice.shake, 0.15)
  else if (e.type === 'evolve') juice.shake = Math.max(juice.shake, 0.4)
  else if (e.type === 'bomb') juice.shake = Math.max(juice.shake, 1)
  // Time: a few frozen frames when something big dies or you get hit, real slow motion for the huge moments
  if (e.type === 'kill' && e.elite) {
    hitstop(0.07)
    juice.kick += 1.5
  } else if (e.type === 'hurt') hitstop(0.05)
  else if (e.type === 'boss' && e.phase === 'dead') slow(2.2, 0.15)
  else if (e.type === 'bomb') slow(0.45, 0.2)
  else if (e.type === 'evolve') slow(0.7, 0.25)
}

/** Every kill thumps the camera a little; chains of 3+ hit harder, and long chains stop time for a beat */
function killFeel(e: Extract<ArenaEvent, { type: 'kill' }>, combo: number) {
  juice.kick += e.elite ? 0.5 : 0.35
  juice.shake = Math.max(juice.shake, 0.01 + Math.min(combo, 10) * 0.008)
  if (combo < 3) return
  juice.kick += 1.2
  hitstop(0.04)
  if (combo >= 8) slow(0.25, 0.4)
}

/** A kill: the streak climbs, the crosshair confirms it, and every milestone gets a shout */
function onKill(now: number, combo: number) {
  const milestone = addKill()
  arenaStore.set({ killAt: now })
  if (combo >= 3 || milestone) arenaStore.set({ popAt: now, popHue: streakHue(streak.n), popPower: Math.min(1, combo / 8 + (milestone ? 0.5 : 0)) })
  if (!milestone) return
  arenaStore.set({ banner: { text: `${milestone} KILL STREAK`, tone: 'gold', until: now + 1400 } })
  arenaSound.cue('streak')
  juice.kick += 3
}

/** The banner each event raises, if any */
function banner(e: ArenaEvent, now: number) {
  const say = (text: string, tone: 'info' | 'danger' | 'gold', s = 2.2) => arenaStore.set({ banner: { text, tone, until: now + s * 1000 } })
  if (e.type === 'levelup') say(`LEVEL ${e.level}`, 'info', 1.2)
  else if (e.type === 'boss' && e.phase === 'warn') say('⚠ KERNEL PANIC INCOMING', 'danger', 4)
  else if (e.type === 'boss' && e.phase === 'dead') say('ROOT ACCESS GRANTED', 'gold', 6)
  else if (e.type === 'pickup' && e.kind === 'magnet') say('grep -r gems', 'info', 1.2)
  else if (e.type === 'surge') say('SWARM SURGE', 'danger', 2.5)
  else if (e.type === 'evolve') say(`${UPGRADES[e.id].name} EVOLVED`, 'gold', 3.5)
  else if (e.type === 'bomb') say('PURGE', 'gold', 1.5)
  else if (e.type === 'revive') say('REBOOTED', 'info', 2.5)
  else if (e.type === 'merchant' && e.phase === 'arrive') say('A DEALER HAS SET UP SHOP', 'gold', 3)
}

/** Projects a hit into a damage number on screen */
function popup(e: Extract<ArenaEvent, { type: 'hit' }>, camera: THREE.Camera, size: { width: number; height: number }, now: number) {
  SPOT.set(e.x, e.y, e.z).project(camera)
  if (SPOT.z > 1) return
  const { popups } = arenaStore.get()
  const next = { id: now + Math.random(), x: (SPOT.x * 0.5 + 0.5) * size.width, y: (-SPOT.y * 0.5 + 0.5) * size.height, text: String(Math.round(e.dmg)), crit: e.crit, born: now }
  arenaStore.set({ popups: [...popups.filter((p) => now - p.born < 800).slice(-24), next], hitAt: now })
}

/** The dealer comes or goes: its sound, and on the way out the clerk's parting line */
function dealerEvent(e: Extract<ArenaEvent, { type: 'merchant' }>, now: number) {
  arenaSound.chestCue(e.phase === 'arrive' ? 'dealer-in' : 'dealer-out')
  if (e.phase === 'leave' && e.line) arenaStore.set({ dealerSay: { text: e.line, until: now + 3500 } })
}

/** Everything one event sets off: sparks, sound, camera, banner, HUD */
function react(e: ArenaEvent, camera: THREE.Camera, size: { width: number; height: number }, now: number) {
  const combo = e.type === 'kill' ? bumpCombo(now / 1000) : 1
  spawnFx(e, { combo, streak: streak.n })
  arenaSound.play(e, streak.n, combo)
  feel(e, combo)
  if (e.type === 'kill') onKill(now, combo)
  banner(e, now)
  if (e.type === 'hit') popup(e, camera, size, now)
  if (e.type === 'hurt') arenaStore.set({ hurt: 1 })
  if (e.type === 'chest') arenaStore.set({ chest: { got: e.got, oc: e.oc, opened: now } })
  if (e.type === 'pickup') arenaStore.set({ lastPickup: e.kind })
  if (e.type === 'merchant') dealerEvent(e, now)
}

/** What can hold the run still: when any of these flips, the HUD is told at once */
const phase = (r: Run) => [r.over, r.choices, r.ceremony, r.swap, r.merchant.open]

/** One frame of the run, at the speed slow motion allows */
function advance(r: Run, dt: number) {
  // Only while jacked in: clicking away (or the cards, which free the mouse) pauses the run.
  // The streak and slow motion hold still while paused or choosing a card.
  const playing = pilot.locked && !r.choices && !r.over && !r.ceremony && !r.swap && !r.merchant.open
  const rate = playing ? tickFeel(dt) : 1
  if (pilot.locked || r.choices) stepRun(r, dt * rate, pilot)
  if (playing) heartbeat(r, dt)
  pilot.speed = r.stats.speed
  pilot.dashCd = r.stats.dashCd
}

/** Below 30 % health the heart thumps, faster the closer to 0 */
const beat = { left: 0 }
function heartbeat(r: Run, dt: number) {
  const share = r.hp / r.stats.maxHp
  beat.left -= dt
  if (share >= 0.3 || beat.left > 0) return
  beat.left = 0.45 + share * 1.6
  arenaSound.cue('heartbeat')
}

/** Writes what the HUD shows */
function publish(run: Run) {
  const owned = Object.entries(run.upgrades)
  const boss = run.enemies.find((e) => e.kind === 'boss' && !e.dead)
  arenaStore.set({
    hp: run.hp, maxHp: run.stats.maxHp, level: run.level, xp: run.xp, xpNeed: run.xpNeed, t: run.t, kills: run.kills,
    choices: run.choices, swap: run.swap && { incoming: run.swap.incoming, options: swapOptions(run), card: run.swap.card }, overclock: { ...run.overclock }, over: run.over, boss: boss ? boss.hp / boss.maxHp : null, owned: owned as [UpgradeId, number][], rerolls: run.rerolls,
    streak: streak.n, gold: run.gold, chestPrice: priceFor(run), chestNear: chestInReach(run) !== null && !run.ceremony,
    dealer: dealerView(run), shop: shopView(run),
  })
}

const publishMeta = (m: Meta) =>
  arenaStore.set({ shards: m.shards, perks: m.perks, character: m.character, unlocked: m.unlocked, done: m.done, life: m.life })

/** The run just ended: bank its shards, count it towards the achievements and show the best */
function finish(r: Run, meta: Meta, bestStreak: number): Meta {
  saveBest({ t: Math.floor(r.t), kills: r.kills, won: r.over === 'won' })
  const earned = shardsFor(r)
  const { meta: next, newly } = recordRun({ ...meta, shards: meta.shards + earned }, r, bestStreak)
  saveMeta(next)
  arenaStore.set({
    best: loadBest(), earned, damage: r.damage, nearMiss: nearMiss(r, next),
    newly: newly.map((a) => ({ name: a.name, reward: a.unlock ? `UNLOCKED: ${a.unlock}` : `+${a.shards} shards` })),
  })
  publishMeta(next)
  return next
}

/** The dealer's buttons: each acts on the live run, sounds the till or the buzzer, and republishes at once */
function dealerActions(run: React.RefObject<Run>) {
  const done = (ok: boolean) => {
    arenaSound.chestCue(ok ? 'buy' : 'deny')
    publish(run.current)
  }
  return {
    openShop: () => void (pilot.locked && openShop(run.current) && publish(run.current)),
    closeShop: () => {
      closeShop(run.current)
      publish(run.current)
    },
    buyItem: (i: number) => done(buyItem(run.current, i)),
    rerollShop: () => done(rerollStock(run.current)),
  }
}

/** What the HUD's buttons do, bound to the live run and meta; returns the undo */
function bindActions(run: React.RefObject<Run>, meta: React.RefObject<Meta>, restart: () => void): () => void {
  actions.choose = (i) => chooseUpgrade(run.current, i)
  actions.drop = (id) => resolveSwap(run.current, id)
  actions.cancelSwap = () => cancelSwap(run.current)
  actions.openChest = () => {
    if (pilot.locked && tryOpenChest(run.current)) publish(run.current)
  }
  actions.collect = () => {
    collectChest(run.current)
    arenaStore.set({ chest: null })
    publish(run.current)
  }
  actions.reroll = () => {
    if (!run.current.choices || run.current.rerolls <= 0) return
    rerollChoices(run.current)
    arenaStore.set({ choices: run.current.choices, rerolls: run.current.rerolls })
  }
  actions.buy = (id: PerkId) => {
    const next = run.current.over ? buyPerk(meta.current, id) : null
    if (!next) return false
    meta.current = next
    saveMeta(next)
    publishMeta(next)
    return true
  }
  actions.refund = () => {
    if (!run.current.over) return
    meta.current = refundAll(meta.current)
    saveMeta(meta.current)
    publishMeta(meta.current)
  }
  actions.pick = (id: CharacterId) => {
    if (!run.current.over || !meta.current.unlocked.includes(id)) return
    meta.current = { ...meta.current, character: id }
    saveMeta(meta.current)
    publishMeta(meta.current)
  }
  Object.assign(actions, dealerActions(run))
  actions.retry = restart
  actions.quit = leaveArena
  return () => Object.assign(actions, { choose: () => {}, drop: () => {}, cancelSwap: () => {}, openChest: () => {}, collect: () => {}, openShop: () => {}, closeShop: () => {}, buyItem: () => {}, rerollShop: () => {}, reroll: () => {}, buy: () => false, refund: () => {}, pick: () => {}, retry: () => {}, quit: () => {} })
}

/** A retry: new ground (the first run keeps what the portal showed), then a fresh run on it */
function retryRun(meta: Meta): Run {
  rerollTerrain((Date.now() ^ (terrain.seed * 7919)) & 0xffff)
  return createRun(undefined, meta.perks, meta.character)
}

/** ROOT ACCESS: the survivor shooter inside the machine. Mounted only while the player is in it (see enter.ts). */
export default function Arena() {
  const run = useRef<Run>(createRun())
  const meta = useRef<Meta>(emptyMeta())
  const bestStreak = useRef(0)
  const clock = useRef(0)

  const restart = useCallback(() => {
    run.current = retryRun(meta.current)
    bestStreak.current = 0
    resetPilot()
    resetFeel()
    arenaStore.reset()
    publishMeta(meta.current)
    arenaSound.restart()
  }, [])

  useEffect(() => {
    meta.current = loadMeta()
    run.current = createRun(undefined, meta.current.perks, meta.current.character)
    arenaStore.reset()
    arenaStore.set({ best: loadBest() })
    publishMeta(meta.current)
    resetPilot()
    resetFeel()
    const unbind = bindActions(run, meta, restart)
    // Test hook for scripts/recheck/arena.mjs only: ?arenabot hands it the run and the aim so a robot can play
    if (location.search.includes('arenabot')) Object.assign(window, { __arena: run, __aim: input })
    const stop = arenaSound.start()
    return () => {
      stop()
      unbind()
    }
  }, [restart])

  useFrame(({ camera, size }, frame) => {
    const r = run.current
    const dt = Math.min(frame, 0.05)
    const now = performance.now()
    const before = phase(r)
    advance(r, dt)
    r.events.forEach((e) => react(e, camera, size, now))
    r.events.length = 0
    bestStreak.current = Math.max(bestStreak.current, streak.n)
    arenaSound.intensity(Math.min(1, r.enemies.length / 160 + (r.bossStage >= 2 ? 0.5 : 0)))
    if (r.over && !before[0]) meta.current = finish(r, meta.current, bestStreak.current)
    clock.current += dt
    if (clock.current >= HUD_EVERY || phase(r).some((v, i) => v !== before[i])) {
      clock.current = 0
      publish(r)
    }
  })

  return (
    <group>
      <Stage />
      <Swarm run={run} /><Chests run={run} /><Merchant run={run} />
      <Effects />
      <PlayerRig />
    </group>
  )
}
