import type { Supporter } from './types'

/** Every whole dollar given or spent on a membership earns one point. */
export function pointsFor(cents: number): number {
  return Math.max(0, Math.floor(cents / 100))
}

export function pointsBalance(supporter: Pick<Supporter, 'pointsEarned' | 'pointsSpent'> | null): number {
  return supporter ? Math.max(0, supporter.pointsEarned - supporter.pointsSpent) : 0
}

export function formatPoints(points: number): string {
  return `${points.toLocaleString('en-US')} ${points === 1 ? 'pt' : 'pts'}`
}
