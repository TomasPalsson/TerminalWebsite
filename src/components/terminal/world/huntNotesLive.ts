import { useEffect } from 'react'
import { touchHeard } from '../touch/touches'
import { NOTES, notebook, saveNotebook, threw, tick, tickedLine, touched, type NoteId } from './huntNotes'
import { sayNote } from './huntNews'
import { ladsSeason, yuleNow } from './places/yuleCalendar'

/** The notes the map lists now: the yule lads' only in their season */
export const shownNotes = () => NOTES.filter((n) => !n.seasonal || ladsSeason(yuleNow()))

/** Writes the notebook down, and says so when `ids` ticked something */
function written(ids: NoteId[]) {
  saveNotebook()
  if (ids.length) sayNote(tickedLine(ids[ids.length - 1], notebook(), shownNotes().length))
}

/** Ticks a note that is done by being somewhere or seeing something (the geyser, a yule lad) */
export function noteDone(id: NoteId) {
  if (notebook().done.includes(id)) return
  tick(notebook(), id)
  written([id])
}

/** One more snowball thrown */
export const noteSnowball = () => written(threw(notebook()) ? ['snowballs'] : [])

/** Listens to every touch outdoors while mounted: animals, the sledge, the bell, the hot spring */
export function useNotesListening() {
  useEffect(() => {
    const heard = (label: string) => {
      const before = notebook().animals.length
      const ids = touched(notebook(), label)
      if (ids.length || notebook().animals.length !== before) written(ids)
    }
    touchHeard.add(heard)
    return () => {
      touchHeard.delete(heard)
    }
  }, [])
}
