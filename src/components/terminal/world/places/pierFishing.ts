/** What a line can bring up, and how often: mostly dinner, now and then a joke */
export type Catch = { id: 'herring' | 'cod' | 'boot' | 'floppy' | 'can'; name: string; weight: number }

export const CATCHES: readonly Catch[] = [
  { id: 'herring', name: 'a herring', weight: 40 },
  { id: 'cod', name: 'a cod', weight: 32 },
  { id: 'boot', name: 'an old boot', weight: 10 },
  { id: 'floppy', name: 'a floppy disk', weight: 8 },
  { id: 'can', name: 'a tin can', weight: 6 },
]

/** The catch at position `r` (0 up to, not including, 1) in the weighted table */
export function pickCatch(r: number): Catch {
  const total = CATCHES.reduce((sum, c) => sum + c.weight, 0)
  let left = Math.min(Math.max(r, 0), 0.999999) * total
  for (const c of CATCHES) {
    left -= c.weight
    if (left < 0) return c
  }
  return CATCHES[0]
}

export type Phase = 'idle' | 'casting' | 'waiting' | 'bite' | 'landing' | 'landed'

/** Things the picture and the sound need to hear about, once each */
export type FishingEvent = 'cast' | 'splash' | 'bite' | 'escape' | 'reel' | 'land' | 'thud'

export const CAST_SECONDS = 0.9
export const BITE_MIN = 3
export const BITE_MAX = 7
/** How long a bite lasts before the fish lets go */
export const BITE_WINDOW = 1.6
export const LAND_SECONDS = 1.1

/** The rod's whole story as a state machine: touches and time go in, events come out. No pictures, no clock of its own. */
export class Fishing {
  phase: Phase = 'idle'
  /** Seconds spent in this phase */
  since = 0
  /** What is on the hook or on the planks; set from the moment a bite is answered */
  caught: Catch | null = null
  private biteAfter = 0

  constructor(private readonly random: () => number = Math.random) {}

  /** 0..1 through the phase, for the phases that have a length */
  get progress(): number {
    if (this.phase === 'casting') return Math.min(1, this.since / CAST_SECONDS)
    if (this.phase === 'landing') return Math.min(1, this.since / LAND_SECONDS)
    if (this.phase === 'bite') return Math.min(1, this.since / BITE_WINDOW)
    return 0
  }

  /** What the touch label says right now */
  label(): string {
    switch (this.phase) {
      case 'idle':
        return 'Fishing rod · cast the line'
      case 'casting':
        return 'Fishing rod · casting'
      case 'waiting':
        return 'Fishing rod · wait for a bite (touch to reel in)'
      case 'bite':
        return 'Fishing rod · a bite! pull now'
      case 'landing':
        return `Fishing rod · landing ${this.caught?.name ?? 'something'}`
      case 'landed':
        return `Fishing rod · you caught ${this.caught?.name ?? 'something'}! cast again`
    }
  }

  private enter(phase: Phase) {
    this.phase = phase
    this.since = 0
  }

  private wait() {
    this.enter('waiting')
    this.biteAfter = BITE_MIN + this.random() * (BITE_MAX - BITE_MIN)
  }

  /** Somebody touched the rod */
  touch(): FishingEvent | null {
    switch (this.phase) {
      case 'idle':
      case 'landed':
        this.caught = null
        this.enter('casting')
        return 'cast'
      case 'waiting':
        this.enter('idle')
        return 'reel'
      case 'bite':
        this.caught = pickCatch(this.random())
        this.enter('landing')
        return 'land'
      default:
        return null
    }
  }

  /** Time passes */
  tick(seconds: number): FishingEvent | null {
    this.since += seconds
    if (this.phase === 'casting' && this.since >= CAST_SECONDS) {
      this.wait()
      return 'splash'
    }
    if (this.phase === 'waiting' && this.since >= this.biteAfter) {
      this.enter('bite')
      return 'bite'
    }
    if (this.phase === 'bite' && this.since >= BITE_WINDOW) {
      this.wait()
      return 'escape'
    }
    if (this.phase === 'landing' && this.since >= LAND_SECONDS) {
      this.enter('landed')
      return 'thud'
    }
    return null
  }
}
