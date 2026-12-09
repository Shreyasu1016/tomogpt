import { describe, expect, it } from 'vitest'
import { careEffect, explicitMemory, formFor, happiness, numericStage, signatureFor, wishFor } from './tomo.ts'

const stats = { belly: 70, battery: 70, mood: 70 }

describe('TOMO care rules', () => {
  it('uses exact care action effects', () => {
    expect(careEffect({ belly: 50, battery: 50, mood: 50 }, 'feed')).toMatchObject({ stats: { belly: 78, battery: 53, mood: 55 }, bond: 3, xp: 9 })
    expect(careEffect({ belly: 50, battery: 50, mood: 50 }, 'play')).toMatchObject({ stats: { belly: 45, battery: 37, mood: 69 }, bond: 6, xp: 12 })
    expect(careEffect({ belly: 50, battery: 50, mood: 50 }, 'charge')).toMatchObject({ stats: { belly: 53, battery: 84, mood: 54 }, bond: 2, xp: 9 })
    expect(careEffect({ belly: 50, battery: 50, mood: 50 }, 'soothe')).toMatchObject({ stats: { belly: 48, battery: 55, mood: 62 }, bond: 3, xp: 7 })
  })
})

describe('care signature and wishes', () => {
  it('requires three actions and derives personality from recent treatment', () => {
    expect(signatureFor({ feed: 1, play: 0, charge: 0, soothe: 0 }, stats, 1)).toBe('unformed')
    expect(signatureFor({ feed: 3, play: 1, charge: 0, soothe: 0 }, stats, 1)).toBe('warmwired')
    expect(signatureFor({ feed: 0, play: 3, charge: 0, soothe: 0 }, stats, 1)).toBe('stormwired')
    expect(signatureFor({ feed: 0, play: 0, charge: 2, soothe: 2 }, stats, 1)).toBe('hushwired')
    expect(signatureFor({ feed: 1, play: 1, charge: 1, soothe: 0 }, stats, 1)).toBe('evenwire')
  })

  it('drift takes priority after neglect', () => {
    expect(signatureFor({ feed: 5, play: 0, charge: 0, soothe: 0 }, { belly: 20, battery: 70, mood: 20 }, 30)).toBe('drift')
  })

  it('chooses wishes by needs before signature', () => {
    expect(wishFor({ belly: 20, battery: 10, mood: 20 }, 'stormwired')).toBe('feed')
    expect(wishFor({ belly: 70, battery: 20, mood: 20 }, 'stormwired')).toBe('charge')
    expect(wishFor({ belly: 70, battery: 70, mood: 70 }, 'stormwired')).toBe('play')
  })
})

describe('growth, evolution, happiness and memories', () => {
  it('branches final evolution from signature', () => {
    expect(formFor('warmwired')).toBe('emberlight')
    expect(formFor('stormwired')).toBe('arcflash')
    expect(formFor('hushwired')).toBe('hushglow')
    expect(formFor('evenwire')).toBe('stillsheen')
    expect(numericStage(700, 'drift', { belly: 90, battery: 90, mood: 90 }, 3, null)).toBe(3)
    expect(numericStage(700, 'warmwired', { belly: 90, battery: 90, mood: 90 }, 3, null)).toBe(4)
  })

  it('uses the required leaderboard happiness formula', () => {
    expect(happiness({ belly: 80, battery: 60, mood: 90 }, 50)).toBe(77)
  })

  it('extracts only explicit memories', () => {
    expect(explicitMemory('remember that my favorite drink is tea')).toBe('my favorite drink is tea.')
    expect(explicitMemory('I like tea')).toBeNull()
  })
})
