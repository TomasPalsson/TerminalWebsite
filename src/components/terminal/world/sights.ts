import { SITE } from './places/churchLayout'
import { ANCHOR } from './places/fishingBoatSwell'
import { LIP } from './places/fossLayout'
import { SITE as GEYSER } from './places/geyserLayout'
import { BLUFF } from './places/puffinsLayout'
import { ROCK } from './places/eagleRock'
import { ROOST } from './places/swansLayout'

/**
 * Things worth walking to that are not places of their own: nobody is "at" them, no light is hidden at them and
 * no signpost points to them. The map names them, smaller than the places.
 */
export type Sight = { x: number; z: number; name: string }

export const SIGHTS: readonly Sight[] = [
  { x: SITE.x, z: SITE.z, name: 'Turf church' },
  { x: BLUFF.x, z: BLUFF.z, name: 'Puffin cliff' },
  { x: ANCHOR.x, z: ANCHOR.z, name: 'Fishing boat' },
  { x: ROOST.x, z: ROOST.z, name: 'Whooper swans' },
  { x: ROCK.x, z: ROCK.z, name: "Eagle's rock" },
  { x: GEYSER.x, z: GEYSER.z, name: 'Geyser' },
  { x: LIP.x, z: LIP.z, name: 'Waterfall' },
]
