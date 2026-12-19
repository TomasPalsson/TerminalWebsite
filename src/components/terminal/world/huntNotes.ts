import { useSyncExternalStore } from 'react'

/**
 * Small things to do outdoors besides the hunt, ticked off as they are done and kept between visits: the map lists
 * them in the terminal's voice, and the terminal says so when one is ticked. Nothing here is needed to win.
 */
export type NoteId = 'animals' | 'sledge' | 'bell' | 'geyser' | 'snowballs' | 'yule' | 'spring'

/** In the order the map lists them; `seasonal` ones show only while it is their season */
export const NOTES: { id: NoteId; text: string; seasonal?: boolean }[] = [
  { id: 'animals', text: 'pet five kinds of animal' },
  { id: 'sledge', text: 'ride the sledge down the hill' },
  { id: 'bell', text: 'toll the church bell' },
  { id: 'geyser', text: 'see the geyser blow' },
  { id: 'snowballs', text: 'throw 20 snowballs' },
  { id: 'yule', text: 'catch a yule lad at his mischief', seasonal: true },
  { id: 'spring', text: 'get into the hot spring' },
]

/** Snowballs to throw for the note */
export const THROWS = 20

/** Every kind of animal that can be touched, told by what its touch says (the cat first: horses are stroked too) */
const ANIMALS: [string, RegExp][] = [
  ['cat', /^Cat ·/],
  ['dog', /^Sámur ·/],
  ['fox', /^Fox · pet/],
  ['sheep', /· pet the sheep$/],
  ['horse', /· (stroke|offer an apple|tolt)$/],
  ['puffin', /^Puffin ·/],
  ['owl', /^Owl ·/],
  ['raven', /^Raven ·/],
]
export const ANIMAL_KINDS = ANIMALS.length
/** Kinds to meet for the note: five of the eight, so the shy ones far off (owl, puffin, raven) are not all needed */
export const ANIMALS_WANTED = 5

/** Which kind of animal a touch is of, or null */
export const animalOf = (label: string): string | null => ANIMALS.find(([, test]) => test.test(label))?.[0] ?? null

/** The notes a touch ticks, other than animals */
const TOUCHES: [NoteId, RegExp][] = [
  ['sledge', /^Sledge · ride down/],
  ['bell', /^Churchyard bell ·/],
  ['spring', /^Hot spring · get in/],
]

export type Notebook = { done: NoteId[]; animals: string[]; throws: number }
export const newNotebook = (): Notebook => ({ done: [], animals: [], throws: 0 })

/** Ticks `id` in `book`: true if it was not ticked before */
export function tick(book: Notebook, id: NoteId): boolean {
  if (book.done.includes(id)) return false
  book.done.push(id)
  return true
}

/** Somebody touched something: the notes it ticks, if any (an animal's once enough kinds have been met) */
export function touched(book: Notebook, label: string): NoteId[] {
  const kind = animalOf(label)
  if (kind && !book.animals.includes(kind)) book.animals.push(kind)
  const ticked = TOUCHES.filter(([id, test]) => test.test(label) && tick(book, id)).map(([id]) => id)
  if (book.animals.length >= ANIMALS_WANTED && tick(book, 'animals')) ticked.push('animals')
  return ticked
}

/** One more snowball: true when it ticks the note */
export function threw(book: Notebook): boolean {
  book.throws += 1
  return book.throws >= THROWS && tick(book, 'snowballs')
}

/** How far along a note is, for the map: "3/5", or empty */
export function progress(book: Notebook, id: NoteId): string {
  if (book.done.includes(id)) return ''
  if (id === 'animals' && book.animals.length) return `${Math.min(book.animals.length, ANIMALS_WANTED)}/${ANIMALS_WANTED}`
  if (id === 'snowballs' && book.throws) return `${Math.min(book.throws, THROWS)}/${THROWS}`
  return ''
}

/** What the terminal says when a note is ticked */
export function tickedLine(id: NoteId, book: Notebook, shown: number): string {
  const note = NOTES.find((n) => n.id === id)
  return `noted: ${note?.text ?? id}. ${book.done.length} of ${shown} done; the map lists the rest.`
}

/** Keeps a notebook read from storage sane: anything not understood is left out */
export function readNotebook(raw: unknown): Notebook {
  const book = newNotebook()
  if (!raw || typeof raw !== 'object') return book
  const r = raw as Partial<Record<keyof Notebook, unknown>>
  const ids = new Set<string>(NOTES.map((n) => n.id))
  if (Array.isArray(r.done)) book.done = r.done.filter((d): d is NoteId => typeof d === 'string' && ids.has(d))
  if (Array.isArray(r.animals)) book.animals = r.animals.filter((a): a is string => typeof a === 'string' && ANIMALS.some(([k]) => k === a))
  if (typeof r.throws === 'number' && r.throws >= 0) book.throws = Math.floor(r.throws)
  return book
}

// The notebook in this browser

const KEY = 'terminal3d-notes'
let book: Notebook | null = null
let version = 0
const listeners = new Set<() => void>()

/** The notebook, read from storage the first time */
export function notebook(): Notebook {
  if (book) return book
  book = newNotebook()
  if (typeof window === 'undefined') return book
  try {
    book = readNotebook(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    // Storage unavailable or spoilt: start a fresh one
  }
  return book
}

/** Writes the notebook down and tells whoever shows it */
export function saveNotebook() {
  version += 1
  listeners.forEach((listener) => listener())
  try {
    localStorage.setItem(KEY, JSON.stringify(notebook()))
  } catch {
    // Private mode: the notes last as long as the page
  }
}

/** Test hook: forgets what was read */
export const forgetNotebook = () => void (book = null)

/** Re-renders when the notebook changes; answers a number that changes with it */
export function useNotebookVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => version,
    () => 0
  )
}
