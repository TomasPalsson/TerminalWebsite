import type { ComponentType } from 'react'
import { Birds } from './Birds'
import { Cabin } from './Cabin'
import { Cairns } from './Cairns'
import { Cat } from './Cat'
import { Church } from './Church'
import { Campfire } from './Campfire'
import { Dog } from './Dog'
import { Eagle } from './Eagle'
import { ElfRock } from './ElfRock'
import { Farm } from './Farm'
import { FishingBoat } from './FishingBoat'
import { Foss } from './Foss'
import { Fox } from './Fox'
import { Geyser } from './Geyser'
import { Horses } from './Horses'
import { HotSpring } from './HotSpring'
import { IceCave } from './IceCave'
import { Lighthouse } from './Lighthouse'
import { Pier } from './Pier'
import { Ptarmigans } from './Ptarmigans'
import { Puffins } from './Puffins'
import { Reindeer } from './Reindeer'
import { Seals } from './Seals'
import { StarHill } from './StarHill'
import { Swans } from './Swans'
import { Whale } from './Whale'
import { Wood } from './Wood'
import { Yule } from './Yule'

/** Everything that stands in the world, one file each. See ../README.md. */
export const PLACES_ON_STAGE: [string, ComponentType][] = [
  ['birds', Birds],
  ['cabin', Cabin],
  ['cairns', Cairns],
  ['campfire', Campfire],
  ['cat', Cat],
  ['church', Church],
  ['dog', Dog],
  ['eagle', Eagle],
  ['elfRock', ElfRock],
  ['farm', Farm],
  ['fishingBoat', FishingBoat],
  ['foss', Foss],
  ['fox', Fox],
  ['geyser', Geyser],
  ['horses', Horses],
  ['hotSpring', HotSpring],
  ['iceCave', IceCave],
  ['lighthouse', Lighthouse],
  ['pier', Pier],
  ['ptarmigans', Ptarmigans],
  ['puffins', Puffins],
  ['reindeer', Reindeer],
  ['seals', Seals],
  ['starHill', StarHill],
  ['swans', Swans],
  ['whale', Whale],
  ['wood', Wood],
  ['yule', Yule],
]
