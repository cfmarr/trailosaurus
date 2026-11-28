import { describe, expect, it } from 'vitest'
import { formatCents, formatCentsShort, parseDollars, platformFeeCents } from './money'

describe('money', () => {
  it('formats whole and exact dollars', () => {
    expect(formatCents(1_250_000)).toBe('$12,500')
    expect(formatCents(1250, { exact: true })).toBe('$12.50')
    expect(formatCents(1200, { exact: true })).toBe('$12')
  })

  it('formats short amounts', () => {
    expect(formatCentsShort(95_000)).toBe('$950')
    expect(formatCentsShort(145_000)).toBe('$1.4k')
    expect(formatCentsShort(1_800_000)).toBe('$18k')
    expect(formatCentsShort(120_000_000)).toBe('$1.2M')
  })

  it('parses typed dollars', () => {
    expect(parseDollars('12')).toBe(1200)
    expect(parseDollars('$1,012.5')).toBe(101_250)
    expect(parseDollars('12.345')).toBeNull()
    expect(parseDollars('abc')).toBeNull()
    expect(parseDollars('')).toBeNull()
  })

  it('computes the platform fee in basis points', () => {
    expect(platformFeeCents(1000, 500)).toBe(50)
    expect(platformFeeCents(333, 500)).toBe(17)
  })
})
