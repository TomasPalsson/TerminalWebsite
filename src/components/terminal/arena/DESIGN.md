# ROOT ACCESS: a survivor-style FPS inside Tómas's machine

Entered from the room: type `play` in the terminal, or walk into the green portal by the bookshelf. You are dropped
into cyberspace (a black floor ruled in terminal green, glowing data towers on the horizon) with a blaster.
Survive 5:00 against ever bigger swarms, then kill the boss. Everything is original: no names, art or
characters from any other game.

## Why these games hook people (each line is a rule for this one)
1. **Power every 20-30 s.** Gems drop from every kill; the XP bar fills fast early (level 2 in ~8 s, level 5 by ~1:00).
   Each level: pick 1 of 3 cards. Game pauses while choosing.
2. **Builds and synergies.** Gun mods stack (multishot + pierce + ricochet + explode = screen-clearing). Max level 5 each.
3. **Escalating horde.** Calm start (2 enemies/s), a wall of enemies by 4:00 (12/s, 220 alive). Enemies are weak
   one by one; the threat is numbers.
4. **Juice on everything.** Hit flash (white), knockback, damage numbers (crits big and yellow), death burst of
   shards, screen shake on hurt/explosions, FOV kick on dash, gun recoil, muzzle flash, hit-marker on the crosshair.
5. **The gem vacuum.** Gems fly to you with acceleration; each pickup chimes a step higher on a pentatonic scale
   while the streak lasts (resets after 1.2 s without a pickup). This is the dopamine sound. Do not skip it.
6. **Treasure.** Elites (gold outline, 5x HP, every ~45 s from 0:40) drop a chest: opening it plays a slot-machine
   roll of upgrade names on screen, then grants 1 (or 3 at 1% luck) free upgrades.
7. **Rare drops.** 1 in 150 kills: a heart (heal 30). 1 in 400: a magnet (pulls every gem on the floor).
8. **Movement is a skill.** Fast (7 m/s), sprint-free: instead a dash (Shift, 0.9 s cooldown, i-frames) and a double
   jump. Jump pads launch you high, where you can rain fire down. Strafing a crowd and threading a gap feels great.
9. **Short runs, instant retry.** Death screen shows stats + best ever; R restarts in under a second.
10. **Boss finale.** At 4:50 a warning siren and red banner; at 5:00 KERNEL PANIC arrives (giant, charges, spawns
    shockwaves). Kill it: the arena turns gold, confetti of gems, "ROOT ACCESS GRANTED", best time saved.
11. **Clear readable chaos.** Enemies are distinct silhouettes and colours; bolts are terminal green; danger is red.

## Enemies (`EnemyKind`)
| kind | looks | hp | speed m/s | radius | contact dmg | xp | from |
|---|---|---|---|---|---|---|---|
| bug | small red six-legged beetle, skitters in a weave | 10 | 4.6 | 0.45 | 6 | 1 | 0:00 |
| virus | floating magenta spiked ball at 1.4 m, bobbing | 26 | 3.0 | 0.6 | 9 | 2 | 0:25 |
| leak | slow cyan blob; on death splits into 3 bugs | 70 | 1.6 | 0.9 | 12 | 4 | 1:10 |
| daemon | hulking dark block golem with orange eye slit | 170 | 2.0 | 1.2 | 22 | 9 | 2:00 |
| boss | KERNEL PANIC: towering glitch skull of red cubes | 6000 | 3.2 (charge 13) | 2.6 | 35 | 0 | 5:00 |
HP of all non-boss enemies x (1 + t / 75). Elites: x5 HP, x1.35 size, gold, drop a chest.

## The gun and upgrades (`UpgradeId`)
Base: 12 dmg, 5 shots/s, 1 bolt, 75 m/s, radius 0.18, 0 pierce, 2.5% spread, crit 5% x2.
Gun mods: `rapid` Overclock +20% rate · `heavy` Heavy rounds +30% dmg · `multi` Multishot +1 bolt (fan) ·
`pierce` Railgun +1 pierce · `ricochet` Ricochet +1 bounce to nearest enemy within 8 m · `homing` Autocomplete
(bolts steer, +2.2 rad/s each level) · `bigfont` Big font +35% bolt radius and +10% dmg · `crit` Lucky byte +10% crit,
+0.4 crit mult · `segfault` Segfault: bolts burst on hit, radius 1.6 + 0.4/level, 45% + 10%/level dmg.
Weapons: `cursor` Cursor orbit (level+1 blocks orbiting at 2.4 m, 14+6/level dmg, 0.35 s per-enemy cooldown) ·
`ping` Ping (every 3.4 - 0.35/level s, shockwave radius 4 + 1.2/level, 18 + 9/level dmg, strong knockback) ·
`kill9` kill -9 (every 1.6 - 0.18/level s lightning hits a random enemy within 22 m, 40 + 18/level dmg, chains to
level - 1 more within 7 m) · `fork` fork() (on a gun kill, 1 + level mini bolts fly out flat, 50% dmg).
Passives: `sudo` +25 max HP and heal it · `gc` Garbage collector +1.2 HP/s regen · `grep` +60% pickup range
(base 3 m) · `turbo` +10% move speed · `cache` +20% XP · `firewall` -12% damage taken.
Level-up cost: `xpNeed(level) = round(4 + 3.2 * level ** 1.32)`.

## Player
HP 100, eye 1.6 m, 0.5 s i-frames after a hit (and during a dash). Arena: flat disc, radius 44 m, glowing wall at
the edge. Four jump pads at radius 22 m (launch 15 m/s up). Spawns: ring 26-34 m from the player, inside the arena;
enemies further than 50 m are moved back into the ring ahead of the player.

## Simulation extensions (sim*.ts, upgrades.ts, meta.ts)
**New enemies** (hp x (1 + t/75)): worm hp 18, 6.2 m/s, r 0.4, dmg 8, xp 2, from 1:30 (spawns as a line of 6; segments chase
the one ahead via `leaders` in simKinds, the head weaves towards the player, y 0.4) · spammer hp 40, 2.4 m/s, r 0.55, dmg 6,
xp 3, from 0:50 (holds 12-16 m, strafes, every ~2.2 s fires a `Shot`: 14 m/s flat at y 1.2, life 4 s, dmg 10, event
`enemyShot`; touch within 0.6 m hurts through iframes/armor; dashing lets it pass; bolts ignore shots) · locker hp 120,
1.8 m/s, r 1.0, dmg 16, xp 6, from 2:40 (bolts arriving within 60 deg of its facing do 20%). Spawn weights: bug 10, virus 4,
leak 2, daemon 1, spammer 1, worm 2, locker 0.5. Soft cap 220, plus the surge ring.
**Surges**: at 60, 150, 240 s a `surge` event and 40 enemies on a 22 m ring (bugs; worms from 150 on).
**Crates**: 3 at the start (own layout rng, so the main stream is unchanged), topped up to 3-5 (3 s when under 3, else 12 s),
8-38 m from centre, hp 30, bolts hit them (radius 0.6 at y 0.5, pierce passes through). Break: `crate` event and one gem:
heart 40% / magnet 25% / bomb 35%. Bomb pickup: `bomb` event, every non-boss enemy within 18 m dies as a normal kill.
**Evolutions** (maxed weapon + owned passive, given by a chest, event `evolve` then `chest`; one per pair; never in level-up
cards): cursor+firewall = bluescreen (12 blocks at 3.2 m, x2 dmg, knockback) · ping+grep = ddos (every 0.8 s, radius x1.6,
slows 40% for 1.5 s) · kill9+turbo = rmrf (chain of 10, 25% of its kills burst for 2.5 m at half damage) · fork+cache =
forkbomb (each gun kill: 4 minis, minis' kills fork once more). The weapon id stays at max; the evolution id is 1.
**Meta** (meta.ts): shards from `shardsFor`, perks hp/damage/pickup/reroll/revive/greed bought with `buyPerk`, stored under
localStorage key `arena-meta`. `createRun(seed, perks)` applies them (kept in `runPerks` so stat rebuilds keep them).
`rerollChoices(run)` spends a reroll. A revive replaces death once: 50% hp, 2 s grace, enemies within 10 m cleared, `revive` event.
Extra per-run state (worm leaders, slows, crate timer, surge index, fork generation) lives in WeakMaps, not on `Run`.

## Achievements and characters (achievements.ts, characters.ts, meta.ts, hudResults.tsx, hudShop.tsx)
`Meta` also holds `character` (selected), `unlocked` (always has root), `done` (achievement ids) and `life` totals (runs, kills,
wins, bestT, bestStreak, evolutions); `loadMeta` validates each and old saves load with defaults. `recordRun(meta, run, bestStreak)`
(pure, called from `finish`) updates `life`, marks newly met achievements done and grants their character unlock or shards once.
uptime (2:00 in a run) -> sysadmin · grinder (1000 kills) -> hacker · streak100 -> intern · evolve +40 · panic (win) +100 ·
regular (10 runs) +30 · marathon (5:00) +50 · reaper (5000 kills) +80 · streak400 +80 · mutant (5 evolutions) +60.
`nearMiss` is the gold line on the results screen: KERNEL PANIC distance if lost before the boss, else the unfinished
achievement past 50%. The results screen also shows `run.damage` by source and the newly unlocked cards. Between runs the shop
picks a character (`actions.pick`, only when the run is over and it is unlocked); the next retry starts as them.

## Gold and world chests (gold.ts, simChests.ts, Chests.tsx, hudChest*.tsx, hudGold.tsx, soundChest.ts, chestKeys.ts)
Kills pay gold straight into `run.gold` (`goldFor`: bug/worm 1, virus/spammer 2, leak 3, locker 4, daemon 5, elites x5, all x(1 + t/150)); the HUD counts it up
with a "+n" tick. 6 chests stand on the ground at the start (own seeded stream, own ids, never near a pad or each other), a new one every 22 s up to 8.
`chestPrice(bought)`: first free, then 20, 39, 64, 95... (elite chest gems do not raise it). Within 2.5 m, E (`tryOpenChest`) pays and opens it.
Both that and an elite's chest gem call `openChest`, which applies the prizes, sets `run.ceremony` (the sim waits, like `choices`) and the HUD plays the
ceremony: rattle, burst, rays and coins, a reel per prize that ticks slower and slower, a rarity reveal each (`chestRarity.ts`: passive common, gun rare,
weapon epic, evolution legendary; a 5-prize jackpot lifts each a step) and a fanfare that climbs per prize. Click / Space / E collects (`actions.collect`).
E and Space go through `chestKeys.ts`, because playerInput swallows every key while the arena is up.

## Late game: exploits, swap, limit break (exploits.ts, overclock.ts, chestPrize.ts, simExploits.ts, simSwap.ts, hudSwap.tsx)
**Exploits** (kind `exploit`, 3 slots, chest only, always legendary, kept in `run.upgrades` at level 1, magenta tiles): Leech.sys (kill heals 1) ·
Zero-day (every 10th bolt x4 crit, 2x size, blast 3.4 m) · Echo (15% of volleys fire twice) · Panic handler (hurt: shockwave 7.5 m, 45 + 4/level dmg) ·
Greedy alloc (xp x2, gems fly to you) · Cron job (cursor/ping/kill -9 twice as often) · Worm.exe (kills arc 2.5x gun damage to a neighbour, depth 3) ·
Mining rig (elites drop 2 chests, +50% gold). `chestPrize.rollPrize`: evolution first; a finished build (nothing left in `normalPool`) always gets an exploit
while a slot is free; otherwise 12% of prizes; with slots full, 35% an exploit SWAP, else a +1 overclock; bounty if nothing at all, so a chest is never empty.
**Swap**: when a gun/weapon/passive kind is full, a level-up may list one `SWAP` card (new item of that kind). Taking it sets `run.swap` (run paused, cards stay
behind); the picker lists the owned items of that kind (keys 1-4 or click; X goes back). The dropped item loses its level, its overclock and, for a weapon, its
evolution; the new item starts at level 1. A chest exploit with full slots opens the same picker when the ceremony is collected (X forfeits the exploit).
**Limit break**: a maxed gun/weapon/passive can take `+1 overclock` (card weight 0.5, or a chest prize), up to 10 stacks, +8% of its main stat each
(`OC_STAT`; weapons: damage). Shown as `+n` on the tile. Fillers (Bounty, Hotfix) are only left when nothing else is.

## The dealer (merchant.ts, simMerchant.ts, MerchantStall.tsx, hudMerchant.tsx, hudDealer.tsx)
A hooded black-market clerk at a neon stall. `run.merchant` holds its state; the sim uses its own seeded stream, so replays are unchanged. It arrives at 1:30 and every 2 minutes
after (arrival to arrival), 15-25 m from the player on the flattest ground it can find (off pads, 7 m from chests), stays 40 s, and never comes in the last minute before the boss
(it leaves if the boss starts). Arrival: `merchant` event, banner "A DEALER HAS SET UP SHOP", a HUD arrow with distance and time left, a glitch jingle. In reach (3.2 m), E opens the shop
(`run.merchant.open`: the run waits, the mouse is free): a clerk quip and 3-4 items, buy by click or 1-4, R rerolls the stock, E or Esc leaves (you can come back). Stock: a level-up card
(common 40 / rare 60 / epic 90, by kind), +1 overclock on an owned item (80; else a second card), Hotfix heal 60% max HP (35), an exploit 35% of the time while a slot is free (260), else a third card.
Prices x (1 + t/200) fixed when it arrives, less Haggler; reroll 12 x scale x (1 + rerolls so far). On leaving it waves, says a goodbye line (HUD), glitches out and the stall folds away.
