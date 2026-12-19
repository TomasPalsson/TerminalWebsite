import { describe, expect, it } from 'vitest'
import { ANIMAL_KINDS, ANIMALS_WANTED, NOTES, THROWS, animalOf, newNotebook, progress, readNotebook, threw, tickedLine, touched } from './huntNotes'

describe('the notes beside the map', () => {
  it('knows every kind of animal by what touching it says, and tells a cat from a horse', () => {
    expect(animalOf('Cat · stroke')).toBe('cat')
    expect(animalOf('Skjóni · stroke')).toBe('horse')
    expect(animalOf('Skjóni · offer an apple')).toBe('horse')
    expect(animalOf('Gráni · tolt')).toBe('horse')
    expect(animalOf('Mókolla · pet the sheep')).toBe('sheep')
    expect(animalOf('Sámur · fetch')).toBe('dog')
    expect(animalOf('Fox · pet it')).toBe('fox')
    expect(animalOf('Fox · call it')).toBeNull()
    expect(animalOf('Spruce · shake off the snow')).toBeNull()
  })

  it('ticks the animals note once five kinds are met, counting each kind once', () => {
    expect(ANIMALS_WANTED).toBe(5)
    expect(ANIMALS_WANTED).toBeLessThan(ANIMAL_KINDS)
    const book = newNotebook()
    const labels = ['Cat · stroke', 'Cat · stroke', 'Sámur · fetch', 'Fox · pet it', 'Mókolla · pet the sheep']
    labels.forEach((l) => expect(touched(book, l)).toEqual([]))
    expect(progress(book, 'animals')).toBe('4/5')
    expect(touched(book, 'Gráni · tolt')).toEqual(['animals'])
    expect(touched(book, 'Raven · say hello')).toEqual([])
    expect(progress(book, 'animals')).toBe('')
  })

  it('ticks the sledge, the bell and the hot spring by their touches, once', () => {
    const book = newNotebook()
    expect(touched(book, 'Sledge · pull it back up the hill')).toEqual([])
    expect(touched(book, 'Sledge · ride down to the lake')).toEqual(['sledge'])
    expect(touched(book, 'Churchyard bell · toll it')).toEqual(['bell'])
    expect(touched(book, 'Hot spring · dip a hand in')).toEqual([])
    expect(touched(book, 'Hot spring · get in')).toEqual(['spring'])
    expect(touched(book, 'Hot spring · get in')).toEqual([])
  })

  it('counts snowballs up to the note', () => {
    const book = newNotebook()
    for (let i = 1; i < THROWS; i++) expect(threw(book)).toBe(false)
    expect(progress(book, 'snowballs')).toBe(`${THROWS - 1}/${THROWS}`)
    expect(threw(book)).toBe(true)
    expect(threw(book)).toBe(false)
  })

  it('says in a line what was ticked, and reads back only what it understands', () => {
    const book = newNotebook()
    touched(book, 'Churchyard bell · toll it')
    expect(tickedLine('bell', book, NOTES.length)).toBe(`noted: toll the church bell. 1 of ${NOTES.length} done; the map lists the rest.`)
    expect(readNotebook({ done: ['bell', 'nonsense', 3], animals: ['cat', 'dragon'], throws: 4.7 })).toEqual({ done: ['bell'], animals: ['cat'], throws: 4 })
    expect(readNotebook('spoilt')).toEqual(newNotebook())
  })
})
