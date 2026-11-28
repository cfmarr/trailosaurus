import { MIN_DONATION_CENTS } from './money'
import type { Club, Project, Trail } from './types'

export interface RingTotals {
  raisedCents: number
  goalCents: number
}

/** Fraction of a ring that is closed, clamped to 0..1. */
export function ringProgress({ raisedCents, goalCents }: RingTotals): number {
  if (goalCents <= 0) return raisedCents > 0 ? 1 : 0
  return Math.min(1, Math.max(0, raisedCents / goalCents))
}

export function ringRemaining({ raisedCents, goalCents }: RingTotals): number {
  return Math.max(0, goalCents - raisedCents)
}

export function projectRing(project: Project): RingTotals {
  return { raisedCents: project.raisedCents, goalCents: project.costCents }
}

/** A trail's ring is the sum of all of its projects. */
export function trailRing(trail: Trail, projects: Project[]): RingTotals {
  return projects
    .filter((p) => p.trailId === trail.id)
    .reduce(
      (acc, p) => ({
        raisedCents: acc.raisedCents + p.raisedCents,
        goalCents: acc.goalCents + p.costCents,
      }),
      { raisedCents: 0, goalCents: 0 },
    )
}

export function clubRing(club: Club): RingTotals {
  return {
    raisedCents: club.raisedByYear[String(club.goalYear)] ?? 0,
    goalCents: club.yearlyGoalCents,
  }
}

export const PRESET_AMOUNTS_CENTS = [500, 1000, 2000, 5000]

/** Rings at or under this amount get a one-tap "close the ring" option. */
export const CLOSE_RING_MAX_CENTS = 25_000

export function closeRingAmount(project: Project): number | null {
  const remaining = ringRemaining(projectRing(project))
  if (remaining <= 0 || remaining > CLOSE_RING_MAX_CENTS) return null
  return Math.max(remaining, MIN_DONATION_CENTS)
}

/** Projects still raising money, the ones closest to closing their ring first. */
export function projectsByUrgency(projects: Project[]): Project[] {
  return projects
    .filter((p) => p.status === 'funding')
    .toSorted(
      (a, b) =>
        ringRemaining(projectRing(a)) - ringRemaining(projectRing(b)) ||
        a.title.localeCompare(b.title),
    )
}
