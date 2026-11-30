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

export type MembershipMode = 'off' | 'external' | 'trailosaurus'

export interface MembershipTier {
  id: string
  name: string
  /** One year of membership. */
  priceCents: number
  description: string
}

export interface MembershipSettings {
  /** off: no card; external: link to the club's own membership site; trailosaurus: join here. */
  mode: MembershipMode
  externalUrl: string
  pitch: string
  tiers: MembershipTier[]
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
  membership: MembershipSettings
  /** Membership sales on Trailosaurus per year. Written only by Cloud Functions. */
  membershipsByYear: Record<string, number>
  /** Memberships sold on Trailosaurus per year. Written only by Cloud Functions. */
  memberCountByYear: Record<string, number>
  /** Where swag orders are picked up (trail days, events, a shop). */
  swagPickupSpots: string[]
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
  /** Ordered; the first item for the current stage is the cover. */
  media: ProjectMedia[]
  createdAt: number
}

export type MediaStage = 'plan' | 'done'

export interface ProjectMedia {
  kind: 'photo' | 'video'
  /** Uploaded photo URL, or a YouTube/Vimeo link. */
  url: string
  stage: MediaStage
  caption: string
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
  /** Signed-in giver who earned points for this gift. */
  supporterUid: string | null
  createdAt: number
}

export interface Member {
  id: string
  clubId: string
  tierId: string
  tierName: string
  amountCents: number
  feeCents: number
  name: string
  email: string
  mode: 'fake' | 'stripe'
  supporterUid: string | null
  createdAt: number
  expiresAt: number
}

/** A signed-in trail user's points with one club. Written only by Cloud Functions. */
export interface Supporter {
  uid: string
  name: string
  email: string
  /** 1 point per whole dollar given or spent on memberships. */
  pointsEarned: number
  pointsSpent: number
}

export interface SwagItem {
  id: string
  clubId: string
  name: string
  description: string
  photoUrl: string | null
  /** Price in money, or null if it can only be had with points. */
  priceCents: number | null
  /** Price in points, or null if it can only be bought. */
  pointsPrice: number | null
  sizes: string[]
  stock: number
  active: boolean
  sortOrder: number
}

export type SwagOrderStatus = 'ready' | 'picked_up'

export interface SwagOrder {
  id: string
  clubId: string
  itemId: string
  itemName: string
  size: string
  payWith: 'points' | 'money'
  pointsSpent: number
  amountCents: number
  feeCents: number
  name: string
  email: string
  pickupSpot: string
  supporterUid: string | null
  status: SwagOrderStatus
  /** Paid after the last one sold; the club restocks or refunds. */
  oversold: boolean
  mode: 'fake' | 'stripe' | 'points'
  createdAt: number
}
