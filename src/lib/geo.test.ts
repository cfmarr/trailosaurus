import { describe, expect, it } from 'vitest'
import { decodePath, encodePath, pathBounds, pathLengthMiles } from './geo'

describe('geo', () => {
  it('round-trips paths through JSON', () => {
    const path: [number, number][][] = [[[-83.123456, 42.1], [-83.2, 42.2]]]
    expect(decodePath(encodePath(path))).toEqual([[[-83.12346, 42.1], [-83.2, 42.2]]])
    expect(decodePath('nope')).toEqual([])
    expect(decodePath(undefined)).toEqual([])
  })

  it('measures length in miles', () => {
    // One degree of latitude is about 69 miles.
    expect(pathLengthMiles([[[0, 0], [0, 1]]])).toBeCloseTo(69.1, 0)
  })

  it('computes bounds', () => {
    expect(pathBounds([[[1, 2], [3, -1]]])).toEqual([[1, -1], [3, 2]])
    expect(pathBounds([])).toBeNull()
  })
})
