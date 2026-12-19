import type { ComponentType } from 'react'
import { Cabin } from './Cabin'
import { Cairns } from './Cairns'
import { Campfire } from './Campfire'
import { ElfRock } from './ElfRock'
import { Farm } from './Farm'
import { Fox } from './Fox'
import { Horses } from './Horses'
import { HotSpring } from './HotSpring'
import { IceCave } from './IceCave'
import { Launchpad } from './Launchpad'
import { Lighthouse } from './Lighthouse'
import { Pier } from './Pier'
import { StarHill } from './StarHill'
import { Whale } from './Whale'
import { Wood } from './Wood'

/** Everything that stands in the world, one file each. See ../README.md. */
export const PLACES_ON_STAGE: [string, ComponentType][] = [
  ['cabin', Cabin],
  ['cairns', Cairns],
  ['campfire', Campfire],
  ['elfRock', ElfRock],
  ['farm', Farm],
  ['fox', Fox],
  ['horses', Horses],
  ['hotSpring', HotSpring],
  ['iceCave', IceCave],
  ['launchpad', Launchpad],
  ['lighthouse', Lighthouse],
  ['pier', Pier],
  ['starHill', StarHill],
  ['whale', Whale],
  ['wood', Wood],
]
