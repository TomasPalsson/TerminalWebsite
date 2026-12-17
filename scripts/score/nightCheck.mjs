// node nightCheck.mjs : checks every melody note of "Úti" against its chord. Also used by night.test.ts.
import { HARMONY, MELODY, chordAt } from './night.mjs'

const pitchClass = (n) => ((n % 12) + 12) % 12
const isChordTone = (note, at) => {
  const c = chordAt(at)
  return [c.root, ...c.notes].some((n) => pitchClass(n) === pitchClass(note))
}

/**
 * Strong beats (1 and 3 of the bar) and chord changes must find each note on a chord tone, or on a prepared
 * suspension: a note that was a chord tone when it began, is held into the new chord, and then falls by a step
 * to a chord tone within four beats. Off the strong beats a foreign note may only pass by step.
 */
export function check(lines = MELODY) {
  const problems = []
  for (const [name, notes] of Object.entries(lines)) {
    notes.forEach((n, i) => {
      const where = `${name} note ${n.note} at beat ${n.at}`
      const moments = [n.at, ...HARMONY.map((c) => c.at), ...Array.from({ length: 160 }, (_, k) => k)].filter((m) => m >= n.at && m < n.at + n.beats && (m === n.at ? n.at % 2 === 0 : m % 2 === 0 || HARMONY.some((c) => c.at === m)))
      const next = notes[i + 1]
      const held = moments.filter((m) => !isChordTone(n.note, m))
      if (held.length) {
        const prepared = isChordTone(n.note, n.at) || isRepeatOfChordTone(notes, i)
        const last = held[held.length - 1]
        const falls = next && next.at <= last + 4 && [1, 2].includes(n.note - next.note) && isChordTone(next.note, next.at)
        if (!prepared) problems.push(`${where}: not a chord tone and not prepared`)
        if (!falls) problems.push(`${where}: suspension does not fall by a step to a chord tone within four beats`)
      }
      // A note that is foreign on its own beat but never lands on a strong beat is a passing or neighbour note
      if (n.at % 2 !== 0 && !isChordTone(n.note, n.at)) {
        const before = notes[i - 1]
        const step = (m) => m && Math.abs(m.note - n.note) <= 2
        if (!step(before) || !step(next)) problems.push(`${where}: foreign note off the beat that is not approached and left by step`)
      }
    })
  }
  return problems
}

/** Attacked on the strong beat as a dissonance: only allowed as the repeat of a note that was a chord tone just before */
function isRepeatOfChordTone(notes, i) {
  const before = notes[i - 1]
  return Boolean(before && before.note === notes[i].note && before.at + before.beats >= notes[i].at && isChordTone(before.note, before.at))
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const problems = check()
  console.log(problems.length ? problems.join('\n') : `ok: ${Object.values(MELODY).flat().length} notes in ${Object.keys(MELODY).length} lines`)
  process.exit(problems.length ? 1 : 0)
}
