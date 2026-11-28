export type LngLat = [number, number]

export type TrailStatus = 'open' | 'planned'
export type Activity = 'bike' | 'run' | 'hike'

export type ProjectCategory =
  | 'bridge'
  | 'reroute'
  | 'drainage'
  | 'build'
  | 'signage'
  | 'maintenance'

export type ProjectStatus = 'funding' | 'funded' | 'complete'

export interface OtherFunds {
  membershipCents: number
  otherCents: number
}

export interface Club {
  id: string
  name: string
  shortName: string
  website: string
  center: LngLat
  zoom: number
  goalYear: number
  yearlyGoalCents: number
  /** Donations received per calendar year, keyed by year ("2026"). Written only by Cloud Functions. */
  raisedByYear: Record<string, number>
  /** Money raised outside Trailosaurus per year, entered by managers. */
  otherFundsByYear: Record<string, OtherFunds>
  platformFeeBps: number
  stripeAccountId: string | null
  stripeChargesEnabled: boolean
}

export interface Trail {
  id: string
  clubId: string
  name: string
  status: TrailStatus
  activities: Activity[]
  description: string
  color: string
  /** One or more polylines of [lng, lat] points. */
  path: LngLat[][]
  sortOrder: number
}

export interface Project {
  id: string
  clubId: string
  trailId: string | null
  title: string
  summary: string
  description: string
  category: ProjectCategory
  costCents: number
  /** Written only by Cloud Functions. */
  raisedCents: number
  /** Written only by Cloud Functions. */
  donorCount: number
  location: LngLat
  status: ProjectStatus
  photoUrl: string | null
  createdAt: number
}

export interface TrailUpdate {
  id: string
  clubId: string
  projectId: string | null
  title: string
  body: string
  photoUrl: string | null
  createdAt: number
}

export interface Donation {
  id: string
  clubId: string
  projectId: string
  amountCents: number
  feeCents: number
  donorName: string
  donorEmail: string
  message: string
  mode: 'fake' | 'stripe'
  createdAt: number
}
