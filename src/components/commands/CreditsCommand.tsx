import React from 'react'
import Command from './Command'

/** Every outside asset the 3D page shows. CC-BY ones must be listed here: their licence asks for credit on the page. */
export const CREDITS: { what: string; by: string; licence: string; source: string }[] = [
  { what: 'Humpback whale', by: 'Allie2k', licence: 'CC-BY 4.0', source: 'sketchfab.com/3d-models/da07e3ff73914ff28d2b8cf9da794036' },
  { what: 'Ice cave crystals', by: 'Vergil190202', licence: 'CC-BY 4.0', source: 'sketchfab.com/3d-models/25ff46fd33624c91b36307575b000891' },
  { what: 'Props, textures and scans', by: 'Poly Haven', licence: 'CC0', source: 'polyhaven.com' },
]

export const CreditsCommand: Command = {
  name: 'credits',
  description: 'Who made the models and textures in the 3D scene',
  args: [],
  run: async () => (
    <div className="font-mono text-sm space-y-1">
      {CREDITS.map((c) => (
        <p key={c.what} className="text-gray-400">
          <span className="text-terminal">{c.what}</span> by <span className="text-white">{c.by}</span> ({c.licence}) ·{' '}
          <a className="underline hover:text-terminal" href={`https://${c.source}`} target="_blank" rel="noreferrer">
            {c.source}
          </a>
        </p>
      ))}
    </div>
  ),
  plain: () => CREDITS.map((c) => `${c.what}\n  by ${c.by}, ${c.licence}\n  ${c.source}`).join('\n'),
}
