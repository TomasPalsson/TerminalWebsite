import { describe, expect, it } from 'vitest'
import { LADS, adventSunday, catProwls, inValley, ladAbout, ladsSeason, newYear, seasonDay, shoeHolds, thirteenth, yuleClock, yuleNow, yuletide } from './yuleCalendar'

const day = (year: number, month: number, date: number, hour = 12, minute = 0) => new Date(year, month - 1, date, hour, minute)

/** Every day of a year, at noon */
function* daysOf(year: number) {
  for (let d = new Date(year, 0, 1, 12); d.getFullYear() === year; d = new Date(year, d.getMonth(), d.getDate() + 1, 12)) yield d
}

describe('the Yule calendar', () => {
  it('brings one lad down a night from 12 December, in the old order', () => {
    LADS.forEach((lad, i) => {
      expect(ladAbout(day(2026, 12, 12 + i))).toEqual({ lad, leaving: false })
      expect(inValley(day(2026, 12, 12 + i))).toEqual(LADS.slice(0, i + 1))
    })
    expect(ladAbout(day(2026, 12, 18))?.lad).toBe('Hurðaskellir')
    expect(ladAbout(day(2026, 12, 24))?.lad).toBe('Kertasníkir')
    expect(inValley(day(2026, 12, 24))).toHaveLength(13)
  })

  it('sends them home one a day from Christmas Day to the thirteenth, across the new year', () => {
    LADS.forEach((lad, i) => {
      const date = new Date(2026, 11, 25 + i, 12)
      expect(ladAbout(date)).toEqual({ lad, leaving: true })
      expect(inValley(date)).toEqual(LADS.slice(i + 1))
    })
    expect(ladAbout(day(2027, 1, 1))).toEqual({ lad: 'Skyrgámur', leaving: true })
    expect(ladAbout(day(2027, 1, 6))).toEqual({ lad: 'Kertasníkir', leaving: true })
    expect(inValley(day(2027, 1, 5))).toEqual(['Kertasníkir'])
    expect(inValley(day(2027, 1, 6))).toEqual([])
  })

  it('has a lad about on exactly 26 days of any year, leap years too, and none on the others', () => {
    for (const year of [2024, 2025, 2026, 2028, 2100]) {
      const days = [...daysOf(year)]
      expect(days).toHaveLength(year % 4 === 0 && year !== 2100 ? 366 : 365)
      const about = days.filter((d) => ladAbout(d))
      expect(about).toHaveLength(26)
      expect(about.every((d) => ladsSeason(d))).toBe(true)
      for (const d of days) {
        // Somebody is about whenever anybody is down, and on the day the last one leaves
        if (inValley(d).length) expect(ladAbout(d)).not.toBeNull()
        if (!ladAbout(d)) expect(inValley(d)).toEqual([])
      }
    }
    for (const date of [day(2026, 12, 11), day(2027, 1, 7), day(2028, 2, 29), day(2026, 6, 21), day(2026, 11, 30)]) {
      expect(ladAbout(date)).toBeNull()
      expect(inValley(date)).toEqual([])
      expect(ladsSeason(date)).toBe(false)
    }
  })

  it('goes by the day on the visitor\'s clock from the first minute to the last', () => {
    expect(ladAbout(day(2026, 12, 12, 0, 0))?.lad).toBe('Stekkjarstaur')
    expect(ladAbout(day(2026, 12, 11, 23, 59))).toBeNull()
    expect(ladAbout(day(2027, 1, 6, 23, 59))?.lad).toBe('Kertasníkir')
    expect(seasonDay(day(2026, 12, 31))).toBe(19)
    expect(seasonDay(day(2027, 1, 1))).toBe(20)
    expect(seasonDay(day(2027, 3, 1))).toBeNull()
  })

  it('stands a shoe in the window through December to Christmas Eve, filled from the 12th', () => {
    expect(shoeHolds(day(2026, 11, 30))).toBeNull()
    for (let d = 1; d < 12; d++) expect(shoeHolds(day(2026, 12, d))).toBe('nothing')
    const left = Array.from({ length: 13 }, (_, i) => shoeHolds(day(2026, 12, 12 + i)))
    expect(left.every((what) => what === 'gift' || what === 'potato')).toBe(true)
    expect(shoeHolds(day(2026, 12, 25))).toBeNull()
    expect(shoeHolds(day(2027, 1, 3))).toBeNull()
    // The same day always holds the same thing, and over the years there are potatoes, but not many
    expect(shoeHolds(day(2026, 12, 18, 3))).toBe(shoeHolds(day(2026, 12, 18, 22)))
    const many = Array.from({ length: 40 }, (_, y) => Array.from({ length: 13 }, (_, i) => shoeHolds(day(2020 + y, 12, 12 + i)))).flat()
    const potatoes = many.filter((what) => what === 'potato').length / many.length
    expect(potatoes).toBeGreaterThan(0.1)
    expect(potatoes).toBeLessThan(0.35)
  })

  it('lets the cat prowl from 1 December to 6 January', () => {
    expect(catProwls(day(2026, 11, 30))).toBe(false)
    expect(catProwls(day(2026, 12, 1))).toBe(true)
    expect(catProwls(day(2026, 12, 31))).toBe(true)
    expect(catProwls(day(2027, 1, 6))).toBe(true)
    expect(catProwls(day(2027, 1, 7))).toBe(false)
  })

  it('knows Advent: from the fourth Sunday before Christmas to the thirteenth', () => {
    expect(adventSunday(2026).getDate()).toBe(29)
    expect(adventSunday(2025).getDate()).toBe(30)
    expect(adventSunday(2023).getMonth()).toBe(11)
    expect(adventSunday(2023).getDate()).toBe(3)
    expect(adventSunday(2022).getDate()).toBe(27)
    for (const year of [2022, 2023, 2024, 2025, 2026]) expect(adventSunday(year).getDay()).toBe(0)
    expect(yuletide(day(2026, 11, 28))).toBe(false)
    expect(yuletide(day(2026, 11, 29, 0, 1))).toBe(true)
    expect(yuletide(day(2023, 12, 2))).toBe(false)
    expect(yuletide(day(2026, 12, 18))).toBe(true)
    expect(yuletide(day(2027, 1, 6))).toBe(true)
    expect(yuletide(day(2027, 1, 7))).toBe(false)
    expect(yuletide(day(2026, 7, 1))).toBe(false)
  })

  it('lights the bonfire on New Year\'s Eve and sends rockets up round midnight only', () => {
    expect(newYear(day(2026, 12, 31, 12))).toEqual({ bonfire: false, rockets: false })
    expect(newYear(day(2026, 12, 31, 20))).toEqual({ bonfire: true, rockets: false })
    expect(newYear(day(2026, 12, 31, 23, 30))).toEqual({ bonfire: true, rockets: true })
    expect(newYear(day(2027, 1, 1, 0, 20))).toEqual({ bonfire: true, rockets: true })
    expect(newYear(day(2027, 1, 1, 1, 0))).toEqual({ bonfire: true, rockets: false })
    expect(newYear(day(2027, 1, 1, 9))).toEqual({ bonfire: false, rockets: false })
    expect(newYear(day(2026, 12, 30, 23, 59))).toEqual({ bonfire: false, rockets: false })
    expect(thirteenth(day(2027, 1, 6))).toBe(true)
    expect(thirteenth(day(2027, 1, 5))).toBe(false)
    expect(thirteenth(day(2026, 12, 6))).toBe(false)
  })

  it('can be held at a moment, as the sky can', () => {
    yuleClock.held = day(2026, 12, 24)
    expect(yuleNow().getDate()).toBe(24)
    yuleClock.held = null
    expect(Math.abs(yuleNow().getTime() - Date.now())).toBeLessThan(1000)
  })
})
