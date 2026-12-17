import React from 'react'
import Command from './Command'
import { GAMES, findGame } from '../terminal/games'
import { bestScores } from '../terminal/games/bestScores'
import { sitAtTelevision } from '../terminal/games/pad'

/** Three to a row, each with your best score */
const listing = () => {
  const best = bestScores()
  const cells = GAMES.map((g) => `${g.id}${best[g.id] ? ` ${best[g.id]}` : ''}`.padEnd(18))
  return Array.from({ length: Math.ceil(cells.length / 3) }, (_, row) => cells.slice(row * 3, row * 3 + 3).join('').trimEnd())
}

export const PlayCommand: Command = {
  name: 'play',
  description: 'Games on the television in the 3D room',
  usage: (
    <div className="font-mono text-sm text-gray-400">
      <p className="text-terminal mb-2">Usage:</p>
      <p>play [game|list]</p>
    </div>
  ),
  args: [],
  plain: ([id]) => (id === 'list' || id === 'ls' ? [...listing(), '', 'play <name> starts one'].join('\n') : null),
  run: async ([id], context) => {
    if (id === 'list' || id === 'ls') return <pre className="font-mono text-sm text-gray-300">{listing().join('\n')}</pre>
    const game = id ? findGame(id) : 'menu'
    if (!game) return <p className="font-mono text-sm text-red-400">No such game: {id}. Try play list.</p>
    if (!context.headless) {
      return (
        <p className="font-mono text-sm text-gray-300">
          The television is in the 3D room: open <a href="/blob" className="text-terminal hover:underline">/blob</a> and type play there.
        </p>
      )
    }
    sitAtTelevision(game)
    return <p className="font-mono text-sm text-gray-300">{game === 'menu' ? 'Picking a game' : `Playing ${game.title}`}</p>
  },
}
