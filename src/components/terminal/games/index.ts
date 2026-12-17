import type { GameDef } from './game'
import { blocks } from './blocks'
import { bricks } from './bricks'
import { cavern } from './cavern'
import { crates } from './crates'
import { crossing } from './crossing'
import { defence } from './defence'
import { echo } from './echo'
import { fourrow } from './fourrow'
import { herring } from './herring'
import { hopper } from './hopper'
import { invaders } from './invaders'
import { lander } from './lander'
import { mines } from './mines'
import { muncher } from './muncher'
import { pong } from './pong'
import { puffin } from './puffin'
import { racer } from './racer'
import { rocks } from './rocks'
import { runner } from './runner'
import { snake } from './snake'
import { stack } from './stack'
import { starfield } from './starfield'
import { trails } from './trails'
import { twenty48 } from './twenty48'

/** Every cartridge, in menu order. To add a game: write games/<id>.ts, then add it here. See README.md. */
export const GAMES: GameDef[] = [
  pong, snake, blocks, bricks, invaders, muncher,
  rocks, starfield, racer, runner, puffin, cavern,
  hopper, crossing, trails, defence, lander, stack,
  herring, twenty48, mines, crates, echo, fourrow,
]

export const findGame = (id: string) => GAMES.find((g) => g.id === id)
