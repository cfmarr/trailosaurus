import { describe, expect, it } from 'vitest'
import { formatPoints, pointsBalance, pointsFor } from './points'

describe('points', () => {
  it('earns one point per whole dollar', () => {
    expect(pointsFor(2_599)).toBe(25)
    expect(pointsFor(99)).toBe(0)
    expect(pointsFor(-500)).toBe(0)
  })

  it('never shows a negative balance', () => {
    expect(pointsBalance({ pointsEarned: 120, pointsSpent: 40 })).toBe(80)
    expect(pointsBalance({ pointsEarned: 10, pointsSpent: 40 })).toBe(0)
    expect(pointsBalance(null)).toBe(0)
  })

  it('formats points', () => {
    expect(formatPoints(1)).toBe('1 pt')
    expect(formatPoints(1250)).toBe('1,250 pts')
  })
})
