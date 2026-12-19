/**
 * The contract every part of the arena builds against. Read DESIGN.md first. Coordinates are metres, arena-local:
 * the floor is y = 0, the middle is x = z = 0. Nothing here imports three.js.
 */

export type Vec3 = { x: number; y: number; z: number }

export const ARENA = {
  radius: 44,
  eye: 1.6,
  /** Jump pads: launch straight up at `lift` m/s when stepped on */
  pads: [0, 1, 2, 3].map((i) => ({ x: Math.cos((i * Math.PI) / 2 + Math.PI / 4) * 22, z: Math.sin((i * Math.PI) / 2 + Math.PI / 4) * 22, r: 1.6 })),
  lift: 15,
  /** Seconds the run lasts before the boss arrives */
  bossAt: 300,
} as const

/**
 * worm: fast, low hp, arrives in snaking lines. spammer: keeps its distance and fires slow packets (Shot).
 * locker: ransomware, a front shield that soaks most of what hits it head-on.
 */
export type EnemyKind = 'bug' | 'virus' | 'leak' | 'daemon' | 'worm' | 'spammer' | 'locker' | 'boss'

export type Enemy = {
  id: number
  kind: EnemyKind
  elite: boolean
  x: number
  /** Height of the body's middle above the floor */
  y: number
  z: number
  /** Knockback velocity, decays */
  kx: number
  kz: number
  hp: number
  maxHp: number
  /** Collision radius, already scaled for elites */
  r: number
  speed: number
  dmg: number
  /** 1 on a hit, falls to 0 over ~0.12 s: the renderer turns it white */
  flash: number
  /** Seconds until the orbiting cursors may hit it again */
  orbitCd: number
  /** Free per-enemy clock for weaving, bobbing, the boss's moves */
  phase: number
  /** Boss only: what it is doing, and for how much longer */
  mode: 'walk' | 'windup' | 'charge'
  modeT: number
  /** Facing, radians about y, for the renderer */
  yaw: number
  dead: boolean
}

export type Bolt = {
  id: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** Seconds left */
  life: number
  dmg: number
  pierce: number
  bounces: number
  radius: number
  /** Spawned by fork(): flat, cannot fork again */
  mini: boolean
  /** Ids already hit, so pierce never hits the same enemy twice */
  hits: number[]
}

/** bomb: wipes every non-boss enemy within 18 m */
export type GemKind = 'xp' | 'chest' | 'heart' | 'magnet' | 'bomb'

/** An enemy projectile (spammer packets): flies flat at y, hurts on touch */
export type Shot = { id: number; x: number; y: number; z: number; vx: number; vz: number; life: number; dmg: number }

/** A breakable data cache on the floor: shoot it for a heart, magnet or bomb */
export type Crate = { id: number; x: number; z: number; hp: number }

/** A treasure chest standing on the ground: walk up, spend gold, press E. Its height comes from terrain.heightAt. */
export type WorldChest = { id: number; x: number; z: number }

export type Gem = {
  id: number
  kind: GemKind
  x: number
  y: number
  z: number
  value: number
  /** Being pulled in: flies to the player, faster and faster */
  pulled: boolean
  speed: number
  /** Seconds on the floor, for bobbing and spin */
  age: number
}

export type UpgradeId =
  | 'rapid' | 'heavy' | 'multi' | 'pierce' | 'ricochet' | 'homing' | 'bigfont' | 'crit' | 'segfault'
  | 'cursor' | 'ping' | 'kill9' | 'fork'
  | 'sudo' | 'gc' | 'grep' | 'turbo' | 'cache' | 'firewall'
  // Evolutions: a maxed weapon plus its paired passive, offered by a chest, replace the weapon
  | 'bluescreen' | 'ddos' | 'rmrf' | 'forkbomb'
  // Fillers, offered only once every slot is full and maxed
  | 'bounty' | 'patch'
  // Exploits: legendary run-changers, chests only, three slots (see exploits.ts)
  | ExploitId

export type ExploitId = 'leech' | 'zeroday' | 'echo' | 'panic' | 'vacuum' | 'cron' | 'arc' | 'hoard'

export type UpgradeKind = 'gun' | 'weapon' | 'passive' | 'evolution' | 'bonus' | 'exploit'

export type UpgradeDef = { id: UpgradeId; name: string; kind: UpgradeKind; max: number; /** What the next level does */ text: (nextLevel: number) => string }

/**
 * A card on the level-up screen. 'new' (or absent): taking it makes the upgrade this level. 'swap': a new item of a
 * kind whose slots are full, taking it opens the drop-which picker. 'oc': +1 overclock on a maxed item (`level` is the new stack count).
 */
export type Choice = { id: UpgradeId; level: number; mode?: 'new' | 'swap' | 'oc' }

/** A swap waiting for the player to pick which owned item of the same kind goes. The run is paused meanwhile. */
export type PendingSwap = { incoming: UpgradeId; /** Came from a level-up card (true) or a chest exploit (false) */ card: boolean }

export type Stats = {
  damage: number
  fireRate: number
  bolts: number
  /** Radians between neighbouring bolts of a fan */
  spread: number
  pierce: number
  bounces: number
  /** Radians per second a bolt may turn towards an enemy */
  homing: number
  boltRadius: number
  boltSpeed: number
  crit: number
  critMult: number
  /** Burst on hit: radius in m (0 = none) and share of the bolt's damage */
  explodeRadius: number
  explodeShare: number
  maxHp: number
  regen: number
  pickup: number
  /** Multiplier on move speed */
  speed: number
  xpGain: number
  /** Multiplier on damage taken */
  armor: number
  /** Multiplier on the dash cooldown */
  dashCd: number
}

export type ArenaEvent =
  | { type: 'shoot'; x: number; y: number; z: number }
  | { type: 'hit'; x: number; y: number; z: number; dmg: number; crit: boolean }
  | { type: 'kill'; x: number; y: number; z: number; kind: EnemyKind; elite: boolean; dx?: number; dz?: number }
  | { type: 'pickup'; kind: GemKind; /** Gems picked up in a row: the chime climbs with it */ streak: number }
  | { type: 'chest'; got: UpgradeId[]; /** Which of them were +1 overclocks of a maxed item */ oc: UpgradeId[] }
  | { type: 'hurt'; dmg: number }
  | { type: 'levelup'; level: number }
  | { type: 'zap'; points: Vec3[] }
  | { type: 'ping'; x: number; z: number; radius: number }
  | { type: 'explode'; x: number; y: number; z: number; radius: number }
  | { type: 'boss'; phase: 'warn' | 'spawn' | 'charge' | 'dead' }
  | { type: 'over'; won: boolean }
  /** A ring of enemies closes in */
  | { type: 'surge' }
  | { type: 'evolve'; id: UpgradeId }
  | { type: 'bomb'; x: number; z: number }
  | { type: 'enemyShot'; x: number; y: number; z: number }
  | { type: 'crate'; x: number; z: number }
  | { type: 'revive' }
  /** The dealer arrives or leaves; `line` is what the clerk says on the way out */
  | { type: 'merchant'; phase: 'arrive' | 'leave'; line?: string }

/** One thing on the dealer's counter: a level-up card, a limit-break stack, a heal or an exploit */
export type StockItem = { kind: 'card' | 'oc' | 'heal' | 'exploit'; id: UpgradeId | null; price: number; sold: boolean }

/** The travelling dealer (see merchant.ts / simMerchant.ts): where and when it stands, and what it sells */
export type Merchant = {
  here: boolean
  /** The shop overlay is up: the run waits */
  open: boolean
  /** Visits so far (the renderer re-reads the spot when it changes) */
  visit: number
  /** Run time of the next arrival and of this visit's departure */
  nextAt: number
  leaveAt: number
  x: number
  z: number
  stock: StockItem[]
  quip: string
  /** Price scale of this visit (run time and the Haggler perk) and rerolls bought on it */
  scale: number
  rerolls: number
}

/** What the player rig hands the simulation every frame */
export type PlayerInput = {
  /** Eye position */
  x: number
  y: number
  z: number
  /** Unit aim direction */
  dir: Vec3
  /** Where bolts leave the gun */
  muzzle: Vec3
  firing: boolean
  /** Dashing: no damage taken */
  invulnerable: boolean
}

export type Run = {
  rng: () => number
  /** Seconds survived (stops while choosing, paused or over) */
  t: number
  over: null | 'won' | 'lost'
  hp: number
  level: number
  xp: number
  xpNeed: number
  kills: number
  /** Gems in a row, and seconds since the last */
  streak: number
  streakT: number
  upgrades: Partial<Record<UpgradeId, number>>
  stats: Stats
  /** Cards on offer; the run waits while this is set */
  choices: Choice[] | null
  /** Level-ups still owed after the current choice */
  pending: number
  enemies: Enemy[]
  bolts: Bolt[]
  gems: Gem[]
  /** Appended by stepRun, emptied by whoever reads them (Arena.tsx) */
  events: ArenaEvent[]
  /** Angle of the orbiting cursors, radians */
  orbit: number
  /** Internal clocks */
  fireCd: number
  spawnAcc: number
  pingCd: number
  zapCd: number
  eliteCd: number
  iframes: number
  bossStage: 0 | 1 | 2 | 3
  nextId: number
  /** Last player position seen, for anything that needs it between frames */
  player: Vec3
  shots: Shot[]
  crates: Crate[]
  /** Gold from kills, spent on world chests; the price rises with every chest bought */
  gold: number
  chests: WorldChest[]
  chestsBought: number
  /** A chest is being opened: the run waits until the player collects (actions.collect) */
  ceremony: { got: UpgradeId[]; oc: UpgradeId[]; /** An exploit that did not fit: the swap picker opens when the ceremony is collected */ swap: UpgradeId | null } | null
  /** Limit break: stacks of +8% on maxed items */
  overclock: Partial<Record<UpgradeId, number>>
  swap: PendingSwap | null
  /** Level-up rerolls left, and extra lives left (from perks) */
  rerolls: number
  revives: number
  character: CharacterId
  /** Damage dealt this run by each source (only what the enemy actually lost, so overkill does not count) */
  damage: Partial<Record<DamageSource, number>>
  merchant: Merchant
}

/** Who you play as: each starts with a different weapon (see characters.ts); all but root are unlocked by achievements */
export type CharacterId = 'root' | 'sysadmin' | 'hacker' | 'intern'

/** What dealt the damage, for the results screen */
export type DamageSource = 'gun' | 'segfault' | 'cursor' | 'ping' | 'kill9' | 'fork' | 'exploit'

/** Permanent upgrades bought with root shards between runs: level of each */
export type PerkId =
  | 'hp' | 'damage' | 'pickup' | 'reroll' | 'revive' | 'greed'
  | 'crit' | 'rate' | 'loadout' | 'armor' | 'regen' | 'dash'
  | 'gold' | 'haggle' | 'bounty' | 'exploit' | 'speed' | 'luck'
export type Perks = Partial<Record<PerkId, number>>
