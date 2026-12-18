/**
 * Yule by the visitor's own calendar. In Icelandic folklore thirteen lads (jólasveinar) come down from the mountains
 * one a night from 12 December, the last on Christmas Eve, and go home one a day from 25 December to 6 January
 * (þrettándinn, when elves move house and Christmas is burnt out). Everything here is a pure function of a date, read
 * in the visitor's own time zone; nothing is asked of any network.
 */

/** The lads in the order they come down */
export const LADS = [
  'Stekkjarstaur', 'Giljagaur', 'Stúfur', 'Þvörusleikir', 'Pottaskefill', 'Askasleikir', 'Hurðaskellir',
  'Skyrgámur', 'Bjúgnakrækir', 'Gluggagægir', 'Gáttaþefur', 'Ketkrókur', 'Kertasníkir',
] as const
export type Lad = (typeof LADS)[number]

/** Photographs and tests stop the calendar at the moment `held`, as `skyClock.held` stops the sky */
export const yuleClock: { held: Date | null } = { held: null }

/** The visitor's date and time now */
export const yuleNow = (): Date => yuleClock.held ?? new Date()

const [DECEMBER, JANUARY] = [11, 0]
/** The first lad comes on the 12th; the season is the 26 days from then to 6 January */
const FIRST = 12
const SEASON = 2 * LADS.length

/** Days since 12 December of the winter the date belongs to (0 to 25 through the lads' season), or null in the rest of the year */
export function seasonDay(date: Date): number | null {
  const [month, day] = [date.getMonth(), date.getDate()]
  if (month === DECEMBER) return day - FIRST
  if (month === JANUARY && day <= 6) return day + 31 - FIRST
  return null
}

/** Whether the lads' season is on: 12 December to 6 January */
export function ladsSeason(date: Date): boolean {
  const day = seasonDay(date)
  return day !== null && day >= 0 && day < SEASON
}

/** Who is down in the valley on this date: each from the day he comes until the day before he leaves, thirteen days */
export function inValley(date: Date): Lad[] {
  const day = seasonDay(date)
  if (day === null || day < 0) return []
  return LADS.filter((_, i) => i <= day && day < i + LADS.length)
}

/** The lad who is about on this date: the one who came last night, or after Christmas the one who leaves today */
export function ladAbout(date: Date): { lad: Lad; leaving: boolean } | null {
  const day = seasonDay(date)
  if (day === null || day < 0 || day >= SEASON) return null
  return { lad: LADS[day % LADS.length], leaving: day >= LADS.length }
}

/** A number from 0 to 1 that belongs to one day of one year and to nothing else */
function chance(date: Date, salt: number): number {
  let h = (date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate()) * 2654435761 + salt * 40503
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  h = Math.imul(h ^ (h >>> 13), 3266489917)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** One day in so many the child was naughty */
const POTATO = 0.22

/**
 * The shoe in the window: there all December until Christmas Eve, empty until the first lad has come, and from then
 * on with what he left in the night: a small gift, or a potato.
 */
export function shoeHolds(date: Date): 'nothing' | 'gift' | 'potato' | null {
  if (date.getMonth() !== DECEMBER || date.getDate() > 24) return null
  if (date.getDate() < FIRST) return 'nothing'
  return chance(date, 1) < POTATO ? 'potato' : 'gift'
}

/** The Yule Cat prowls from the first of December until Christmas is over */
export function catProwls(date: Date): boolean {
  const day = seasonDay(date)
  return day !== null && day < SEASON
}

/** The first Sunday of Advent in a year: the Sunday on or after 27 November */
export function adventSunday(year: number): Date {
  const from = new Date(year, 10, 27)
  return new Date(year, 10, 27 + ((7 - from.getDay()) % 7))
}

/** Advent and Christmas: from the first Sunday of Advent to 6 January. The window and the church are dressed for it. */
export function yuletide(date: Date): boolean {
  if (date.getMonth() === JANUARY) return date.getDate() <= 6
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return day.getTime() >= adventSunday(date.getFullYear()).getTime()
}

/** Minutes either side of midnight that the rockets go up for */
export const ROCKETS = 35

/** New Year's Eve: the bonfire burns on the far shore from the evening on, and rockets go up round the visitor's midnight */
export function newYear(date: Date): { bonfire: boolean; rockets: boolean } {
  const [month, day, minutes] = [date.getMonth(), date.getDate(), date.getHours() * 60 + date.getMinutes()]
  const eve = month === DECEMBER && day === 31
  const morning = month === JANUARY && day === 1
  return {
    bonfire: (eve && minutes >= 17 * 60) || (morning && minutes < 3 * 60),
    rockets: (eve && minutes >= 24 * 60 - ROCKETS) || (morning && minutes < ROCKETS),
  }
}

/** Þrettándinn, the thirteenth and last day of Christmas: the elves dance */
export const thirteenth = (date: Date): boolean => date.getMonth() === JANUARY && date.getDate() === 6
