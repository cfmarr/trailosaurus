import { describe, expect, it } from 'vitest'
import { closeRingAmount, clubRing, clubSources, projectsByUrgency, ringProgress, trailRing } from './rings'
import type { Club, Project, Trail } from './types'

function project(overrides: Partial<Project>): Project {
  return {
    id: 'p',
    clubId: 'c',
    trailId: null,
    title: 'Project',
    summary: '',
    description: '',
    category: 'bridge',
    costCents: 10_000,
    raisedCents: 0,
    donorCount: 0,
    location: [0, 0],
    status: 'funding',
    photoUrl: null,
    createdAt: 0,
    ...overrides,
  }
}

describe('rings', () => {
  it('clamps progress', () => {
    expect(ringProgress({ raisedCents: 50, goalCents: 100 })).toBe(0.5)
    expect(ringProgress({ raisedCents: 150, goalCents: 100 })).toBe(1)
    expect(ringProgress({ raisedCents: 0, goalCents: 0 })).toBe(0)
  })

  it('sums a trail ring from its projects', () => {
    const trail = { id: 't1' } as Trail
    const projects = [
      project({ id: 'a', trailId: 't1', costCents: 1000, raisedCents: 400 }),
      project({ id: 'b', trailId: 't1', costCents: 3000, raisedCents: 600 }),
      project({ id: 'c', trailId: 't2', costCents: 9000, raisedCents: 9000 }),
    ]
    expect(trailRing(trail, projects)).toEqual({ raisedCents: 1000, goalCents: 4000 })
  })

  it('reads the club ring for the goal year', () => {
    const club = { goalYear: 2026, yearlyGoalCents: 5000, raisedByYear: { '2025': 9, '2026': 2500 }, otherFundsByYear: {}, membershipsByYear: {}, membership: { mode: 'off' } }
    expect(clubRing(club as unknown as Club)).toEqual({ raisedCents: 2500, goalCents: 5000 })
  })

  it('offers to close small rings only', () => {
    expect(closeRingAmount(project({ costCents: 150_000, raisedCents: 138_000 }))).toBe(12_000)
    expect(closeRingAmount(project({ costCents: 150_000, raisedCents: 10_000 }))).toBeNull()
    expect(closeRingAmount(project({ costCents: 1000, raisedCents: 1000 }))).toBeNull()
    expect(closeRingAmount(project({ costCents: 1000, raisedCents: 950 }))).toBe(100)
  })

  it('sorts funding projects by amount left', () => {
    const sorted = projectsByUrgency([
      project({ id: 'far', costCents: 10_000, raisedCents: 0 }),
      project({ id: 'near', costCents: 10_000, raisedCents: 9000 }),
      project({ id: 'done', status: 'funded' }),
    ])
    expect(sorted.map((p) => p.id)).toEqual(['near', 'far'])
  })
})

describe('club ring', () => {
  const club = {
    goalYear: 2026,
    yearlyGoalCents: 10_000,
    raisedByYear: { '2026': 1_000, '2025': 9_999 },
    otherFundsByYear: { '2026': { membershipCents: 3_000, otherCents: 500 }, '2025': { membershipCents: 9_999, otherCents: 0 } },
    membershipsByYear: { '2026': 700 },
    membership: { mode: 'external' },
  } as unknown as Club
  it('adds memberships and other fundraising for the goal year to Trailosaurus gifts', () => {
    expect(clubSources(club)).toEqual({ trailosaurusCents: 1_000, membershipCents: 3_000, otherCents: 500 })
    expect(clubRing(club)).toEqual({ raisedCents: 4_500, goalCents: 10_000 })
  })
  it('counts only memberships sold here when the club sells on Trailosaurus', () => {
    expect(clubSources({ ...club, membership: { ...club.membership, mode: 'trailosaurus' } }).membershipCents).toBe(700)
  })
  it('treats a year with nothing entered as zero', () => {
    expect(clubRing({ ...club, goalYear: 2027 } as Club)).toEqual({ raisedCents: 0, goalCents: 10_000 })
  })
})
